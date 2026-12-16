import type { Team } from './index';
export const priorities = ['low', 'medium', 'high', 'urgent'] as const;
export const sources = ['manual', 'website', 'live_chat', 'email', 'api'] as const;
export const statuses = [
  'open',
  'assigned',
  'in_progress',
  'waiting_customer',
  'waiting_internal',
  'resolved',
  'closed',
  'reopened',
] as const;
export type Status = (typeof statuses)[number];
export const transitions: Record<Status, Status[]> = {
  open: ['assigned', 'in_progress', 'waiting_customer', 'waiting_internal', 'resolved'],
  assigned: ['open', 'in_progress', 'waiting_customer', 'waiting_internal', 'resolved'],
  in_progress: ['waiting_customer', 'waiting_internal', 'resolved'],
  waiting_customer: ['in_progress', 'waiting_internal', 'resolved'],
  waiting_internal: ['in_progress', 'waiting_customer', 'resolved'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['assigned', 'in_progress', 'waiting_customer', 'waiting_internal', 'resolved'],
};
export interface Revision {
  id: string;
  version: number;
}
export interface Entry extends Revision {
  name: string;
  active: boolean;
}
export interface Department extends Entry {
  members: string[];
}
export interface Field extends Entry {
  target: 'customer' | 'ticket';
  kind: 'text' | 'number' | 'boolean' | 'date';
  required: boolean;
}
export type Values = Record<string, string | number | boolean>;
export interface Settings {
  name: string;
  timezone: string;
  prefix: string;
  language: string;
  hours: string[];
  holidays: string[];
  version: number;
}
export interface Catalog {
  settings: Settings;
  departments: Department[];
  categories: Entry[];
  fields: Field[];
  agents: (Team['members'][number] & { workload: number })[];
  permissions: string[];
}
export interface Customer extends Entry {
  email: string;
  phone: string;
  country: string;
  company: string;
  tags: string[];
  notes: string;
  fields: Values;
  firstInteraction: string | null;
  lastInteraction: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface Ticket extends Revision {
  number: string;
  customerId: string;
  customerName: string;
  subject: string;
  description: string;
  priority: (typeof priorities)[number];
  source: (typeof sources)[number];
  status: Status;
  agentId: string | null;
  departmentId: string | null;
  categoryId: string | null;
  tags: string[];
  fields: Values;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}
export interface Activity {
  version: number;
  actor: string;
  createdAt: string;
  note: string;
  changes: Record<string, string>;
}
export interface Page<T> {
  items: T[];
  more: boolean;
}
