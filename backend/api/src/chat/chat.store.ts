import { Injectable, ConflictException, ForbiddenException } from '@nestjs/common';
import type { ChatMessage, Conversation } from '@supportflow/contracts';
import { Stores, type Transaction } from '@supportflow/database';
import { check, found } from '../support/context';
import { attachment, contact, integer, string, uuid } from './validation';

interface Thread extends Omit<Conversation, 'unread' | 'preview'> {
  business: string;
  seq: number;
  staffRead: number;
  visitorRead: number;
}
interface Message extends ChatMessage {
  linkedTicket?: string | null;
  assignedAgent?: string | null;
  business: string;
  conversation: string;
  sender: string;
  content?: string;
}
export interface Actor {
  business: string;
  staff?: { id: string; name: string };
  visitor?: string;
}
type Input = Record<string, unknown>;
const limit = 40;
const safe = {
  _id: 0,
  business: 0,
  conversation: 0,
  sender: 0,
  content: 0,
  linkedTicket: 0,
  assignedAgent: 0,
};
async function signal(
  tx: Transaction,
  business: string,
  id: string,
  m: Pick<Message, 'seq' | 'internal' | 'side' | 'time' | 'linkedTicket' | 'assignedAgent'>,
) {
  if (m.internal) return;
  const sent = new Date(m.time);
  if (m.side === 'staff' && m.linkedTicket) {
    await tx.rows(
      'UPDATE sla_cycles SET first_at=$3,dirty=true WHERE business_id=$1 AND ticket_id=$2 AND resolved_at IS NULL AND first_at IS NULL AND started_at<=$3',
      [business, m.linkedTicket, sent],
    );
  } else if (m.side === 'visitor') {
    await tx.rows(
      "INSERT INTO chat_signals(business_id,signal,ticket_id,kind,created_at,agent_id) VALUES($1,$2,$3,'message',$4,$5) ON CONFLICT DO NOTHING",
      [business, id + '-' + m.seq, m.linkedTicket, sent, m.assignedAgent],
    );
  }
}
@Injectable()
export class ChatStore {
  private indexes?: Promise<void>;
  constructor(private db: Stores) {}
  async collections() {
    const db = await this.db.chatDb();
    const threads = db.collection<Thread>('conversations'),
      messages = db.collection<Message>('messages');
    this.indexes ??= (async () => {
      await threads.createIndex({ business: 1, id: 1 }, { unique: true });
      await threads.createIndex({ business: 1, updated: -1, id: 1 });
      await threads.createIndex({ business: 1, agentId: 1, updated: -1 });
      await messages.createIndex({ business: 1, conversation: 1, seq: -1 }, { unique: true });
      await messages.createIndex(
        { business: 1, conversation: 1, sender: 1, id: 1 },
        { unique: true },
      );
      await messages.createIndex({ business: 1, conversation: 1, side: 1, seq: 1 });
    })().catch((error) => {
      this.indexes = undefined;
      throw error;
    });
    await this.indexes;
    return { threads, messages };
  }
  async list(actor: Actor, q: Input) {
    if (!actor.staff) throw new ForbiddenException();
    const { threads } = await this.collections();
    const text = string(q.search ?? '', 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const page = integer(q.page ?? 0);
    check(page <= 10000);
    const items = await threads
      .aggregate<Conversation>([
        {
          $match: {
            business: actor.business,
            ...(text
              ? {
                  $or: ['email', 'name', 'tags'].map((k) => ({
                    [k]: { $regex: text, $options: 'i' },
                  })),
                }
              : {}),
            ...(q.mine ? { agentId: actor.staff.id } : {}),
            ...(q.closed === undefined ? {} : { closed: !!q.closed }),
          },
        },
        { $sort: { updated: -1, id: 1 } },
        { $skip: page * 30 },
        { $limit: 31 },
        {
          $lookup: {
            from: 'messages',
            let: { thread: '$id', read: '$staffRead' },
            pipeline: [
              {
                $match: { business: actor.business, $expr: { $eq: ['$conversation', '$$thread'] } },
              },
              { $sort: { seq: -1 } },
              {
                $project: {
                  body: { $substrCP: ['$body', 0, 100] },
                  file: '$file.name',
                  seq: 1,
                  side: 1,
                  internal: 1,
                },
              },
              {
                $group: {
                  _id: null,
                  preview: {
                    $first: {
                      $cond: [
                        '$internal',
                        'Internal note',
                        { $cond: [{ $eq: ['$body', ''] }, '$file', '$body'] },
                      ],
                    },
                  },
                  unread: {
                    $sum: {
                      $cond: [
                        { $and: [{ $gt: ['$seq', '$$read'] }, { $eq: ['$side', 'visitor'] }] },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            as: 'summary',
          },
        },
        {
          $set: {
            unread: { $ifNull: [{ $first: '$summary.unread' }, 0] },
            preview: { $ifNull: [{ $first: '$summary.preview' }, ''] },
          },
        },
        { $project: { _id: 0, business: 0, summary: 0, staffRead: 0, visitorRead: 0, seq: 0 } },
      ])
      .toArray();
    return { items: items.slice(0, 30), more: items.length > 30 };
  }
  async action(actor: Actor, tx: Transaction, id: string, op: string, q: Input) {
    const { business, staff } = actor;
    if (!staff && id !== actor.visitor) throw new ForbiddenException();
    const { threads, messages } = await this.collections();
    const key = { business, id },
      scope = { business, conversation: id },
      visible = staff ? scope : { ...scope, internal: false };
    // Serialize sequence allocation, closure and persistence across gateway instances.
    if (['send', 'manage', 'rate'].includes(op))
      await tx.rows('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [business + id]);
    const thread = await threads.findOne(key);
    if (!thread && staff) throw new ForbiddenException();
    if (op === 'history') {
      const before = integer(q.before ?? 0);
      const rows = await messages
        .find({ ...visible, ...(before ? { seq: { $lt: before } } : {}) }, { projection: safe })
        .sort({ seq: -1 })
        .limit(limit + 1)
        .toArray();
      const unread = await messages.countDocuments({
        ...scope,
        side: staff ? 'visitor' : 'staff',
        internal: false,
        seq: { $gt: (staff ? thread?.staffRead : thread?.visitorRead) ?? 0 },
      });
      return {
        messages: rows.slice(0, limit).reverse(),
        more: rows.length > limit,
        closed: thread?.closed ?? false,
        read: (staff ? thread?.visitorRead : thread?.staffRead) ?? 0,
        unread,
        rating: thread?.rating,
      };
    }
    if (op === 'send') {
      const clientId = uuid(q.clientId),
        sender = staff?.id ?? 'visitor';
      const duplicate = await messages.findOne(
        { ...scope, sender, id: clientId },
        {
          projection: { seq: 1, internal: 1, side: 1, time: 1, linkedTicket: 1, assignedAgent: 1 },
        },
      );
      if (duplicate) {
        if ('linkedTicket' in duplicate) await signal(tx, business, id, duplicate);
        return { seq: duplicate.seq };
      }
      check(!thread?.closed);
      const body = string(q.body, 4000);
      const internal = q.internal === true;
      if (internal && !staff) throw new ForbiddenException();
      const data = q.file ? attachment(q.file) : undefined;
      check(body || data);
      let reply: ChatMessage['reply'];
      if (q.reply) {
        const original = found(
          (await messages.findOne(
            { ...scope, seq: integer(q.reply), ...(internal ? {} : { internal: false }) },
            { projection: safe },
          )) ?? undefined,
        );
        reply = {
          seq: original.seq,
          author: original.author,
          body: original.body.slice(0, 160) || original.file?.name || '',
        };
      }
      const person = thread ?? contact(q.contact);
      const time = Date.now();
      const updated = found(
        (await threads.findOneAndUpdate(
          key,
          {
            $setOnInsert: {
              ...key,
              name: person.name,
              email: person.email,
              closed: false,
              agentId: null,
              departmentId: null,
              ticketId: null,
              tags: [],
              staffRead: 0,
              visitorRead: 0,
              version: 1,
            },
            $inc: { seq: 1 },
            $set: { updated: time },
          },
          { upsert: true, returnDocument: 'after' },
        )) ?? undefined,
      );
      const message: Message = {
        ...scope,
        linkedTicket: updated.ticketId,
        assignedAgent: updated.agentId,
        sender,
        id: clientId,
        seq: updated.seq,
        time,
        side: staff ? 'staff' : 'visitor',
        author: staff?.name ?? person.name,
        body,
        internal,
        ...(reply ? { reply } : {}),
        ...data,
      };
      await messages.insertOne(message, { writeConcern: { w: 'majority' } });
      await signal(tx, business, id, message);
      return { seq: updated.seq };
    }
    if (!thread) throw new ForbiddenException();
    if (op === 'read') {
      const seq = integer(q.seq);
      check(await messages.findOne({ ...visible, seq }, { projection: { seq: 1 } }));
      const result = await threads.updateOne(key, {
        $max: staff ? { staffRead: seq } : { visitorRead: seq },
      });
      return { changed: !!result.modifiedCount };
    }
    if (op === 'download') {
      const file = await messages.findOne(
        { ...visible, seq: integer(q.seq) },
        { projection: { content: 1 } },
      );
      check(file?.content);
      return { bytes: Buffer.from(file.content, 'base64') };
    }
    if (op === 'rate' && !staff) {
      const rating = integer(q.rating);
      check(thread.closed && rating >= 1 && rating <= 5);
      await threads.updateOne(key, { $set: { rating } });
      await tx.rows(
        "INSERT INTO chat_signals(business_id,signal,ticket_id,kind,created_at,agent_id) VALUES($1,$2,$3,'feedback',now(),$4) ON CONFLICT DO NOTHING",
        [business, id + '-rating-' + thread.version, thread.ticketId, thread.agentId],
      );
      return { rating };
    }
    if (op === 'manage' && staff) {
      const agentId = q.agentId === null ? null : uuid(q.agentId);
      const departmentId = q.departmentId === null ? null : uuid(q.departmentId);
      const ticketId = q.ticketId === null ? null : uuid(q.ticketId);
      check(Array.isArray(q.tags) && q.tags.length <= 12 && typeof q.closed === 'boolean');
      const tags = [...new Set(q.tags.map((v) => string(v, 40)).filter(Boolean))];
      if (departmentId)
        check(
          await tx.one('SELECT 1 FROM departments WHERE business_id=$1 AND id=$2 AND active', [
            business,
            departmentId,
          ]),
        );
      if (agentId)
        check(
          await tx.one(
            `SELECT 1 FROM business_members WHERE business_id=$1 AND user_id=$2 AND active AND
 ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM department_members WHERE business_id=$1 AND user_id=$2 AND department_id=$3))`,
            [business, agentId, departmentId],
          ),
        );
      if (ticketId)
        check(
          await tx.one('SELECT 1 FROM tickets WHERE business_id=$1 AND id=$2', [
            business,
            ticketId,
          ]),
        );
      const change = await threads.updateOne(
        { ...key, version: integer(q.version) },
        {
          $set: { closed: q.closed, agentId, departmentId, ticketId, tags, updated: Date.now() },
          $inc: { version: 1 },
          ...(q.closed ? {} : { $unset: { rating: '' } }),
        },
      );
      if (!change.matchedCount) throw new ConflictException();
      return { updated: true };
    }
    throw new ForbiddenException();
  }
}
