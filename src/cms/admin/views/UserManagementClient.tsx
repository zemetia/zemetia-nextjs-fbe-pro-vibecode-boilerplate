'use client';

import { useRef, useState } from 'react';

import { canAccess } from '@/lib/authz/resolve';
import type { AuthzActor, UserStatus } from '@/lib/authz/types';
import type { UserListVO, UserVO } from '@/types/value-objects';

export interface AssignableRoleOption {
  id: number;
  name: string;
  slug: string;
  isSuperAdmin: boolean;
  assignable: boolean;
}

interface UserManagementClientProps {
  actor: AuthzActor;
  initialData: UserListVO;
  roles: AssignableRoleOption[];
}

type Notice = { kind: 'ok' | 'err'; text: string } | null;

const formatDate = (iso: string | null): string => {
  if (!iso) return 'Never';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export function UserManagementClient({
  actor,
  initialData,
  roles,
}: UserManagementClientProps) {
  const [data, setData] = useState<UserListVO>(initialData);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingUser, setEditingUser] = useState<UserVO | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRoleId, setFormRoleId] = useState<number>(
    roles.find((r) => r.assignable)?.id ?? roles[0]?.id ?? 0,
  );
  const [formStatus, setFormStatus] = useState<UserStatus>('active');
  const [submitting, setSubmitting] = useState(false);

  const [deletingUser, setDeletingUser] = useState<UserVO | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const canCreate = canAccess(actor, 'users', 'create');
  const canEdit = canAccess(actor, 'users', 'edit');
  const canDelete = canAccess(actor, 'users', 'delete');

  const fetchUsers = async (
    nextPage = page,
    nextSearch = search.trim(),
    nextRole = roleFilter,
    nextStatus = statusFilter,
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(nextPage), limit: '20' });
      if (nextSearch) qs.set('search', nextSearch);
      if (nextRole) qs.set('roleId', nextRole);
      if (nextStatus) qs.set('status', nextStatus);

      const res = await fetch(`/api/admin/users?${qs.toString()}`, { credentials: 'include' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice({ kind: 'err', text: body.error ?? 'Failed to load users' });
        return;
      }
      const next = (await res.json()) as UserListVO;
      setData(next);
      setPage(next.page);
    } catch {
      setNotice({ kind: 'err', text: 'Network error while loading users' });
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      void fetchUsers(1, value.trim(), roleFilter, statusFilter);
    }, 220);
  };

  const canMutateTarget = (target: UserVO): boolean => {
    if (target.id === actor.id) return false;
    if (target.isSuperAdmin && !actor.role?.isSuperAdmin) return false;
    return true;
  };

  const patchUser = async (
    target: UserVO,
    payload: { roleId?: number; status?: UserStatus },
    okMessage: string,
  ) => {
    setBusyId(target.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Update failed' });
        return;
      }
      setNotice({ kind: 'ok', text: okMessage });
      await fetchUsers();
    } catch {
      setNotice({ kind: 'err', text: 'Network error while updating user' });
    } finally {
      setBusyId(null);
    }
  };

  const openCreateModal = () => {
    setFormMode('create');
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setFormRoleId(roles.find((r) => r.assignable && r.slug === 'editor')?.id ?? roles.find((r) => r.assignable)?.id ?? 0);
    setFormStatus('active');
    setNotice(null);
  };

  const openEditModal = (u: UserVO) => {
    setFormMode('edit');
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormPassword('');
    setFormRoleId(u.roleId ?? roles[0]?.id ?? 0);
    setFormStatus(u.status);
    setNotice(null);
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      if (formMode === 'create') {
        const res = await fetch('/api/admin/users', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formName,
            email: formEmail,
            password: formPassword,
            roleId: formRoleId,
            status: formStatus,
          }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setNotice({ kind: 'err', text: body.error ?? 'Could not create user' });
          return;
        }
        setNotice({ kind: 'ok', text: `Created user ${formEmail}` });
      } else if (formMode === 'edit' && editingUser) {
        const isSelf = editingUser.id === actor.id;
        const bodyPayload: Record<string, unknown> = {
          name: formName,
          email: formEmail,
          ...(formPassword ? { password: formPassword } : {}),
          ...(!isSelf ? { roleId: formRoleId, status: formStatus } : {}),
        };
        const res = await fetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setNotice({ kind: 'err', text: body.error ?? 'Could not update user' });
          return;
        }
        setNotice({ kind: 'ok', text: `Updated ${formEmail}` });
      }
      setFormMode(null);
      setEditingUser(null);
      await fetchUsers();
    } catch {
      setNotice({ kind: 'err', text: 'Network error while saving user' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingUser) return;
    setBusyId(deletingUser.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${deletingUser.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: body.error ?? 'Could not delete user' });
        return;
      }
      setNotice({ kind: 'ok', text: `Deleted ${deletingUser.email}` });
      setDeletingUser(null);
      setDeleteConfirmText('');
      await fetchUsers();
    } catch {
      setNotice({ kind: 'err', text: 'Network error while deleting user' });
    } finally {
      setBusyId(null);
    }
  };

  const expectedDeletePhrase = deletingUser ? `delete ${deletingUser.name}` : '';

  return (
    <section className="za-view">
      <header className="za-view__header">
        <div>
          <p className="za-dash__eyebrow">Access Control</p>
          <h1 className="za-view__title">User Management</h1>
          <p className="za-view__lead">
            Manage team accounts, assign RBAC roles, and control active or suspended access.
          </p>
        </div>
        {canCreate && (
          <div className="za-view__actions">
            <button type="button" className="za-btn za-btn--primary" onClick={openCreateModal}>
              + Invite / Create User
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

      <div className="za-panel">
        <div className="za-toolbar">
          <input
            type="search"
            className="za-input za-toolbar__search"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          <select
            aria-label="Filter by role"
            className="za-select"
            value={roleFilter}
            onChange={(e) => {
              const nextRole = e.target.value;
              setRoleFilter(nextRole);
              void fetchUsers(1, search.trim(), nextRole, statusFilter);
            }}
          >
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className="za-select"
            value={statusFilter}
            onChange={(e) => {
              const nextStatus = e.target.value;
              setStatusFilter(nextStatus);
              void fetchUsers(1, search.trim(), roleFilter, nextStatus);
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <div className="za-table-wrap">
          <table className="za-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="za-table__empty">
                    {loading ? 'Loading users…' : 'No users match the current filter.'}
                  </td>
                </tr>
              ) : (
                data.items.map((u) => {
                  const isSelf = u.id === actor.id;
                  const mutable = canMutateTarget(u);
                  const rowBusy = busyId === u.id;

                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="za-user-cell">
                          <span className="za-avatar za-avatar--sm" aria-hidden="true">
                            {u.initials}
                          </span>
                          <div>
                            <div className="za-user-cell__name">
                              <span>{u.name}</span>
                              {isSelf && <span className="za-badge-pill">you</span>}
                            </div>
                            <div className="za-user-cell__email">{u.email}</div>
                          </div>
                        </div>
                      </td>

                      <td>
                        {canEdit && mutable ? (
                          <select
                            aria-label={`Role for ${u.name}`}
                            className="za-select za-select--compact"
                            value={u.roleId ? String(u.roleId) : ''}
                            disabled={rowBusy}
                            onChange={(e) =>
                              void patchUser(
                                u,
                                { roleId: Number(e.target.value) },
                                `Updated role for ${u.email}`,
                              )
                            }
                          >
                            {roles.map((r) => (
                              <option
                                key={r.id}
                                value={String(r.id)}
                                disabled={!r.assignable && r.id !== u.roleId}
                              >
                                {r.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="za-badge-pill za-badge-pill--muted">{u.roleName}</span>
                        )}
                      </td>

                      <td>
                        {canEdit && mutable ? (
                          <select
                            aria-label={`Status for ${u.name}`}
                            className="za-select za-select--compact"
                            value={u.status}
                            disabled={rowBusy}
                            onChange={(e) =>
                              void patchUser(
                                u,
                                { status: e.target.value as UserStatus },
                                `Updated status for ${u.email}`,
                              )
                            }
                          >
                            <option value="active">Active</option>
                            <option value="invited">Invited</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        ) : (
                          <span className={`za-status-pill za-status-pill--${u.status}`}>
                            {u.statusLabel}
                          </span>
                        )}
                      </td>

                      <td className="za-muted">{formatDate(u.lastLoginAt ?? u.updatedAt)}</td>

                      <td>
                        <div className="za-row-actions">
                          {canEdit && (isSelf || mutable) && (
                            <button
                              type="button"
                              className="za-btn za-btn--ghost"
                              disabled={rowBusy}
                              onClick={() => openEditModal(u)}
                            >
                              Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="za-btn za-btn--danger"
                              disabled={rowBusy || !mutable}
                              title={
                                isSelf
                                  ? 'You cannot delete your own account'
                                  : !mutable
                                    ? 'Only a Super Admin can delete a Super Admin'
                                    : 'Delete user'
                              }
                              onClick={() => {
                                setDeletingUser(u);
                                setDeleteConfirmText('');
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="za-pagination">
          <span className="za-muted">
            Showing {data.items.length} of {data.totalDocs} user(s) · Page {data.page} of{' '}
            {Math.max(1, data.totalPages)}
          </span>
          <div className="za-row-actions">
            <button
              type="button"
              className="za-btn za-btn--ghost"
              disabled={!data.hasPrevPage || loading}
              onClick={() => void fetchUsers(Math.max(1, page - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="za-btn za-btn--ghost"
              disabled={!data.hasNextPage || loading}
              onClick={() => void fetchUsers(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {formMode && (
        <div className="za-modal-backdrop" role="dialog" aria-modal="true">
          <form className="za-modal" onSubmit={(e) => void submitForm(e)}>
            <h2 className="za-modal__title">
              {formMode === 'create' ? 'Invite / Create User' : `Edit ${editingUser?.name}`}
            </h2>

            <label className="za-field">
              <span>Name</span>
              <input
                type="text"
                required
                className="za-input"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </label>

            <label className="za-field">
              <span>Email</span>
              <input
                type="email"
                required
                className="za-input"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </label>

            <label className="za-field">
              <span>
                {formMode === 'create' ? 'Password' : 'New Password (leave blank to keep)'}
              </span>
              <input
                type="password"
                required={formMode === 'create'}
                minLength={8}
                className="za-input"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
              />
            </label>

            <div className="za-field-row">
              <label className="za-field">
                <span>Role</span>
                <select
                  className="za-select"
                  value={String(formRoleId)}
                  disabled={editingUser?.id === actor.id}
                  onChange={(e) => setFormRoleId(Number(e.target.value))}
                >
                  {roles.map((r) => (
                    <option
                      key={r.id}
                      value={String(r.id)}
                      disabled={!r.assignable && r.id !== formRoleId}
                    >
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="za-field">
                <span>Status</span>
                <select
                  className="za-select"
                  value={formStatus}
                  disabled={editingUser?.id === actor.id}
                  onChange={(e) => setFormStatus(e.target.value as UserStatus)}
                >
                  <option value="active">Active</option>
                  <option value="invited">Invited</option>
                  <option value="suspended">Suspended</option>
                </select>
              </label>
            </div>

            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--ghost"
                onClick={() => setFormMode(null)}
              >
                Cancel
              </button>
              <button type="submit" className="za-btn za-btn--primary" disabled={submitting}>
                {submitting ? 'Saving…' : formMode === 'create' ? 'Create User' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingUser && (
        <div className="za-modal-backdrop" role="dialog" aria-modal="true">
          <div className="za-modal">
            <h2 className="za-modal__title">Delete User</h2>
            <p className="za-muted">
              This action permanently removes <strong>{deletingUser.email}</strong>. Type{' '}
              <code className="za-code">{expectedDeletePhrase}</code> to confirm.
            </p>
            <input
              type="text"
              className="za-input"
              placeholder={expectedDeletePhrase}
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--ghost"
                onClick={() => setDeletingUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="za-btn za-btn--danger"
                disabled={
                  deleteConfirmText !== expectedDeletePhrase || busyId === deletingUser.id
                }
                onClick={() => void confirmDelete()}
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
