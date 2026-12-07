import { NextResponse } from 'next/server';
import { z } from 'zod';

import { ValidationError, withApiAuthz } from '@/lib/authz/guards';
import { paginationSchema } from '@/lib/validations';
import { auditService } from '@/services/audit.service';

const listAuditQuerySchema = paginationSchema.extend({
  action: z.string().trim().max(100).optional(),
  targetType: z.enum(['user', 'role', 'cms']).optional(),
});

export const GET = withApiAuthz('audit-logs', 'view', async ({ actor, payload, request }) => {
  const { searchParams } = new URL(request.url);
  const parsed = listAuditQuerySchema.safeParse({
    page: searchParams.get('page') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    action: searchParams.get('action') || undefined,
    targetType: searchParams.get('targetType') || undefined,
  });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid query parameters');
  }
  const result = await auditService.list(actor, parsed.data, payload);
  return NextResponse.json(result);
});
