import { NextResponse } from 'next/server';

import { parseJsonBody, parsePositiveId, withApiAuthz } from '@/lib/authz/guards';
import { updateUserSchema } from '@/lib/validations';
import { clientIp } from '@/proxy/client-ip';
import { userService } from '@/services/user.service';

type RouteContext = { params: Promise<{ id: string }> };

export const PATCH = withApiAuthz<RouteContext>(
  'users',
  'edit',
  async ({ actor, payload, request }, context) => {
    const { id } = await context.params;
    const input = await parseJsonBody(request, updateUserSchema);
    const updated = await userService.update(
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
  'users',
  'delete',
  async ({ actor, payload, request }, context) => {
    const { id } = await context.params;
    await userService.delete(
      actor,
      parsePositiveId(id),
      { ip: clientIp(request.headers) },
      payload,
    );
    return NextResponse.json({ ok: true });
  },
);
