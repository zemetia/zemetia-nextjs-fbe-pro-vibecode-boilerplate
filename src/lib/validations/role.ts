import { z } from 'zod';

import { nameSchema, paginationSchema } from './common';

export const scopeModeSchema = z.enum(['none', 'own', 'all']);

export const permissionCellSchema = z.object({
  view: scopeModeSchema,
  create: z.boolean(),
  edit: scopeModeSchema,
  delete: scopeModeSchema,
});

export const permissionMatrixSchema = z.record(z.string(), permissionCellSchema);

export const createRoleSchema = z.object({
  name: nameSchema,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, 'Slug must be at least 2 characters')
    .max(60, 'Slug is too long')
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  description: z.string().trim().max(400).optional(),
  permissions: permissionMatrixSchema.optional(),
});

export const updateRoleSchema = z.object({
  name: nameSchema.optional(),
  description: z.string().trim().max(400).optional(),
  permissions: permissionMatrixSchema,
});

export const listRolesQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
});

export type ListRolesQuery = z.infer<typeof listRolesQuerySchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
