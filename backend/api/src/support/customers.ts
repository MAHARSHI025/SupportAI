import type { Customer, Revision } from '@supportflow/contracts';
import type { CustomersQuery, CustomerDto } from './dto';
import { check, current, found, page, record, size, validateFields, type Context } from './context';
const select = `SELECT id,version,name,email,phone,country,company,active,tags,notes,fields,
 first_interaction "firstInteraction",last_interaction "lastInteraction",created_at "createdAt",updated_at "updatedAt"
 FROM customers WHERE business_id=$1`;
export async function customers({ tx, business }: Context, q: CustomersQuery) {
  const order = q.sort === 'recent' ? 'updated_at DESC' : 'lower(name)';
  return page(
    await tx.rows<Customer>(
      `${select} AND ($2::boolean IS NULL OR active=$2)
 AND strpos(lower(concat_ws(' ',name,email,phone,company,array_to_string(tags,' '))),lower($3))>0
 ORDER BY ${order},id LIMIT $4 OFFSET $5`,
      [
        business,
        q.state === 'all' ? null : q.state === 'active',
        q.q,
        size + 1,
        (q.page - 1) * size,
      ],
    ),
  );
}
export async function customer({ tx, business }: Context, id: string) {
  return found(await tx.one<Customer>(select + ' AND id=$2', [business, id]));
}
export async function saveCustomer(ctx: Context, d: CustomerDto, id?: string) {
  const { tx, business } = ctx;
  check(Boolean(id) === d.version > 0);
  const previous = id ? await customer(ctx, id) : undefined;
  if (id) current(previous, d.version);
  const fields = await validateFields(ctx, 'customer', d.fields, previous?.fields);
  const values = [
    business,
    d.name,
    d.email,
    d.phone,
    d.country,
    d.company,
    d.tags,
    d.notes,
    fields,
    d.active,
  ];
  const row = id
    ? await tx.one<Revision>(
        `UPDATE customers SET name=$2,email=$3,phone=$4,country=$5,company=$6,tags=$7,notes=$8,fields=$9,active=$10,
 updated_at=clock_timestamp(),version=version+1 WHERE business_id=$1 AND id=$11 AND version=$12 RETURNING id,version`,
        [...values, id, d.version],
      )
    : await tx.one<Revision>(
        `INSERT INTO customers (business_id,name,email,phone,country,company,tags,notes,fields,active)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,version`,
        values,
      );
  return record(ctx, id ? 'customer.updated' : 'customer.created', row);
}
