export type ScopeMode = 'none' | 'own' | 'all';

export type AuthzAction = 'view' | 'create' | 'edit' | 'delete';

export type UserStatus = 'active' | 'invited' | 'suspended';

export type ResourceGroup = 'Content' | 'Access Control' | 'Configuration' | 'Account';

export interface ResourcePermissionCell {
  view: ScopeMode;
  create: boolean;
  edit: ScopeMode;
  delete: ScopeMode;
}

export type PermissionMatrix = Record<string, ResourcePermissionCell>;

export interface ResourceDef {
  key: string;
  label: string;
  description: string;
  group: ResourceGroup;
  pages: readonly string[];
  apis: readonly string[];
  services: readonly string[];
  supportsOwnScope: boolean;
  readOnly: boolean;
  locked: boolean;
}

export interface AuthzRole {
  id: number;
  name: string;
  slug: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
  permissions: PermissionMatrix;
}

export interface AuthzActor {
  id: number;
  email: string;
  name: string;
  status: UserStatus;
  tokenVersion: number;
  role: AuthzRole | null;
}

export interface RoleTemplateDef {
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
  permissions: PermissionMatrix;
}
