import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { isDateString } from 'class-validator';
import type { Transaction } from '@supportflow/database';
import type { Field, Revision, Values } from '@supportflow/contracts';
export interface Context {
  tx: Transaction;
  business: string;
  actor: string;
  permissions: string[];
}
export function found<T>(row: T | undefined): T {
  if (!row) throw new NotFoundException();
  return row;
}
export function check(condition: unknown): asserts condition {
  if (!condition) throw new BadRequestException();
}
export function current(row: Revision | undefined, version: number) {
  if (!row || row.version !== version) throw new ConflictException();
  return row;
}
export async function record(
  { tx, business, actor }: Context,
  event: string,
  row: Revision | undefined,
) {
  if (!row) throw new ConflictException();
  await tx.rows(
    `WITH logged AS (
 INSERT INTO audit_logs (business_id,actor_id,event,resource_id,version)
 VALUES ($1,$2,$3,$4,$5) RETURNING business_id,id)
 INSERT INTO outbox_events(business_id,id) SELECT business_id,id FROM logged`,
    [business, actor, event, row.id, row.version],
  );
  return row;
}
export const columns = 'id,name,active,version,target,kind,required';
export async function validateFields(
  { tx, business }: Context,
  target: Field['target'],
  values: Values,
  previous: Values = {},
) {
  const fields = await tx.rows<Field>(
    `SELECT ${columns} FROM custom_fields WHERE business_id=$1 AND target=$2 FOR SHARE`,
    [business, target],
  );
  const result: Values = {};
  for (const f of fields) {
    const value = values[f.id];
    if (!f.active) {
      const archived = previous[f.id];
      if (archived !== undefined) result[f.id] = archived;
      continue;
    }
    if (value === undefined) {
      check(!f.required);
      continue;
    }
    if (f.kind === 'date')
      check(
        typeof value === 'string' &&
          /^\d{4}-\d\d-\d\d$/.test(value) &&
          isDateString(value, { strict: true }),
      );
    else if (f.kind === 'text')
      check(typeof value === 'string' && value.trim() && value.length <= 500);
    else if (f.kind === 'number') check(Number.isFinite(value));
    else check(typeof value === 'boolean');
    result[f.id] = value;
  }
  check(
    Object.keys(values).every((key) => Object.hasOwn(result, key) && result[key] === values[key]),
  );
  return result;
}
export const size = 20;
export function page<T>(rows: T[]) {
  return { items: rows.slice(0, size), more: rows.length > size };
}
