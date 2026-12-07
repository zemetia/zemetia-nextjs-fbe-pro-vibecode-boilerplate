import config from '@payload-config';
import { getPayload, type Payload, type Where } from 'payload';

import { requireServiceAccess } from '@/lib/authz/guards';
import type { AuthzActor } from '@/lib/authz/types';
import type { AuditLog } from '@/payload-types';
import type { AuditTargetType } from '@/types/dtos';
import type { AuditLogListVO, AuditLogVO } from '@/types/value-objects';

export interface RecordAuditInput {
  actor?: AuthzActor | null;
  actorEmail?: string;
  action: string;
  targetType: AuditTargetType;
  targetId: string | number;
  summary: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export interface ListAuditQuery {
  page?: number;
  limit?: number;
  action?: string;
  targetType?: AuditTargetType;
}

function toAuditLogVO(doc: AuditLog): AuditLogVO {
  const actorId =
    doc.actor && typeof doc.actor === 'object'
      ? doc.actor.id
      : typeof doc.actor === 'number'
        ? doc.actor
        : null;

  const metadata =
    doc.metadata && typeof doc.metadata === 'object' && !Array.isArray(doc.metadata)
      ? doc.metadata
      : null;

  return {
    id: doc.id,
    actorId,
    actorEmail: doc.actorEmail,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId,
    summary: doc.summary,
    metadata,
    ip: doc.ip ?? null,
    createdAt: doc.createdAt,
  };
}

export const auditService = {
  async record(input: RecordAuditInput, payloadClient?: Payload): Promise<void> {
    const payload = payloadClient ?? (await getPayload({ config }));
    await payload.create({
      collection: 'audit-logs',
      overrideAccess: true,
      data: {
        ...(input.actor ? { actor: input.actor.id } : {}),
        actorEmail: input.actor?.email || input.actorEmail || 'system',
        action: input.action,
        targetType: input.targetType,
        targetId: String(input.targetId),
        summary: input.summary,
        ...(input.metadata ? { metadata: input.metadata } : {}),
        ...(input.ip ? { ip: input.ip } : {}),
      },
    });
  },

  async list(
    actor: AuthzActor,
    query: ListAuditQuery = {},
    payloadClient?: Payload,
  ): Promise<AuditLogListVO> {
    requireServiceAccess(actor, 'audit-logs', 'view');
    const payload = payloadClient ?? (await getPayload({ config }));
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));

    const clauses: Where[] = [];
    if (query.action) clauses.push({ action: { contains: query.action } });
    if (query.targetType) clauses.push({ targetType: { equals: query.targetType } });

    const res = await payload.find({
      collection: 'audit-logs',
      page,
      limit,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
      ...(clauses.length > 0 ? { where: { and: clauses } } : {}),
    });

    return {
      items: res.docs.map(toAuditLogVO),
      totalDocs: res.totalDocs,
      page: res.page ?? page,
      limit: res.limit,
      totalPages: res.totalPages,
      hasNextPage: res.hasNextPage,
      hasPrevPage: res.hasPrevPage,
    };
  },
};
