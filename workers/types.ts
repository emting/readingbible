// ============================================================================
// Cloudflare D1 與 Hono 應用程式型別定義
// 設計為與 Cloudflare Workers Runtime 原生 D1Database 介面 100% 結構相容
// ============================================================================

export interface D1ResultMeta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1ResultMeta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

export type UserRole = 'member' | 'captain' | 'leader';
export type ReadMode = 'read' | 'audio' | 'paper';
export type ShareType =
  | 'insight'
  | 'question'
  | 'life_response'
  | 'companion'
  | 'prayer'
  | 'gratitude';
export type ShareVisibility = 'private' | 'team' | 'group';

export interface AuthUser {
  user_id: string;
  auth_subject: string;
  display_name: string;
  role: UserRole;
  preferred_extra_chapters: number;
  reminder_enabled: number;
  is_active: number;
}

export interface ActiveMembership {
  membership_id: string;
  group_id: string;
  group_code: string;
  group_name: string;
  cohort_label: string;
  start_date: string;
  total_days: number;
  companion_days: number;
  timezone: string;
  team_id: string;
  team_name: string;
  joined_at: string;
}

export interface AssetsFetcher {
  fetch(request: Request | string): Promise<Response>;
}

export interface EnvBindings {
  DB: D1Database;
  ASSETS?: AssetsFetcher;
  AUTH_JWT_SECRET: string;
  APP_TIMEZONE?: string;
  DEFAULT_GROUP_CODE?: string;
  ALLOWED_ORIGIN?: string;
  /** 僅供自動化測試注入固定時鐘（正式環境不設置） */
  TEST_NOW_ISO?: string;
}

export interface AppVariables {
  user: AuthUser;
}

export interface HonoAppEnv {
  Bindings: EnvBindings;
  Variables: AppVariables;
}
