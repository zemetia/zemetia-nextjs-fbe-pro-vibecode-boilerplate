export interface AuditLogVO {
  id: number;
  actorId: number | null;
  actorEmail: string;
  action: string;
  targetType: 'user' | 'role' | 'cms';
  targetId: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface AuditLogListVO {
  items: AuditLogVO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
