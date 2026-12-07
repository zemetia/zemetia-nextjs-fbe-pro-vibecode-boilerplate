export type AuditTargetType = 'user' | 'role' | 'cms';

export interface AuditLogDTO {
  id: number;
  actor: number | { id: number; email?: string | null; name?: string | null } | null;
  actorEmail: string;
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface AuditLogListDTO {
  docs: AuditLogDTO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
