import { NextResponse } from 'next/server';

import { parseJsonBody, parsePositiveId, withApiAuthz } from '@/lib/authz/guards';
import { updateRoleSchema } from '@/lib/validations';
import { clientIp } from '@/proxy/client-ip';
import { roleService } from '@/services/role.service';

type RouteContext = { params: Promise<{ id: string }> };

export const GET = withApiAuthz<RouteContext>(
  'roles',
  'view',
  async ({ actor, payload }, context) => {
    const { id } = await context.params;
    const role = await roleService.getById(actor, parsePositiveId(id), payload);
    return NextResponse.json(role);
  },
);

export const PUT = withApiAuthz<RouteContext>(
  'roles',
  'edit',
  async ({ actor, payload, request }, context) => {
    const { id } = await context.params;
    const input = await parseJsonBody(request, updateRoleSchema);
    const updated = await roleService.updatePermissions(
      actor,
      parsePositiveId(id),
      input,
      { ip: clientIp(request.headers) },
      payload,
    );
    return NextResponse.json(updated);
  },
);

export const DELETE = withApiAuthz<RouteContext>(
  'roles',
  'delete',
  async ({ actor, payload, request }, context) => {
    const { id } = await context.params;
    await roleService.delete(
      actor,
      parsePositiveId(id),
      { ip: clientIp(request.headers) },
      payload,
    );
    return NextResponse.json({ ok: true });
  },
);
