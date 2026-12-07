import config from '@payload-config';
import { getPayload, type Payload } from 'payload';

import {
  assertRecordAccess,
  NotFoundError,
  requireServiceAccess,
} from '@/lib/authz/guards';
import type { AuthzActor } from '@/lib/authz/types';
import type { Media } from '@/payload-types';

import { toImage } from './cms.mappers';

export interface MediaItemVO {
  id: number;
  filename: string;
  alt: string;
  url: string;
  filesize: number;
  createdById: number | null;
  updatedAt: string;
}

export interface MediaListVO {
  items: MediaItemVO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
}

function toMediaItemVO(doc: Media): MediaItemVO {
  const image = toImage(doc, 'thumbnail') ?? toImage(doc);
  const createdById =
    doc.createdBy && typeof doc.createdBy === 'object'
      ? doc.createdBy.id
      : typeof doc.createdBy === 'number'
        ? doc.createdBy
        : null;

  return {
    id: doc.id,
    filename: doc.filename ?? `media-${doc.id}`,
    alt: doc.alt,
    url: image?.url ?? doc.url ?? '',
    filesize: doc.filesize ?? 0,
    createdById,
    updatedAt: doc.updatedAt,
  };
}

export const mediaService = {
  async list(
    actor: AuthzActor,
    query: { page?: number; limit?: number } = {},
    payloadClient?: Payload,
  ): Promise<MediaListVO> {
    const scope = requireServiceAccess(actor, 'media', 'view');
    const payload = payloadClient ?? (await getPayload({ config }));
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 24));

    const res = await payload.find({
      collection: 'media',
      page,
      limit,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
      ...(scope === 'own' ? { where: { createdBy: { equals: actor.id } } } : {}),
    });

    return {
      items: res.docs.map(toMediaItemVO),
      totalDocs: res.totalDocs,
      page: res.page ?? page,
      limit: res.limit,
      totalPages: res.totalPages,
    };
  },

  async delete(actor: AuthzActor, id: number, payloadClient?: Payload): Promise<void> {
    requireServiceAccess(actor, 'media', 'delete');
    const payload = payloadClient ?? (await getPayload({ config }));

    const doc = await payload
      .findByID({ collection: 'media', id, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!doc) throw new NotFoundError('Media file not found');

    assertRecordAccess(actor, 'media', 'delete', doc.createdBy);
    await payload.delete({ collection: 'media', id, overrideAccess: true });
  },
};
