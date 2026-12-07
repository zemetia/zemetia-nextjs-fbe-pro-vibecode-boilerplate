import type { UserStatus } from '@/lib/authz/types';

export interface UserVO {
  id: number;
  name: string;
  email: string;
  initials: string;
  status: UserStatus;
  statusLabel: string;
  roleId: number | null;
  roleName: string;
  roleSlug: string;
  isSuperAdmin: boolean;
  tokenVersion: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserListVO {
  items: UserVO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
