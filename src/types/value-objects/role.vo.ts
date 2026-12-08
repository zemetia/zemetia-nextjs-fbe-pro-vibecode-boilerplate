import type { PermissionMatrix } from '@/lib/authz/types';

export interface RoleVO {
  id: number;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
  hasDefaultTemplate: boolean;
  permissions: PermissionMatrix;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleListVO {
  items: RoleVO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
