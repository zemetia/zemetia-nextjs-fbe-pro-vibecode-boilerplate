// GraphQL is not used by this app. A 404 stub keeps `graphql` + Payload's schema builder
// (and the Playground) out of the Worker bundle and out of the isolate's memory.
const disabledResponse = () => Response.json({ error: 'GraphQL API is disabled' }, { status: 404 });

export const GET = disabledResponse;
export const POST = disabledResponse;
