import type { Catalog, Department, Entry, Field, Revision, Settings } from '@supportflow/contracts';
import type { DepartmentDto, EntryDto, FieldDto, SettingsDto } from './dto';
import { check, columns, found, record, type Context } from './context';

export async function catalog({ tx, business, permissions }: Context): Promise<Catalog> {
  const settings = found(
    await tx.one<Settings>(
      `SELECT b.name,b.timezone,coalesce(s.version,0) version,
 coalesce(s.prefix,'SF') prefix,coalesce(s.language,'en') language,
 coalesce(s.hours,'["09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","closed","closed"]'::jsonb) hours,
 ARRAY(SELECT to_char(day,'YYYY-MM-DD') FROM unnest(s.holidays) day) holidays
 FROM businesses b LEFT JOIN support_settings s ON b.id=s.business_id WHERE b.id=$1`,
      [business],
    ),
  );
  const departments = await tx.rows<Department>(
    `SELECT id,name,active,version,
 ARRAY(SELECT user_id FROM department_members m WHERE m.business_id=d.business_id AND m.department_id=d.id ORDER BY user_id) members
 FROM departments d WHERE business_id=$1 ORDER BY name`,
    [business],
  );
  const categories = await tx.rows<Entry>(
    'SELECT id,name,active,version FROM ticket_categories WHERE business_id=$1 ORDER BY name',
    [business],
  );
  const fields = await tx.rows<Field>(
    `SELECT ${columns} FROM custom_fields WHERE business_id=$1 ORDER BY name`,
    [business],
  );
  const agents = await tx.rows<Catalog['agents'][number]>(
    `SELECT u.id,u.name,u.email,m.role,
 (SELECT count(*)::int FROM tickets t WHERE t.business_id=m.business_id AND t.agent_id=u.id AND status NOT IN ('resolved','closed')) workload
 FROM users u JOIN business_members m ON m.user_id=u.id WHERE business_id=$1 AND m.active ORDER BY u.name,u.id`,
    [business],
  );
  return { permissions, settings, departments, categories, fields, agents };
}

export async function settings(ctx: Context, d: SettingsDto) {
  const { tx, business } = ctx;
  check(d.hours.every((h) => h === 'closed' || h.slice(0, 5) < h.slice(6)));
  const values = [business, d.prefix, d.language, JSON.stringify(d.hours), d.holidays];
  const row =
    d.version === 0
      ? await tx.one<Revision>(
          `INSERT INTO support_settings(business_id,prefix,language,hours,holidays) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT DO NOTHING RETURNING business_id id,version`,
          values,
        )
      : await tx.one<Revision>(
          `UPDATE support_settings SET prefix=$2,language=$3,hours=$4,holidays=$5,version=version+1
 WHERE business_id=$1 AND version=$6 RETURNING business_id id,version`,
          [...values, d.version],
        );
  await tx.rows('UPDATE businesses SET name=$2,timezone=$3 WHERE id=$1', [
    business,
    d.name,
    d.timezone,
  ]);
  return record(ctx, 'settings.saved', row);
}
export async function saveEntry(
  ctx: Context,
  table: 'departments' | 'ticket_categories',
  d: EntryDto,
) {
  const { tx, business } = ctx;
  check(Boolean(d.id) === d.version > 0);
  const values = [business, d.name, d.active];
  const row = d.id
    ? await tx.one<Revision>(
        `UPDATE ${table} SET name=$2,active=$3,version=version+1 WHERE business_id=$1 AND id=$4 AND version=$5 RETURNING id,version`,
        [...values, d.id, d.version],
      )
    : await tx.one<Revision>(
        `INSERT INTO ${table}(business_id,name,active) VALUES($1,$2,$3) RETURNING id,version`,
        values,
      );
  return record(ctx, table + '.saved', row);
}
export async function department(ctx: Context, d: DepartmentDto) {
  const { tx, business } = ctx;
  const row = await saveEntry(ctx, 'departments', d);
  const members = await tx.rows(
    `SELECT user_id FROM business_members WHERE business_id=$1 AND user_id=ANY($2::uuid[]) AND active FOR SHARE`,
    [business, d.members],
  );
  check(members.length === d.members.length);
  await tx.rows('DELETE FROM department_members WHERE business_id=$1 AND department_id=$2', [
    business,
    row.id,
  ]);
  await tx.rows('INSERT INTO department_members SELECT $1,$2,unnest($3::uuid[])', [
    business,
    row.id,
    d.members,
  ]);
  return row;
}
export async function field(ctx: Context, d: FieldDto) {
  check(Boolean(d.id) === d.version > 0);
  const values = [ctx.business, d.name, d.active, d.required, d.target, d.kind];
  const row = d.id
    ? await ctx.tx.one<Revision>(
        `UPDATE custom_fields SET name=$2,active=$3,required=$4,version=version+1
 WHERE business_id=$1 AND target=$5 AND kind=$6 AND id=$7 AND version=$8 RETURNING id,version`,
        [...values, d.id, d.version],
      )
    : await ctx.tx.one<Revision>(
        `INSERT INTO custom_fields(business_id,name,active,required,target,kind) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,version`,
        values,
      );
  return record(ctx, 'field.saved', row);
}
