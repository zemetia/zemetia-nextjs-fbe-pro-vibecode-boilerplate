import type {
  PermissionMatrix,
  ResourceDef,
  ResourceGroup,
  ResourcePermissionCell,
  RoleTemplateDef,
} from './types';

export const RESOURCE_GROUPS: readonly ResourceGroup[] = [
  'Content',
  'Access Control',
  'Configuration',
  'Account',
] as const;

export const RESOURCES: readonly ResourceDef[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    description: 'Studio overview metrics, quick actions, and recent activity.',
    group: 'Content',
    pages: ['/admin', '/admin/dashboard'],
    apis: [],
    services: ['dashboard.stats'],
    supportsOwnScope: false,
    readOnly: true,
    locked: false,
  },
  {
    key: 'pages',
    label: 'Pages',
    description: 'Public CMS pages, drafts, live preview, and block layouts.',
    group: 'Content',
    pages: ['/admin/collections/pages'],
    apis: ['/api/pages'],
    services: ['cmsService.getPage', 'pages.create', 'pages.update', 'pages.delete'],
    supportsOwnScope: true,
    readOnly: false,
    locked: false,
  },
  {
    key: 'media',
    label: 'Media Library',
    description: 'Images and uploaded assets stored in Cloudflare R2.',
    group: 'Content',
    pages: ['/admin/collections/media'],
    apis: ['/api/media', '/api/admin/media'],
    services: ['mediaService.list', 'mediaService.upload', 'mediaService.delete'],
    supportsOwnScope: true,
    readOnly: false,
    locked: false,
  },
  {
    key: 'users',
    label: 'Users',
    description: 'Team accounts, status lifecycle, and role assignments.',
    group: 'Access Control',
    pages: ['/admin/user-management', '/admin/collections/users'],
    apis: ['/api/admin/users', '/api/users'],
    services: [
      'userService.list',
      'userService.create',
      'userService.update',
      'userService.updateRole',
      'userService.updateStatus',
      'userService.delete',
    ],
    supportsOwnScope: false,
    readOnly: false,
    locked: false,
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    description: 'Custom roles and per-resource RBAC permission matrices.',
    group: 'Access Control',
    pages: ['/admin/rbac', '/admin/access-management', '/admin/collections/roles'],
    apis: ['/api/admin/roles', '/api/roles'],
    services: [
      'roleService.list',
      'roleService.getById',
      'roleService.create',
      'roleService.updatePermissions',
      'roleService.resetDefault',
      'roleService.delete',
    ],
    supportsOwnScope: false,
    readOnly: false,
    locked: false,
  },
  {
    key: 'audit-logs',
    label: 'Audit Logs',
    description: 'Immutable append-only log of security and RBAC mutations.',
    group: 'Access Control',
    pages: ['/admin/audit-logs', '/admin/collections/audit-logs'],
    apis: ['/api/admin/audit-logs', '/api/audit-logs'],
    services: ['auditService.list', 'auditService.record'],
    supportsOwnScope: false,
    readOnly: true,
    locked: false,
  },
  {
    key: 'site-settings',
    label: 'Site Settings',
    description: 'Brand identity, contact details, social links, and announcement bar.',
    group: 'Configuration',
    pages: ['/admin/globals/site-settings'],
    apis: ['/api/globals/site-settings'],
    services: ['cmsService.getSiteSettings', 'siteSettings.update'],
    supportsOwnScope: false,
    readOnly: false,
    locked: false,
  },
  {
    key: 'header',
    label: 'Header Navigation',
    description: 'Primary header links, badges, and call-to-action button.',
    group: 'Configuration',
    pages: ['/admin/globals/header'],
    apis: ['/api/globals/header'],
    services: ['cmsService.getNavigation', 'header.update'],
    supportsOwnScope: false,
    readOnly: false,
    locked: false,
  },
  {
    key: 'footer',
    label: 'Footer Navigation',
    description: 'Footer blurb, link columns, copyright, and social toggle.',
    group: 'Configuration',
    pages: ['/admin/globals/footer'],
    apis: ['/api/globals/footer'],
    services: ['cmsService.getNavigation', 'footer.update'],
    supportsOwnScope: false,
    readOnly: false,
    locked: false,
  },
  {
    key: 'profile',
    label: 'My Profile',
    description: 'Personal account profile and password settings (always accessible).',
    group: 'Account',
    pages: ['/admin/account', '/admin/profile'],
    apis: ['/api/auth/me', '/api/users/me'],
    services: ['profile.read', 'profile.update'],
    supportsOwnScope: true,
    readOnly: false,
    locked: true,
  },
] as const;

const RESOURCE_MAP = new Map<string, ResourceDef>(RESOURCES.map((r) => [r.key, r]));

export const getResource = (key: string): ResourceDef | undefined => RESOURCE_MAP.get(key);

export function resourcesByGroup(): Record<ResourceGroup, ResourceDef[]> {
  const grouped: Record<ResourceGroup, ResourceDef[]> = {
    Content: [],
    'Access Control': [],
    Configuration: [],
    Account: [],
  };
  for (const def of RESOURCES) {
    grouped[def.group].push(def);
  }
  return grouped;
}

