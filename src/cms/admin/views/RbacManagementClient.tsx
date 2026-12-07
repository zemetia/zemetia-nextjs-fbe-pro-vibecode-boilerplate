'use client';

import { useMemo, useState } from 'react';

import { formatSlug } from '@/cms/fields/slug';
import { canAccess, normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { AuthzActor, PermissionMatrix } from '@/lib/authz/types';
import type { RoleVO } from '@/types/value-objects';

import { PermissionMatrixEditor } from '../components/PermissionMatrixEditor';

interface RbacManagementClientProps {
  actor: AuthzActor;
  initialRoles: RoleVO[];
}

type Notice = { kind: 'ok' | 'err'; text: string } | null;

export function RbacManagementClient({ actor, initialRoles }: RbacManagementClientProps) {
  const [roles, setRoles] = useState<RoleVO[]>(initialRoles);
  const [selectedId, setSelectedId] = useState<number>(initialRoles[0]?.id ?? 0);
  const selected = useMemo(
    () => roles.find((r) => r.id === selectedId) ?? roles[0] ?? null,
    [roles, selectedId],
  );

  const [draftName, setDraftName] = useState(selected?.name ?? '');
  const [draftDescription, setDraftDescription] = useState(selected?.description ?? '');
  const [draftMatrix, setDraftMatrix] = useState<PermissionMatrix>(
    selected?.permissions ?? normalizePermissionMatrix({}),
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [cloneFromId, setCloneFromId] = useState<string>('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const canCreate = canAccess(actor, 'roles', 'create');
  const canEdit = canAccess(actor, 'roles', 'edit');
  const canDelete = canAccess(actor, 'roles', 'delete');

  const selectRole = (role: RoleVO) => {
    setSelectedId(role.id);
    setDraftName(role.name);
    setDraftDescription(role.description);
    setDraftMatrix(role.permissions);
    setNotice(null);
  };

  const reloadRoles = async (focusId?: number) => {
    const res = await fetch('/api/admin/roles', { credentials: 'include' });
    if (!res.ok) return;
    const body = (await res.json()) as { items: RoleVO[] };
    setRoles(body.items);
    const target = body.items.find((r) => r.id === (focusId ?? selectedId)) ?? body.items[0];
    if (target) selectRole(target);
  };

  const isSelfRole = Boolean(
    selected && !actor.role?.isSuperAdmin && actor.role?.id === selected.id,
  );
  const isLocked = Boolean(
    !selected || !canEdit || selected.isSuperAdmin || isSelfRole,
  );
  const lockReason = !selected
    ? undefined
    : selected.isSuperAdmin
      ? 'Super Admin is locked and cannot be modified'
      : isSelfRole
        ? 'You cannot modify your own role'
        : !canEdit
          ? 'Read-only view (missing roles:edit permission)'
          : undefined;

  const isDirty = Boolean(
    selected &&
      (draftName !== selected.name ||
        draftDescription !== selected.description ||
        JSON.stringify(draftMatrix) !== JSON.stringify(selected.permissions)),
  );

  const handleSave = async () => {
    if (!selected || isLocked) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/roles/${selected.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draftName,
          description: draftDescription,
          permissions: draftMatrix,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as RoleVO & { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Failed to save permissions' });
        return;
      }
      await reloadRoles(selected.id);
      setNotice({ kind: 'ok', text: `Saved permissions for "${body.name}"` });
    } catch {
      setNotice({ kind: 'err', text: 'Network error while saving permissions' });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!selected || isLocked || !selected.hasDefaultTemplate) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/roles/${selected.id}/reset`, {
        method: 'POST',
        credentials: 'include',
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Failed to reset role' });
        return;
      }
      await reloadRoles(selected.id);
      setNotice({ kind: 'ok', text: `Reset "${selected.name}" to default policy` });
    } catch {
      setNotice({ kind: 'err', text: 'Network error while resetting role' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const source = cloneFromId ? roles.find((r) => String(r.id) === cloneFromId) : undefined;
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          slug: newSlug || formatSlug(newName),
          description: newDesc,
          ...(source ? { permissions: source.permissions } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as RoleVO & { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Failed to create role' });
        return;
      }
      setCreateOpen(false);
      setNewName('');
      setNewSlug('');
      setNewDesc('');
      setCloneFromId('');
      await reloadRoles(body.id);
      setNotice({ kind: 'ok', text: `Created role "${body.name}"` });
    } catch {
      setNotice({ kind: 'err', text: 'Network error while creating role' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || selected.isSystem || selected.isSuperAdmin) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/roles/${selected.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Failed to delete role' });
        return;
      }
      setDeleteOpen(false);
      await reloadRoles();
      setNotice({ kind: 'ok', text: `Deleted role "${selected.name}"` });
    } catch {
      setNotice({ kind: 'err', text: 'Network error while deleting role' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="za-view">
      <header className="za-view__header">
        <div>
          <p className="za-dash__eyebrow">Access Control</p>
          <h1 className="za-view__title">Role &amp; RBAC Matrix</h1>
          <p className="za-view__lead">
            Configure per-resource view, create, edit, and delete scopes across pages, APIs, and
            services.
          </p>
        </div>
        {canCreate && (
          <div className="za-view__actions">
            <button
              type="button"
              className="za-btn za-btn--primary"
              onClick={() => setCreateOpen(true)}
            >
              + Create Role
            </button>
          </div>
        )}
      </header>

      {notice && (
        <div className={`za-alert za-alert--${notice.kind}`} role="status">
          <span>{notice.text}</span>
          <button type="button" className="za-link-btn" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="za-rbac-layout">
        <aside className="za-panel za-rbac-sidebar">
          <h2 className="za-panel__title">Roles ({roles.length})</h2>
          <ul className="za-role-list">
            {roles.map((r) => {
              const active = selected?.id === r.id;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`za-role-item ${active ? 'is-active' : ''}`}
                    onClick={() => selectRole(r)}
                  >
                    <div className="za-role-item__head">
                      <span className="za-role-item__name">{r.name}</span>
                      {r.isSuperAdmin && (
                        <span className="za-badge-pill za-badge-pill--warn">Locked</span>
                      )}
                      {r.isSystem && !r.isSuperAdmin && (
                        <span className="za-badge-pill za-badge-pill--muted">System</span>
                      )}
                    </div>
                    <div className="za-role-item__meta">
                      <code className="za-code">{r.slug}</code>
                      <span>{r.userCount} user(s)</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {selected && (
          <div className="za-panel za-rbac-main">
            <div className="za-rbac-main__head">
              <div className="za-rbac-meta-fields">
                <label className="za-field">
                  <span>Role Name</span>
                  <input
                    type="text"
                    className="za-input"
                    value={draftName}
                    disabled={isLocked || selected.isSystem}
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                </label>
                <label className="za-field">
                  <span>Description</span>
                  <input
                    type="text"
                    className="za-input"
                    value={draftDescription}
                    disabled={isLocked}
                    onChange={(e) => setDraftDescription(e.target.value)}
                  />
                </label>
              </div>
              {canDelete && !selected.isSystem && !selected.isSuperAdmin && (
                <button
                  type="button"
                  className="za-btn za-btn--danger"
                  disabled={busy || selected.userCount > 0}
                  title={
                    selected.userCount > 0
                      ? 'Reassign users before deleting this role'
                      : 'Delete custom role'
                  }
                  onClick={() => setDeleteOpen(true)}
                >
                  Delete Role
                </button>
              )}
            </div>

            <PermissionMatrixEditor
              value={draftMatrix}
              actor={actor}
              locked={isLocked}
              {...(lockReason ? { lockReason } : {})}
              onChange={setDraftMatrix}
            />

            <div className="za-dirty-bar">
              <div className="za-dirty-bar__status">
                {isDirty ? (
                  <span className="za-badge-pill za-badge-pill--warn">Unsaved changes</span>
                ) : (
                  <span className="za-muted">All changes saved</span>
                )}
              </div>
              <div className="za-row-actions">
                {selected.hasDefaultTemplate && !isLocked && (
                  <button
                    type="button"
                    className="za-btn za-btn--ghost"
                    disabled={busy}
                    onClick={() => void handleReset()}
                  >
                    Reset to default
                  </button>
                )}
                {isDirty && (
                  <button
                    type="button"
                    className="za-btn za-btn--ghost"
                    disabled={busy}
                    onClick={() => selectRole(selected)}
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  className="za-btn za-btn--primary"
                  disabled={busy || isLocked || !isDirty}
                  onClick={() => void handleSave()}
                >
                  {busy ? 'Saving…' : 'Save permissions'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {createOpen && (
        <div className="za-modal-backdrop" role="dialog" aria-modal="true">
          <form className="za-modal" onSubmit={(e) => void handleCreate(e)}>
            <h2 className="za-modal__title">Create Custom Role</h2>
            <label className="za-field">
              <span>Role Name</span>
              <input
                type="text"
                required
                className="za-input"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (!newSlug) setNewSlug('');
                }}
              />
            </label>
            <label className="za-field">
              <span>Slug (optional)</span>
              <input
                type="text"
                className="za-input"
                placeholder={formatSlug(newName) || 'content-reviewer'}
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
              />
            </label>
            <label className="za-field">
              <span>Description</span>
              <input
                type="text"
                className="za-input"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </label>
            <label className="za-field">
              <span>Clone permissions from (optional)</span>
              <select
                className="za-select"
                value={cloneFromId}
                onChange={(e) => setCloneFromId(e.target.value)}
              >
                <option value="">Start with empty permissions</option>
                {roles
                  .filter((r) => !r.isSuperAdmin || actor.role?.isSuperAdmin)
                  .map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--ghost"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="za-btn za-btn--primary" disabled={busy}>
                {busy ? 'Creating…' : 'Create Role'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteOpen && selected && (
        <div className="za-modal-backdrop" role="dialog" aria-modal="true">
          <div className="za-modal">
            <h2 className="za-modal__title">Delete Role</h2>
            <p className="za-muted">
              Are you sure you want to delete custom role <strong>{selected.name}</strong>?
            </p>
            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--ghost"
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="za-btn za-btn--danger"
                disabled={busy}
                onClick={() => void handleDelete()}
              >
                Delete Role
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
