import type { AdminViewServerProps } from 'payload';

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Parses `page` and `limit` from Payload server view `searchParams` within safe bounds. */
export function parseListPaginationParams(
  searchParams: AdminViewServerProps['searchParams'] | undefined,
  defaultLimit: number,
): { page: number; limit: number } {
  const rawPage = Number(firstParam(searchParams?.['page']));
  const rawLimit = Number(firstParam(searchParams?.['limit']));

  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit =
    Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : defaultLimit;

  return { page, limit };
}

/** Keeps `?page=` and `?limit=` in sync with client pagination state without triggering RSC reload. */
export function syncUrlPagination(page: number, limit: number, defaultLimit: number): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (page > 1) {
    url.searchParams.set('page', String(page));
  } else {
    url.searchParams.delete('page');
  }
  if (limit !== defaultLimit) {
    url.searchParams.set('limit', String(limit));
  } else {
    url.searchParams.delete('limit');
  }
  const nextSearch = url.searchParams.toString();
  const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
}
