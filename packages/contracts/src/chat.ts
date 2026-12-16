export interface WidgetConfig {
  title: string;
  welcome: string;
  color: string;
  position: 'left' | 'right';
  enabled: boolean;
  origins: string[];
  key: string;
  version: number;
}
export interface VisitorSession {
  token: string;
  conversation: string;
  open: boolean;
  widget: Pick<WidgetConfig, 'title' | 'welcome' | 'position' | 'color'>;
}
export interface Conversation {
  id: string;
  name: string;
  email: string;
  preview: string;
  updated: number;
  closed: boolean;
  agentId: string | null;
  departmentId: string | null;
  tags: string[];
  ticketId: string | null;
  unread: number;
  version: number;
  rating?: number;
}
export interface ChatMessage {
  id: string;
  seq: number;
  side: 'staff' | 'visitor';
  author: string;
  body: string;
  time: number;
  internal: boolean;
  reply?: { seq: number; body: string; author: string };
  file?: { name: string; size: number; type: string };
}
export interface History {
  messages: ChatMessage[];
  more: boolean;
  closed: boolean;
  online: boolean;
  read: number;
  unread: number;
  rating?: number;
}
export type ChatResult<T> = { ok: true; data: T } | { ok: false; error: string };
