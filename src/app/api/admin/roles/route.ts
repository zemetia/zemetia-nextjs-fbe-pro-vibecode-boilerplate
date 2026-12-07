import { NextResponse } from 'next/server';

import { parseJsonBody, withApiAuthz } from '@/lib/authz/guards';
import { createRoleSchema } from '@/lib/validations';
import { clientIp } from '@/proxy/client-ip';
import { roleService } from '@/services/role.service';

export const GET = withApiAuthz('roles', 'view', async ({ actor, payload }) => {
  const result = await roleService.list(actor, payload);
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
