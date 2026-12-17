import type { Ticket, Status } from './support';
export const strategies = [
  'manual',
  'round_robin',
  'least_busy',
  'department',
  'skills',
  'available',
] as const;
export const triggers = [
  'created',
  'updated',
  'assigned',
  'resolved',
  'message',
  'feedback',
  'warning',
  'breach',
] as const;
export type Trigger = (typeof triggers)[number];
export type Priority = Ticket['priority'];
export interface Rule {
  name: string;
  trigger: Trigger;
  priority: Priority | null;
  departmentId: string | null;
  tag: string;
  setPriority: Priority | null;
  setDepartment: string | null;
  setAgent: string | null;
  setStatus: Status | null;
  addTag: string;
  notify: boolean;
}
export interface Target {
  priority: Priority;
  departmentId: string | null;
  categoryId: string | null;
  response: number;
  resolution: number;
  warning: number;
}
export interface AgentPolicy {
  id: string;
  capacity: number;
  skills: string[];
  shift: string;
  enabled: boolean;
}
export interface Policy {
  version: number;
  strategy: (typeof strategies)[number];
  businessHours: boolean;
  onlyOnline: boolean;
  agents: AgentPolicy[];
  rules: Rule[];
  targets: Target[];
}
export interface Deadline {
  cycle: number;
  responseDue: string | null;
  resolutionDue: string | null;
  pausedAt: string | null;
  firstAt: string | null;
  resolvedAt: string | null;
}
export interface Notice {
  id: string;
  ticketId: string | null;
  message: string;
  createdAt: string;
  read: boolean;
  delivery: string;
}
export interface Updates {
  items: Notice[];
  unread: number;
  email: boolean;
  inApp: boolean;
}
export interface Overview {
  policy: Policy;
  pending: number;
  failed: number;
  active: number;
  breaches: number;
  met: number;
  runs: { event: string; outcome: string; number: string; at: string }[];
}
