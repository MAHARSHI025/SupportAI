import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { map } from 'rxjs';
import type { Request, Response } from 'express';
import type { Failure, Success } from '@supportflow/contracts';
import { NotReady } from './health/health.service';
import { StoreUnavailable } from '@supportflow/database';

@Injectable()
export class Envelope implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      map((data: unknown): Success<unknown> => ({
        success: true,
        message: 'OK',
        data,
        meta: { requestId: String(req.id) },
      })),
    );
  }
}

const errors: Record<number, [string, string]> = {
  400: ['VALIDATION_ERROR', 'Invalid request'],
  401: ['UNAUTHORIZED', 'Authentication required'],
  403: ['FORBIDDEN', 'Access denied'],
  404: ['NOT_FOUND', 'Resource not found'],
  409: ['CONFLICT', 'Resource conflict'],
  413: ['PAYLOAD_TOO_LARGE', 'Payload too large'],
  429: ['RATE_LIMITED', 'Too many requests'],
  503: ['NOT_READY', 'Required services unavailable'],
};
@Catch()
export class ErrorFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {}
  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const requestId = String(ctx.getRequest<Request>().id);
    const statusCode =
      error instanceof HttpException
        ? error.getStatus()
        : error instanceof StoreUnavailable
          ? 503
          : 500;
    const [code, message] =
      errors[statusCode] ??
      (statusCode >= 500
        ? ['INTERNAL_ERROR', 'Internal server error']
        : ['REQUEST_ERROR', 'Request rejected']);
    if (statusCode >= 500) this.logger.error({ requestId, code, statusCode }, 'Request failed');
    const failure: Failure = { success: false, statusCode, code, message, errors: [], requestId };
    response
      .status(statusCode)
      .json(error instanceof NotReady ? { ...failure, checks: error.checks } : failure);
  }
}
