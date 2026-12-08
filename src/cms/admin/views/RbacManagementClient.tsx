'use client';

import { Lock, Plus, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { formatSlug } from '@/cms/fields/slug';
import { canAccess, normalizePermissionMatrix } from '@/lib/authz/resolve';
import { RESOURCES } from '@/lib/authz/resources';
import type { AuthzActor, PermissionMatrix } from '@/lib/authz/types';
import type { RoleListVO, RoleVO } from '@/types/value-objects';

import { PaginationBar } from '../components/PaginationBar';
import { PermissionMatrixEditor } from '../components/PermissionMatrixEditor';
import { syncUrlPagination } from '../pagination';

const DEFAULT_ROLES_LIMIT = 10;
const ROLE_PAGE_SIZES = [5, 10, 20, 50] as const;

interface RbacManagementClientProps {
  actor: AuthzActor;
  initialData: RoleListVO;
  initialAllRoles: RoleVO[];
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

export function RbacManagementClient({
  actor,
  initialData,
  initialAllRoles,
}: RbacManagementClientProps) {
  const [data, setData] = useState<RoleListVO>(initialData);
  const [allRoles, setAllRoles] = useState<RoleVO[]>(initialAllRoles);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit || DEFAULT_ROLES_LIMIT);
  const [roleSearch, setRoleSearch] = useState('');
  const [loadingRoles, setLoadingRoles] = useState(false);
  const roleSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const initialSelected = initialData.items[0] ?? initialAllRoles[0] ?? null;
  const [selectedRole, setSelectedRole] = useState<RoleVO | null>(initialSelected);
  const [search, setSearch] = useState('');

  const [draftName, setDraftName] = useState(initialSelected?.name ?? '');
  const [draftDescription, setDraftDescription] = useState(initialSelected?.description ?? '');
  const [draftMatrix, setDraftMatrix] = useState<PermissionMatrix>(
    initialSelected?.permissions ?? normalizePermissionMatrix({}),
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

  const selected = useMemo(() => {
    if (!selectedRole) return data.items[0] ?? null;
    return data.items.find((r) => r.id === selectedRole.id) ?? selectedRole;
  }, [data.items, selectedRole]);

  const selectRole = (role: RoleVO) => {
    setSelectedRole(role);
    setDraftName(role.name);
    setDraftDescription(role.description);
    setDraftMatrix(role.permissions);
    setNotice(null);
  };

  const fetchRoles = async (
    nextPage = page,
    nextLimit = limit,
    nextSearch = roleSearch.trim(),
    focusRole?: RoleVO,
  ) => {
    setLoadingRoles(true);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (nextSearch) qs.set('search', nextSearch);
      const res = await fetch(`/api/admin/roles?${qs.toString()}`, { credentials: 'include' });
      if (!res.ok) return null;
      const next = (await res.json()) as RoleListVO;
      if (next.items.length === 0 && next.totalPages > 0 && next.page > next.totalPages) {
        return fetchRoles(next.totalPages, nextLimit, nextSearch, focusRole);
      }
      setData(next);
      setPage(next.page);
      setLimit(next.limit);
      syncUrlPagination(next.page, next.limit, DEFAULT_ROLES_LIMIT);
      if (focusRole) {
        const refreshed = next.items.find((r) => r.id === focusRole.id) ?? focusRole;
        selectRole(refreshed);
      }
      return next;
    } finally {
      setLoadingRoles(false);
    }
  };

  const refreshAllRoles = async () => {
    const res = await fetch('/api/admin/roles?page=1&limit=100', { credentials: 'include' });
    if (!res.ok) return null;
    const body = (await res.json()) as RoleListVO;
    setAllRoles(body.items);
    return body.items;
  };

  const handleRoleSearchChange = (value: string) => {
    setRoleSearch(value);
    if (roleSearchTimerRef.current) clearTimeout(roleSearchTimerRef.current);
    roleSearchTimerRef.current = setTimeout(() => {
      void fetchRoles(1, limit, value.trim());
    }, 220);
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

  const totalUsers = useMemo(() => allRoles.reduce((sum, r) => sum + r.userCount, 0), [allRoles]);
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
      await Promise.all([fetchRoles(page, limit, roleSearch.trim(), body), refreshAllRoles()]);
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
      const body = (await res.json().catch(() => ({}))) as RoleVO & { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Failed to reset role' });
        return;
      }
      await Promise.all([fetchRoles(page, limit, roleSearch.trim(), body), refreshAllRoles()]);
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
      const source = cloneFromId ? allRoles.find((r) => String(r.id) === cloneFromId) : undefined;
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
      setRoleSearch('');
      const latestAll = await refreshAllRoles();
      const totalCount = latestAll?.length ?? data.totalDocs + 1;
      const targetPage = Math.max(1, Math.ceil(totalCount / limit));
      await fetchRoles(targetPage, limit, '', body);
      setNotice({ kind: 'ok', text: `Created role "${body.name}"` });
    } catch {
      setNotice({ kind: 'err', text: 'Network error while creating role' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || selected.isSystem || selected.isSuperAdmin) return;
    const deletedName = selected.name;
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
      const [nextList] = await Promise.all([
        fetchRoles(page, limit, roleSearch.trim()),
        refreshAllRoles(),
      ]);
      const fallback = nextList?.items[0] ?? null;
      if (fallback) selectRole(fallback);
      setNotice({ kind: 'ok', text: `Deleted role "${deletedName}"` });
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
            <span className="za-roles-dir__heading">Roles ({data.totalDocs})</span>
            <span className="za-roles-dir__total">{totalUsers} users total</span>
          </div>

          <div className="za-roles-dir__search">
            <div className="za-search-box za-search-box--full">
              <Search aria-hidden="true" />
              <input
                type="search"
                className="za-input"
                placeholder="Filter roles..."
                aria-label="Filter roles"
                value={roleSearch}
                onChange={(e) => handleRoleSearchChange(e.target.value)}
              />
            </div>
          </div>

          <ul className="za-role-list">
            {data.items.length === 0 ? (
              <li className="za-table__empty" style={{ padding: '20px 12px' }}>
                {loadingRoles ? 'Loading roles…' : 'No roles match the filter.'}
              </li>
            ) : (
              data.items.map((r) => {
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
              })
            )}
          </ul>

          <PaginationBar
            compact
            page={data.page}
            limit={limit}
            totalDocs={data.totalDocs}
            totalPages={data.totalPages}
            hasPrevPage={data.hasPrevPage}
            hasNextPage={data.hasNextPage}
            itemCount={data.items.length}
            itemLabel="roles"
            loading={loadingRoles}
            pageSizeOptions={ROLE_PAGE_SIZES}
            onPageChange={(nextPage) => void fetchRoles(nextPage, limit, roleSearch.trim())}
            onLimitChange={(nextLimit) => void fetchRoles(1, nextLimit, roleSearch.trim())}
          />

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
                  {allRoles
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
