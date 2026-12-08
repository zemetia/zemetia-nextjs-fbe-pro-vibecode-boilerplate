'use client';

import {
  Check,
  Download,
  Info,
  Mail,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { canAccess } from '@/lib/authz/resolve';
import type { AuthzActor, PermissionMatrix, UserStatus } from '@/lib/authz/types';
import type { UserListVO, UserVO } from '@/types/value-objects';

export interface AssignableRoleOption {
  id: number;
  name: string;
  slug: string;
  description: string;
  isSuperAdmin: boolean;
  assignable: boolean;
  userCount: number;
  permissions: PermissionMatrix;
}

export interface UserSummaryStats {
  total: number;
  active: number;
  invited: number;
  suspended: number;
}

interface UserManagementClientProps {
  actor: AuthzActor;
  initialData: UserListVO;
  roles: AssignableRoleOption[];
  stats: UserSummaryStats;
}

type Notice = { kind: 'ok' | 'err'; text: string } | null;

const formatDate = (iso: string | null): string => {
  if (!iso) return 'Never';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const avatarToneFor = (u: UserVO): string => {
  if (u.isSuperAdmin) return 'accent';
  if (u.status === 'suspended') return 'danger';
  if (u.status === 'invited') return 'warning';
  if (u.roleSlug === 'admin') return 'success';
  return 'default';
};

const describeRoleSummary = (role: AssignableRoleOption | undefined): string[] => {
  if (!role) return [];
  if (role.isSuperAdmin) {
    return [
      'Full unrestricted access across all collections & globals',
      'User lifecycle, RBAC policy matrix & audit trail access',
    ];
  }
  const pagesCell = role.permissions['pages'];
  const mediaCell = role.permissions['media'];
  const usersCell = role.permissions['users'];
  const lines: string[] = [];
  if (pagesCell && pagesCell.view !== 'none') {
    lines.push(
      `Pages — View (${pagesCell.view})${pagesCell.create ? ', Create' : ''}${pagesCell.edit !== 'none' ? `, Edit (${pagesCell.edit})` : ''}`,
    );
  }
  if (mediaCell && mediaCell.view !== 'none') {
    lines.push(
      `Media Library — View (${mediaCell.view})${mediaCell.create ? ', Upload' : ''}${mediaCell.delete !== 'none' ? ', Delete' : ''}`,
    );
  }
  if (usersCell && usersCell.view !== 'none') {
    lines.push(
      `User Management — View${usersCell.create ? ', Invite' : ''}${usersCell.edit !== 'none' ? ', Edit' : ''}`,
    );
  }
  return lines.length > 0 ? lines : ['Profile access only (read-only workspace scope)'];
};

export function UserManagementClient({
  actor,
  initialData,
  roles,
  stats,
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

  const activeRate = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 100;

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

  const exportCsv = () => {
    const header = ['ID', 'Name', 'Email', 'Role', 'Status', 'Last Active'];
    const escapeCell = (val: string) => `"${val.replaceAll('"', '""')}"`;
    const rows = data.items.map((u) => [
      String(u.id),
      escapeCell(u.name),
      escapeCell(u.email),
      escapeCell(u.roleName),
      escapeCell(u.statusLabel),
      escapeCell(formatDate(u.lastLoginAt ?? u.updatedAt)),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'workspace-users.csv';
    link.click();
    URL.revokeObjectURL(url);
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
    setFormRoleId(
      roles.find((r) => r.assignable && r.slug === 'editor')?.id ??
        roles.find((r) => r.assignable)?.id ??
        0,
    );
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
  const selectedModalRole = roles.find((r) => r.id === formRoleId);
  const selectedModalPerms = describeRoleSummary(selectedModalRole);
  const totalPages = Math.max(1, data.totalPages);
  const maxPageWindow = Math.min(5, totalPages);
  const windowStart = Math.max(
    1,
    Math.min(data.page - Math.floor(maxPageWindow / 2), totalPages - maxPageWindow + 1),
  );
  const pageNumbers = Array.from({ length: maxPageWindow }, (_, idx) => windowStart + idx);
  const startItem = data.totalDocs === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const endItem =
    data.totalDocs === 0 ? 0 : Math.min(data.totalDocs, startItem + data.items.length - 1);

  return (
    <section className="za-view">
      <div className="za-page-head">
        <div>
          <h1 className="za-page-head__title">User Management</h1>
          <p className="za-panel__subtitle">
            Manage team accounts, assign RBAC roles, and govern workspace access.
          </p>
        </div>

        <div className="za-page-head__actions">
          <div className="za-search-box">
            <Search aria-hidden="true" />
            <input
              type="search"
              className="za-input"
              placeholder="Search users..."
              aria-label="Search users"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          {canCreate && (
            <button type="button" className="za-btn za-btn--primary" onClick={openCreateModal}>
              <Plus aria-hidden="true" />
              Invite User
            </button>
          )}
        </div>
      </div>

      <div className="za-users-stats">
        <div className="za-users-hero">
          <span className="za-kpi-label">
            <Users aria-hidden="true" />
            Total Users
          </span>
          <div className="za-users-hero__valrow">
            <span className="za-users-hero__val">{stats.total}</span>
            <span className="za-muted">Across {roles.length} roles</span>
          </div>
          <div className="za-seg-bar" aria-hidden="true">
            {roles.slice(0, 5).map((r, idx) => (
              <span
                key={r.id}
                className="za-seg-bar__item"
                data-tone={String(idx)}
                style={{ flexGrow: Math.max(1, r.userCount) }}
              />
            ))}
          </div>
        </div>

        <div className="za-users-strip">
          <div className="za-users-cell">
            <span className="za-kpi-label za-kpi-label--muted">
              <UserCheck aria-hidden="true" />
              Active Accounts
            </span>
            <div className="za-users-cell__valrow">
              <span className="za-users-cell__val">{stats.active}</span>
              <span className="za-inline-status">
                <span className="za-inline-dot" aria-hidden="true" />
                Active
              </span>
            </div>
            <span className="za-muted" style={{ fontSize: '12px' }}>
              Verified D1 accounts
            </span>
          </div>

          <div className="za-users-cell">
            <span className="za-kpi-label za-kpi-label--muted">
              <Mail aria-hidden="true" />
              Pending Invites
            </span>
            <div className="za-users-cell__valrow">
              <span className="za-users-cell__val">{stats.invited}</span>
              <span className="za-inline-status za-inline-status--warn">Invited</span>
            </div>
            <span className="za-muted" style={{ fontSize: '12px' }}>
              Awaiting activation
            </span>
          </div>

          <div className="za-users-cell">
            <span className="za-kpi-label za-kpi-label--muted">
              <ShieldCheck aria-hidden="true" />
              Active Rate
            </span>
            <div className="za-users-cell__valrow">
              <span className="za-users-cell__val">{activeRate}%</span>
              <span className="za-muted" style={{ fontSize: '12px' }}>
                {stats.active} of {stats.total} accounts
              </span>
            </div>
            <div className="za-progress-track">
              <div className="za-progress-fill" style={{ width: `${activeRate}%` }} />
            </div>
          </div>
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

      <div className="za-toolbar-row">
        <div className="za-tabs" role="tablist" aria-label="Filter users by role">
          <button
            type="button"
            role="tab"
            aria-selected={roleFilter === ''}
            className={`za-tab ${roleFilter === '' ? 'is-active' : ''}`}
            onClick={() => {
              setRoleFilter('');
              void fetchUsers(1, search.trim(), '', statusFilter);
            }}
          >
            All ({stats.total})
          </button>
          {roles.map((r) => {
            const val = String(r.id);
            const active = roleFilter === val;
            return (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`za-tab ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setRoleFilter(val);
                  void fetchUsers(1, search.trim(), val, statusFilter);
                }}
              >
                {r.name} ({r.userCount})
              </button>
            );
          })}
        </div>

        <div className="za-toolbar-actions">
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
            <option value="">Status: All</option>
            <option value="active">Status: Active</option>
            <option value="invited">Status: Invited</option>
            <option value="suspended">Status: Suspended</option>
          </select>

          <button type="button" className="za-btn za-btn--secondary" onClick={exportCsv}>
            <Download aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="za-card">
        <div className="za-table-wrap">
          <table className="za-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Active</th>
                <th className="is-right">Actions</th>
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
                          <span
                            className="za-avatar-circle"
                            data-tone={avatarToneFor(u)}
                            aria-hidden="true"
                          >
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
                          <span
                            className={`za-badge-pill ${u.isSuperAdmin ? '' : 'za-badge-pill--muted'}`}
                          >
                            {u.roleName}
                          </span>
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

                      <td className="is-right">
                        <div className="za-row-actions">
                          {canEdit && (isSelf || mutable) && (
                            <button
                              type="button"
                              className="za-icon-btn"
                              disabled={rowBusy}
                              title={`Edit ${u.name}`}
                              aria-label={`Edit ${u.name}`}
                              onClick={() => openEditModal(u)}
                            >
                              <Pencil aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="za-icon-btn za-icon-btn--danger"
                              disabled={rowBusy || !mutable}
                              aria-label={`Delete ${u.name}`}
                              title={
                                isSelf
                                  ? 'You cannot delete your own account'
                                  : !mutable
                                    ? 'Only a Super Admin can delete a Super Admin'
                                    : `Delete ${u.name}`
                              }
                              onClick={() => {
                                setDeletingUser(u);
                                setDeleteConfirmText('');
                              }}
                            >
                              <Trash2 aria-hidden="true" />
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
            {data.totalDocs === 0
              ? 'Showing 0 users'
              : `Showing ${startItem}–${endItem} of ${data.totalDocs} users`}
          </span>
          <div className="za-page-nums">
            <button
              type="button"
              className="za-page-btn"
              disabled={!data.hasPrevPage || loading}
              onClick={() => void fetchUsers(Math.max(1, page - 1))}
            >
              Previous
            </button>
            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                className={`za-page-btn ${data.page === num ? 'is-active' : ''}`}
                disabled={loading}
                onClick={() => void fetchUsers(num)}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className="za-page-btn"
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
            <div className="za-modal__header">
              <div className="za-modal__header-left">
                <span className="za-modal__icon-badge" aria-hidden="true">
                  <Users />
                </span>
                <div>
                  <h2 className="za-modal__title">
                    {formMode === 'create' ? 'Invite Team Member' : `Edit ${editingUser?.name}`}
                  </h2>
                  <p className="za-modal__subtitle">
                    Grant workspace access and configure RBAC role permissions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="za-modal__close"
                aria-label="Close modal"
                onClick={() => setFormMode(null)}
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="za-modal__body">
              <div className="za-field-row">
                <label className="za-field">
                  <span>Full Name</span>
                  <input
                    type="text"
                    required
                    placeholder="Nadia Kusuma"
                    className="za-input"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </label>

                <label className="za-field">
                  <span>Work Email</span>
                  <input
                    type="email"
                    required
                    placeholder="nadia@workspace.dev"
                    className="za-input"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                  />
                </label>
              </div>

              <label className="za-field">
                <span>
                  {formMode === 'create' ? 'Password' : 'New Password (leave blank to keep)'}
                </span>
                <input
                  type="password"
                  required={formMode === 'create'}
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  className="za-input"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                />
              </label>

              <div className="za-field-row">
                <label className="za-field">
                  <span>Workspace Role</span>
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
                  <span>Account Status</span>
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

              {selectedModalRole && (
                <div className="za-modal-preview-box">
                  <span className="za-modal-preview-box__label">
                    Role Permissions ({selectedModalRole.name})
                  </span>
                  {selectedModalPerms.map((line) => (
                    <div key={line} className="za-modal-preview-row">
                      <span className="za-checkbox-btn is-checked" aria-hidden="true">
                        <Check />
                      </span>
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="za-alert za-alert--info">
                <div className="za-alert__body">
                  <Info className="za-alert__icon" aria-hidden="true" />
                  <div>
                    <p className="za-alert__title">RBAC &amp; Session Security</p>
                    <p className="za-alert__desc">
                      Role and status updates take effect immediately across pages, APIs, and
                      services.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--secondary"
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
                  onClick={() => setDeletingUser(null)}
                >
                  <X aria-hidden="true" />
                </button>
              </div>

              <div>
                <h2 className="za-modal__title" style={{ fontSize: '18px' }}>
                  Revoke &amp; Delete User?
                </h2>
                <p className="za-muted" style={{ margin: '6px 0 0', lineHeight: 1.5 }}>
                  This will permanently remove access to all CMS collections and revoke active
                  sessions. This action cannot be undone.
                </p>
              </div>

              <div className="za-target-card">
                <div className="za-user-cell">
                  <span className="za-avatar-circle" data-tone="solid" aria-hidden="true">
                    {deletingUser.initials}
                  </span>
                  <div>
                    <div className="za-user-cell__name" style={{ fontSize: '13px' }}>
                      {deletingUser.name}
                    </div>
                    <div className="za-user-cell__email" style={{ fontSize: '12px' }}>
                      {deletingUser.email}
                    </div>
                  </div>
                </div>
                <span className="za-badge-pill">{deletingUser.roleName}</span>
              </div>

              <label className="za-field">
                <span>
                  Type <code className="za-code">{expectedDeletePhrase}</code> to confirm
                </span>
                <input
                  type="text"
                  className="za-input"
                  placeholder={expectedDeletePhrase}
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                />
              </label>
            </div>

            <div className="za-modal__footer">
              <button
                type="button"
                className="za-btn za-btn--secondary"
                onClick={() => setDeletingUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="za-btn za-btn--danger"
                disabled={deleteConfirmText !== expectedDeletePhrase || busyId === deletingUser.id}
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
