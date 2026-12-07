import { NextResponse } from 'next/server';

import { parseJsonBody, ValidationError, withApiAuthz } from '@/lib/authz/guards';
import { createUserSchema, listUsersQuerySchema } from '@/lib/validations';
import { clientIp } from '@/proxy/client-ip';
import { userService } from '@/services/user.service';

export const GET = withApiAuthz('users', 'view', async ({ actor, payload, request }) => {
  const { searchParams } = new URL(request.url);
  const parsed = listUsersQuerySchema.safeParse({
    page: searchParams.get('page') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    search: searchParams.get('search') || undefined,
    roleId: searchParams.get('roleId') || undefined,
    status: searchParams.get('status') || undefined,
  });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid query parameters');
  }
  const result = await userService.list(actor, parsed.data, payload);
  return NextResponse.json(result);
});

export const POST = withApiAuthz('users', 'create', async ({ actor, payload, request }) => {
  const input = await parseJsonBody(request, createUserSchema);
  const created = await userService.create(
    actor,
    input,
    { ip: clientIp(request.headers) },
    payload,
  );
  return NextResponse.json(created, { status: 201 });
});