/** Longest-prefix-first route mapping for page/navigation access checks. */
export const ROUTE_RESOURCES: readonly { prefix: string; resource: string }[] = RESOURCES.flatMap(
  (def) => def.pages.map((prefix) => ({ prefix, resource: def.key })),
).sort((a, b) => b.prefix.length - a.prefix.length);

/** Preferred landing route order when a role lacks `dashboard:view`. */
export const LANDING_ORDER: readonly { resource: string; path: string }[] = [
  { resource: 'dashboard', path: '/admin' },
  { resource: 'pages', path: '/admin/collections/pages' },
  { resource: 'media', path: '/admin/collections/media' },
  { resource: 'users', path: '/admin/user-management' },
  { resource: 'roles', path: '/admin/rbac' },
  { resource: 'audit-logs', path: '/admin/audit-logs' },
  { resource: 'site-settings', path: '/admin/globals/site-settings' },
  { resource: 'profile', path: '/admin/account' },
];

const NONE_CELL: ResourcePermissionCell = {
  view: 'none',
  create: false,
  edit: 'none',
  delete: 'none',
};

const fullCellFor = (def: ResourceDef): ResourcePermissionCell => ({
  view: 'all',
  create: !def.readOnly,
  edit: def.readOnly ? 'none' : 'all',
  delete: def.readOnly ? 'none' : 'all',
});

const PROFILE_CELL: ResourcePermissionCell = {
  view: 'own',
  create: false,
  edit: 'own',
  delete: 'none',
};

function buildMatrix(overrides: Partial<PermissionMatrix>): PermissionMatrix {
  const matrix: PermissionMatrix = {};
  for (const def of RESOURCES) {
    if (def.locked) {
      matrix[def.key] = overrides[def.key] ?? PROFILE_CELL;
      continue;
    }
    matrix[def.key] = overrides[def.key] ?? { ...NONE_CELL };
  }
  return matrix;
}

const SUPER_ADMIN_MATRIX: PermissionMatrix = Object.fromEntries(
  RESOURCES.map((def) => [def.key, fullCellFor(def)]),
);

const ADMIN_MATRIX: PermissionMatrix = buildMatrix({
  dashboard: { view: 'all', create: false, edit: 'none', delete: 'none' },
  pages: { view: 'all', create: true, edit: 'all', delete: 'all' },
  media: { view: 'all', create: true, edit: 'all', delete: 'all' },
  users: { view: 'all', create: true, edit: 'all', delete: 'all' },
  roles: { view: 'all', create: false, edit: 'none', delete: 'none' },
  'audit-logs': { view: 'all', create: false, edit: 'none', delete: 'none' },
  'site-settings': { view: 'all', create: false, edit: 'all', delete: 'none' },
  header: { view: 'all', create: false, edit: 'all', delete: 'none' },
  footer: { view: 'all', create: false, edit: 'all', delete: 'none' },
  profile: PROFILE_CELL,
});

const EDITOR_MATRIX: PermissionMatrix = buildMatrix({
  dashboard: { view: 'all', create: false, edit: 'none', delete: 'none' },
  pages: { view: 'all', create: true, edit: 'all', delete: 'own' },
  media: { view: 'all', create: true, edit: 'own', delete: 'own' },
  profile: PROFILE_CELL,
});

const VIEWER_MATRIX: PermissionMatrix = buildMatrix({
  dashboard: { view: 'all', create: false, edit: 'none', delete: 'none' },
  pages: { view: 'all', create: false, edit: 'none', delete: 'none' },
  media: { view: 'all', create: false, edit: 'none', delete: 'none' },
  profile: PROFILE_CELL,
});

export const DEFAULT_ROLE_TEMPLATES: readonly RoleTemplateDef[] = [
  {
    slug: 'super-admin',
    name: 'Super Admin',
    description: 'Full unrestricted access across all content, settings, roles, and users.',
    isSystem: true,
    isSuperAdmin: true,
    permissions: SUPER_ADMIN_MATRIX,
  },
  {
    slug: 'admin',
    name: 'Admin',
    description:
      'Manages content, site settings, and team members without modifying role policies.',
    isSystem: true,
    isSuperAdmin: false,
    permissions: ADMIN_MATRIX,
  },
  {
    slug: 'editor',
    name: 'Editor',
    description: 'Creates and edits pages and manages own media assets.',
    isSystem: true,
    isSuperAdmin: false,
    permissions: EDITOR_MATRIX,
  },
  {
    slug: 'viewer',
    name: 'Viewer',
    description: 'Read-only access to published/draft pages and media library.',
    isSystem: true,
    isSuperAdmin: false,
    permissions: VIEWER_MATRIX,
  },
] as const;

export const getDefaultRoleTemplate = (slug: string): RoleTemplateDef | undefined =>
  DEFAULT_ROLE_TEMPLATES.find((t) => t.slug === slug);
