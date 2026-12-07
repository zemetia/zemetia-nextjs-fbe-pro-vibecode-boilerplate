import { z } from 'zod';

import { emailSchema, nameSchema, paginationSchema, passwordSchema } from './common';

export const userStatusSchema = z.enum(['active', 'invited', 'suspended']);

export const listUsersQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  roleId: z.coerce.number().int().positive().optional(),
  status: userStatusSchema.optional(),
});

export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema.transform((v) => v.trim().toLowerCase()),
  password: passwordSchema,
  roleId: z.coerce.number().int().positive(),
  status: userStatusSchema.default('active'),
});

export const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.transform((v) => v.trim().toLowerCase()).optional(),
    password: passwordSchema.optional(),
    roleId: z.coerce.number().int().positive().optional(),
    status: userStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateUserRoleSchema = z.object({
  roleId: z.coerce.number().int().positive(),
});

export const updateUserStatusSchema = z.object({
  status: userStatusSchema,
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
