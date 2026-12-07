import { NextResponse } from 'next/server';

import { getAuthzCaller } from '@/lib/authz/guards';
import { getLandingPath, summarizeAccessibleResources } from '@/lib/authz/resolve';

export async function GET() {
  const actor = await getAuthzCaller();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({
    actor,
    resources: summarizeAccessibleResources(actor),
    landingPath: getLandingPath(actor),
  });
}
