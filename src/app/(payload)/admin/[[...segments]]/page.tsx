import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import config from '@payload-config';
import { RootPage, generatePageMetadata } from '@payloadcms/next/views';

import { importMap } from '../importMap.js';

type Args = {
  params: Promise<{
    segments: string[];
  }>;
  searchParams: Promise<{
    [key: string]: string | string[];
  }>;
};

const DISABLED_ADMIN_COLLECTION_PAGES = new Set(['users', 'roles', 'audit-logs']);

async function assertAllowedAdminRoute(params: Args['params']): Promise<void> {
  const { segments } = await params;
  if (
    segments?.[0] === 'collections' &&
    segments[1] &&
    DISABLED_ADMIN_COLLECTION_PAGES.has(segments[1])
  ) {
    notFound();
  }
}

export const generateMetadata = async ({ params, searchParams }: Args): Promise<Metadata> => {
  await assertAllowedAdminRoute(params);
  return generatePageMetadata({ config, params, searchParams });
};

const Page = async ({ params, searchParams }: Args) => {
  await assertAllowedAdminRoute(params);
  return RootPage({ config, params, searchParams, importMap });
};

export default Page;
