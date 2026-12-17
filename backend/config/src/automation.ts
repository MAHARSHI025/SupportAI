import { z } from 'zod';
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const id = z.uuid().nullable();
const tag = z.string().trim().max(40);
const minutes = z.int().min(1).max(43200);
const target = z
  .strictObject({
    priority,
    departmentId: id,
    categoryId: id,
    response: minutes,
    resolution: minutes,
    warning: z.int().min(0).max(1440),
  })
  .refine((t) => t.response <= t.resolution && t.warning < t.response);
const rule = z
  .strictObject({
    name: z.string().trim().min(1).max(64),
    trigger: z.enum([
      'created',
      'updated',
      'assigned',
      'resolved',
      'message',
      'feedback',
      'warning',
      'breach',
    ]),
    priority: priority.nullable(),
    departmentId: id,
    tag,
    setPriority: priority.nullable(),
    setDepartment: id,
    setAgent: id,
    addTag: tag,
    notify: z.boolean(),
    setStatus: z
      .enum([
        'open',
        'assigned',
        'in_progress',
        'waiting_customer',
        'waiting_internal',
        'resolved',
        'closed',
        'reopened',
      ])
      .nullable(),
  })
  .refine(
    (r) =>
      !!(r.addTag || r.notify || r.setAgent || r.setPriority || r.setDepartment || r.setStatus),
  );
const shift = z
  .string()
  .regex(/^(?:|(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d)$/)
  .refine((h) => !h || h.slice(0, 5) < h.slice(6));
export const automationSchema = z
  .strictObject({
    version: z.int().min(0),
    strategy: z.enum(['manual', 'round_robin', 'least_busy', 'department', 'skills', 'available']),
    businessHours: z.boolean(),
    onlyOnline: z.boolean(),
    agents: z
      .array(
        z.strictObject({
          id: z.uuid(),
          capacity: z.int().min(1).max(500),
          skills: z.array(tag.min(1)).max(20),
          shift,
          enabled: z.boolean(),
        }),
      )
      .max(500),
    rules: z.array(rule).max(20),
    targets: z.array(target).max(40),
  })
  .refine(
    (p) =>
      new Set(p.agents.map((a) => a.id)).size === p.agents.length &&
      new Set(p.targets.map((t) => [t.priority, t.departmentId, t.categoryId].join('/'))).size ===
        p.targets.length,
  );
export const initialPolicy = {
  version: 0,
  strategy: 'manual' as const,
  businessHours: false,
  onlyOnline: false,
  agents: [],
  rules: [],
  targets: [],
};
