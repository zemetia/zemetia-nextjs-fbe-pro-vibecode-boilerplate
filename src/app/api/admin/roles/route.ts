import { NextResponse } from 'next/server';

import { parseJsonBody, ValidationError, withApiAuthz } from '@/lib/authz/guards';
import { createRoleSchema, listRolesQuerySchema } from '@/lib/validations';
import { clientIp } from '@/proxy/client-ip';
import { roleService } from '@/services/role.service';

export const GET = withApiAuthz('roles', 'view', async ({ actor, payload, request }) => {
  const { searchParams } = new URL(request.url);
  const parsed = listRolesQuerySchema.safeParse({
    page: searchParams.get('page') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    search: searchParams.get('search') || undefined,
  });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid query parameters');
  }
  const result = await roleService.list(actor, parsed.data, payload);
  return NextResponse.json(result);
});

export const POST = withApiAuthz('roles', 'create', async ({ actor, payload, request }) => {
  const input = await parseJsonBody(request, createRoleSchema);
  const created = await roleService.create(
    actor,
    input,
    { ip: clientIp(request.headers) },
    payload,
  );
  return NextResponse.json(created, { status: 201 });
});
