import { NextResponse } from 'next/server';

import { parsePositiveId, withApiAuthz } from '@/lib/authz/guards';
import { clientIp } from '@/proxy/client-ip';
import { roleService } from '@/services/role.service';

type RouteContext = { params: Promise<{ id: string }> };

export const POST = withApiAuthz<RouteContext>(
  'roles',
  'edit',
  async ({ actor, payload, request }, context) => {
    const { id } = await context.params;
    const role = await roleService.resetDefault(
      actor,
      parsePositiveId(id),
      { ip: clientIp(request.headers) },
      payload,
    );
    return NextResponse.json(role);
  },
);
