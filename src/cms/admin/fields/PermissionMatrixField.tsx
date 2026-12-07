'use client';

import { FieldLabel, useAuth, useDocumentInfo, useField } from '@payloadcms/ui';
import type { JSONFieldClientProps } from 'payload';

import { actorFromSessionUser } from '@/lib/authz/actor';
import { normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { PermissionMatrix } from '@/lib/authz/types';

import { PermissionMatrixEditor } from '../components/PermissionMatrixEditor';

export function PermissionMatrixField({ field, path }: JSONFieldClientProps) {
  const { value, setValue, disabled } = useField<PermissionMatrix>({ path });
  const { id, initialData } = useDocumentInfo();
  const { user } = useAuth();
  const actor = actorFromSessionUser(user);

  const isSuperAdminRole = Boolean(initialData?.['isSuperAdmin']);
  const isSelfRole = typeof id === 'number' && !actor?.role?.isSuperAdmin && actor?.role?.id === id;
  const locked = Boolean(disabled) || isSuperAdminRole || isSelfRole;
  const lockReason = isSuperAdminRole
    ? 'Super Admin role permissions are locked'
    : isSelfRole
      ? 'You cannot modify your own role'
      : undefined;

  const matrix = normalizePermissionMatrix(
    value && typeof value === 'object' && !Array.isArray(value) ? value : {},
  );

  return (
    <div className="za-field-matrix">
      <FieldLabel
        label={field?.label ?? 'Permissions'}
        path={path}
        required={Boolean(field?.required)}
      />
      <PermissionMatrixEditor
        value={matrix}
        actor={actor}
        locked={locked}
        {...(lockReason ? { lockReason } : {})}
        onChange={(next) => setValue(next)}
      />
    </div>
  );
}
