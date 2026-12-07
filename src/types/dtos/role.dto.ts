import type { PermissionMatrix } from '@/lib/authz/types';

export interface RoleDTO {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  isSuperAdmin: boolean;
  permissions: PermissionMatrix;
  createdAt: string;
  updatedAt: string;
}

export interface RoleListDTO {
  docs: RoleDTO[];
  totalDocs: number;
}
