'use client';

import { Lock, Plus, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { formatSlug } from '@/cms/fields/slug';
import { canAccess, normalizePermissionMatrix } from '@/lib/authz/resolve';
import { RESOURCES } from '@/lib/authz/resources';
import type { AuthzActor, PermissionMatrix } from '@/lib/authz/types';
import type { RoleVO } from '@/types/value-objects';

import { PermissionMatrixEditor } from '../components/PermissionMatrixEditor';

interface RbacManagementClientProps {
  actor: AuthzActor;
  initialRoles: RoleVO[];
}

type Notice = { kind: 'ok' | 'err'; text: string } | null;

function countEnabledPermissions(matrix: PermissionMatrix): { enabled: number; total: number } {
  let enabled = 0;
  let total = 0;
  for (const def of RESOURCES) {
    const cell = matrix[def.key];
    total += def.readOnly ? 1 : 4;
    if (!cell) continue;
    if (cell.view !== 'none') enabled += 1;
    if (!def.readOnly) {
      if (cell.create) enabled += 1;
      if (cell.edit !== 'none') enabled += 1;
      if (cell.delete !== 'none') enabled += 1;
    }
  }
  return { enabled, total };
}

export function RbacManagementClient({ actor, initialRoles }: RbacManagementClientProps) {
  const [roles, setRoles] = useState<RoleVO[]>(initialRoles);
  const [selectedId, setSelectedId] = useState<number>(initialRoles[0]?.id ?? 0);
  const [search, setSearch] = useState('');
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
  const isLocked = Boolean(!selected || !canEdit || selected.isSuperAdmin || isSelfRole);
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

  const totalUsers = useMemo(() => roles.reduce((sum, r) => sum + r.userCount, 0), [roles]);
  const permSummary = useMemo(() => countEnabledPermissions(draftMatrix), [draftMatrix]);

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
      <div className="za-page-head">
        <div>
          <h1 className="za-page-head__title">Roles &amp; Permissions</h1>
          <p className="za-panel__subtitle">
            Configure resource scopes across Payload collections, API routes, and services.
          </p>
        </div>

        <div className="za-page-head__actions">
          <div className="za-search-box">
            <Search aria-hidden="true" />
            <input
              type="search"
              className="za-input"
              placeholder="Search resources..."
              aria-label="Search resources"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {canCreate && (
            <button
              type="button"
              className="za-btn za-btn--primary"
              onClick={() => setCreateOpen(true)}
            >
              <Plus aria-hidden="true" />
              Create Role
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className={`za-alert za-alert--${notice.kind}`} role="status">
          <span>{notice.text}</span>
          <button type="button" className="za-link-btn" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="za-rbac-layout">
        <aside className="za-roles-dir">
          <div className="za-roles-dir__head">
            <span className="za-roles-dir__heading">Roles ({roles.length})</span>
            <span className="za-roles-dir__total">{totalUsers} users total</span>
          </div>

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
                      {(r.isSystem || r.isSuperAdmin) && (
                        <span
                          className="za-badge-pill za-badge-pill--muted"
                          style={{ fontSize: '11px' }}
                        >
                          <Lock size={11} aria-hidden="true" />
                          {r.isSuperAdmin ? 'Locked' : 'System'}
                        </span>
                      )}
                    </div>
                    {r.description && <p className="za-role-item__desc">{r.description}</p>}
                    <span className="za-role-item__users">
                      <Users aria-hidden="true" />
                      {r.userCount} user{r.userCount === 1 ? '' : 's'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="za-roles-dir__foot">
            <ShieldCheck aria-hidden="true" />
            <span>System roles keep core safety locks.</span>
          </div>
        </aside>

        {selected && (
          <div className="za-rbac-pane">
            <div className="za-role-header-card">
              <div className="za-role-header-card__top">
                <div>
                  <div className="za-role-header-card__title-row">
                    <h2 className="za-role-header-card__title">{draftName || selected.name}</h2>
                    <span className="za-badge-pill">
                      {selected.userCount} user{selected.userCount === 1 ? '' : 's'}
                    </span>
                    {isDirty && (
                      <span className="za-badge-pill za-badge-pill--warn">Unsaved changes</span>
                    )}
                  </div>
                  <p className="za-panel__subtitle">
                    {draftDescription || selected.description || selected.slug} ·{' '}
                    {permSummary.enabled} of {permSummary.total} permissions enabled
                  </p>
                </div>

                <div className="za-row-actions">
                  {selected.hasDefaultTemplate && !isLocked && (
                    <button
                      type="button"
                      className="za-btn za-btn--secondary"
                      disabled={busy}
                      onClick={() => void handleReset()}
                    >
                      Reset Default
                    </button>
                  )}
                  {canDelete && !selected.isSystem && !selected.isSuperAdmin && (
                    <button
                      type="button"
                      className="za-btn za-btn--danger-outline"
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
                    {busy ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>

              {!isLocked && (
                <div className="za-role-header-card__meta-inputs">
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
              )}
            </div>

            <PermissionMatrixEditor
              value={draftMatrix}
              actor={actor}
              locked={isLocked}
              externalSearch={search}
              {...(lockReason ? { lockReason } : {})}
              onChange={setDraftMatrix}
            />
          </div>
        )}
      </div>

      {createOpen && (
        <div className="za-modal-backdrop" role="dialog" aria-modal="true">
          <form className="za-modal" onSubmit={(e) => void handleCreate(e)}>
            <div className="za-modal__header">
              <div className="za-modal__header-left">
                <span className="za-modal__icon-badge" aria-hidden="true">
                  <ShieldCheck />
                </span>
                <div>
                  <h2 className="za-modal__title">Create Custom Role</h2>
                  <p className="za-modal__subtitle">
                    Define a new RBAC role and optionally clone an existing policy.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="za-modal__close"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="za-modal__body">
              <div className="za-field-row">
                <label className="za-field">
                  <span>Role Name</span>
                  <input
                    type="text"
                    required
                    placeholder="Content Reviewer"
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
              </div>
              <label className="za-field">
                <span>Description</span>
                <input
                  type="text"
                  placeholder="Reviews and approves draft pages"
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
            </div>

            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--secondary"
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
          <div className="za-modal za-modal--narrow">
            <div className="za-modal__body">
              <div className="za-modal__top-row">
                <span className="za-modal__danger-badge" aria-hidden="true">
                  <Trash2 />
                </span>
                <button
                  type="button"
                  className="za-modal__close"
                  aria-label="Close modal"
                  onClick={() => setDeleteOpen(false)}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <div>
                <h2 className="za-modal__title" style={{ fontSize: '18px' }}>
                  Delete Custom Role?
                </h2>
                <p className="za-muted" style={{ margin: '6px 0 0', lineHeight: 1.5 }}>
                  Are you sure you want to permanently delete <strong>{selected.name}</strong>?
                </p>
              </div>
            </div>
            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--secondary"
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
