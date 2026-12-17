import { api } from "../common/helpers";
import type { Role } from "../auth/api";
import type { Page } from "../users/api";

export const AUDIT_ACTIONS = [
  "auth.login",
  "auth.login_failed",
  "auth.logout",
  "account.profile.update",
  "account.privacy.update",
  "account.password.update",
  "account.avatar.update",
  "account.avatar.delete",
  "account.cover.update",
  "account.cover.delete",
  "users.role.update",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** A row of GET /api/audit-logs. */
export interface AuditLogItem {
  id: number;
  createdAt: string;
  /** Null for a failed login. */
  actor: string | null;
  /** The actor's role at the time. */
  actorRole: Role | null;
  action: AuditAction;
  target: string | null;
  details: unknown;
}

/** GET /api/audit-logs: Moderator and up, each seeing their own role and below. */
export async function listAuditLogs(params: {
  action?: AuditAction;
  actor?: string;
  page: number;
  pageSize: number;
}) {
  const { data } = await api.get<Page<AuditLogItem>>("/audit-logs", { params });
  return data;
}
