import type { UserStatus } from '@/lib/authz/types';

import type { RoleDTO } from './role.dto';

export interface UserDTO {
  id: number;
  name: string;
  email: string;
  status: UserStatus;
  role: number | RoleDTO | null;
  tokenVersion: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserListDTO {
  docs: UserDTO[];
  totalDocs: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
