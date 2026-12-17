export * from './automation';
export * from './chat';
export * from './support';
export type Check = 'up' | 'down';
export type Role = 'owner' | 'admin' | 'manager' | 'agent';
export interface Account {
  id: string;
  email: string;
  name: string;
}
export interface Workspace {
  id: string;
  name: string;
  timezone: string;
  role: Role;
}
export interface Team {
  members: (Account & { role: Role })[];
  permissions: string[];
  pending: { email: string; role: Role }[];
}
export interface SignIn {
  accessToken: string;
  user: Account;
}
export interface Device {
  id: string;
  device: string;
  createdAt: string;
  current: boolean;
}
export interface Checks {
  postgres: Check;
  mongo: Check;
  redis: Check;
}
export interface Success<T> {
  success: true;
  message: string;
  data: T;
  meta: { requestId: string };
}
export interface Failure {
  success: false;
  statusCode: number;
  code: string;
  message: string;
  errors: string[];
  requestId: string;
}
export type Readiness =
  Success<{ status: 'ready'; checks: Checks }> | (Failure & { code: 'NOT_READY'; checks: Checks });
