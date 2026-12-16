import { Inject, ForbiddenException, HttpException, Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server, Socket } from 'socket.io';
import type { Environment } from '@supportflow/config';
import { Stores, type Transaction } from '@supportflow/database';
import { ENV } from '../identity/mail';
import { AccessStrategy, issuer, audience } from '../identity/sessions';
import { WorkspaceRepository } from '../identity/workspace.repository';
import { check } from '../support/context';
import { Visitors, type Visitor } from './widget';
import { ChatStore, type Actor } from './chat.store';
import { object, uuid, string } from './validation';

type ChatSocket = Socket & { data: { actor: Actor; exp: number } };
type RedisClient = ReturnType<Stores['chatRedis']>;
const staffRoom = (business: string) => 'business:' + business;
const visitorRoom = (business: string, id: string) => 'conversation:' + business + ':' + id;
@WebSocketGateway({ transports: ['websocket'], maxHttpBufferSize: 1100000, serveClient: false })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer() server!: Server;
  private pub?: RedisClient;
  private sub?: RedisClient;
  private starting?: Promise<void>;
  private log = new Logger('Chat');
  constructor(
    @Inject(ENV) private env: Environment,
    private db: Stores,
    private repo: WorkspaceRepository,
    private strategy: AccessStrategy,
    private jwt: JwtService,
    private visitors: Visitors,
    private store: ChatStore,
  ) {}
  private async adapter() {
    if (!this.starting) {
      const pub = (this.pub = this.db.chatRedis()),
        sub = (this.sub = this.db.chatRedis());
      this.starting = Promise.all([pub.ping(), sub.ping()])
        .then(() => {
          this.server.adapter(
            createAdapter(pub, sub, {
              key: 'supportflow:' + this.env.NODE_ENV + ':chat',
              requestsTimeout: 3000,
            }),
          );
        })
        .catch((error) => {
          pub.disconnect();
          sub.disconnect();
          this.starting = undefined;
          throw error;
        });
    }
    await this.starting;
  }
  // Nest closes the Socket.IO adapter between the destroy and shutdown hooks.
  // Let its unsubscribe commands finish before closing the Redis connections.
  async onApplicationShutdown() {
    await Promise.all(
      [this.pub, this.sub].map(async (client) => {
        if (client?.status === 'ready') await client.quit();
        else client?.disconnect();
      }),
    );
  }
  private async authorize<T>(
    socket: ChatSocket,
    work: (actor: Actor, tx: Transaction) => Promise<T>,
  ) {
    const auth: unknown = socket.handshake.auth;
    object(auth);
    const token = string(auth.token, 4096);
    const visitor = auth.visitor === true;
    const claims = await this.jwt.verifyAsync<Visitor & { exp: number; sid: string; sub: string }>(
      token,
      { issuer, algorithms: ['HS256'], audience: visitor ? 'supportflow-visitor' : audience },
    );
    socket.data.exp = claims.exp;
    if (visitor) {
      return this.db.transaction(async (tx) => {
        await this.visitors.allowed(tx, claims.business, claims.key, claims.origin);
        return work({ business: claims.business, visitor: claims.conversation }, tx);
      });
    }
    const user = await this.strategy.validate(claims);
    const business = uuid(auth.business);
    return this.repo.scoped(user, business, 'support:read', (tx) =>
      work({ business, staff: { id: user.id, name: user.name } }, tx),
    );
  }
  afterInit(server: Server) {
    server.use((socket, next) => {
      if (socket.handshake.headers.origin !== this.env.WEB_ORIGIN)
        return next(new Error('Origin rejected'));
      this.authorize(socket, async (a) => a)
        .then(async (actor) => {
          await this.adapter();
          await this.store.collections();
          socket.data.actor = actor;
          next();
        })
        .catch(() => next(new Error('Chat unavailable')));
    });
  }
  async handleConnection(socket: ChatSocket) {
    const actor = socket.data.actor as Actor;
    const team = staffRoom(actor.business);
    const room = actor.visitor ? visitorRoom(actor.business, actor.visitor) : team;
    await socket.join(room);
    const notify = () =>
      this.server.to(actor.visitor ? team : 'visitors:' + actor.business).emit('presence');
    if (actor.visitor) await socket.join('visitors:' + actor.business);
    notify();
    const timer = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.exp * 1000 - Date.now()),
    );
    socket.on('disconnect', () => {
      clearTimeout(timer);
      if (this.pub?.status === 'ready') notify();
    });
    let inflight = 0;
    socket.on('chat', async (payload: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (inflight >= 8) return ack({ ok: false, error: 'Too many requests. Try again.' });
      inflight++;
      try {
        object(payload);
        const op = string(payload.op, 16);
        const id = typeof payload.id === 'string' ? payload.id : '';
        const identity = actor.staff?.id ?? socket.handshake.address;
        const key = [
          'supportflow',
          this.env.NODE_ENV,
          'chat',
          actor.business,
          identity,
          op === 'send' ? 'send' : 'event',
          Math.floor(Date.now() / 60000),
        ].join(':');
        const count = await this.pub!.incr(key);
        if (count === 1) await this.pub!.expire(key, 90);
        if (count > (op === 'send' ? 40 : 450))
          return ack({ ok: false, error: 'Too many requests. Try again shortly.' });
        const result = await this.authorize(socket, async (a, tx): Promise<unknown> => {
          if (op === 'list') return this.store.list(a, payload);
          check(/^[a-f0-9]{64}$/.test(id));
          if (a.visitor && a.visitor !== id) throw new ForbiddenException();
          if (op === 'typing') {
            if (a.staff)
              check(
                await (
                  await this.store.collections()
                ).threads.findOne({ business: a.business, id }, { projection: { id: 1 } }),
              );
            socket.to(a.staff ? visitorRoom(a.business, id) : team).emit('typing', id);
            return {};
          }
          return this.store.action(a, tx, id, op, payload);
        });
        if (op === 'history') {
          const peers = await this.server
            .in(actor.staff ? visitorRoom(actor.business, id) : team)
            .allSockets();
          ack({ ok: true, data: { ...(result as object), online: peers.size > 0 } });
        } else {
          ack({ ok: true, data: result });
          if (
            ['send', 'manage', 'rate'].includes(op) ||
            (op === 'read' && (result as { changed: boolean }).changed)
          ) {
            this.server.to(team).emit('changed', id);
            if (payload.internal !== true)
              this.server.to(visitorRoom(actor.business, id)).emit('changed', id);
          }
        }
      } catch (e) {
        if (!(e instanceof HttpException)) this.log.warn('Chat request failed');
        ack({
          ok: false,
          error:
            e instanceof HttpException && e.getStatus() === 409
              ? 'Conversation changed. Refresh and retry.'
              : 'Unable to complete this request. Check access and input.',
        });
      } finally {
        inflight--;
      }
    });
  }
}
