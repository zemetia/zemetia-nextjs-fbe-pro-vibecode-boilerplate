'use client';

import {
  BarChart3,
  Check,
  FileText,
  Globe,
  Image as ImageIcon,
  Lock,
  PanelBottom,
  PanelTop,
  Search,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { Fragment, useMemo, useState, type ComponentType } from 'react';

import {
  applyCellTransition,
  EMPTY_CELL,
  fullCellForResource,
  normalizeMatrixCell,
  resolvePermission,
} from '@/lib/authz/resolve';
import { RESOURCE_GROUPS, resourcesByGroup } from '@/lib/authz/resources';
import type {
  AuthzAction,
  AuthzActor,
  PermissionMatrix,
  ResourceDef,
  ResourcePermissionCell,
  ScopeMode,
} from '@/lib/authz/types';

export interface PermissionMatrixEditorProps {
  value: PermissionMatrix;
  onChange: (next: PermissionMatrix) => void;
  actor: AuthzActor | null;
  locked?: boolean;
  lockReason?: string;
  externalSearch?: string;
}

const SCOPE_RANK: Record<ScopeMode, number> = { none: 0, own: 1, all: 2 };

const RESOURCE_ICONS: Record<string, ComponentType<{ 'aria-hidden'?: boolean }>> = {
  dashboard: BarChart3,
  pages: FileText,
  media: ImageIcon,
  users: Users,
  roles: ShieldCheck,
  'audit-logs': FileText,
  'site-settings': Globe,
  header: PanelTop,
  footer: PanelBottom,
  profile: User,
};

function matchesQuery(def: ResourceDef, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    def.label.toLowerCase().includes(q) ||
    def.key.toLowerCase().includes(q) ||
    def.description.toLowerCase().includes(q) ||
    def.pages.some((p) => p.toLowerCase().includes(q)) ||
    def.apis.some((a) => a.toLowerCase().includes(q)) ||
    def.services.some((s) => s.toLowerCase().includes(q))
  );
}

function ScopeControl({
  ariaLabel,
  value,
  supportsOwnScope,
  maxActorScope,
  disabled,
  onChange,
}: {
  ariaLabel: string;
  value: ScopeMode;
  supportsOwnScope: boolean;
  maxActorScope: ScopeMode;
  disabled: boolean;
  onChange: (next: ScopeMode) => void;
}) {
  if (!supportsOwnScope) {
    const checked = value === 'all';
    const cantEnable = !checked && SCOPE_RANK['all'] > SCOPE_RANK[maxActorScope];
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        aria-pressed={checked}
        className={`za-checkbox-btn ${checked ? 'is-checked' : ''}`}
        disabled={disabled || cantEnable}
        onClick={() => onChange(checked ? 'none' : 'all')}
      >
        {checked && <Check aria-hidden="true" />}
      </button>
    );
  }

  return (
    <select
      aria-label={ariaLabel}
      data-scope={value}
      className="za-scope-select"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as ScopeMode)}
    >
      <option value="none">None</option>
      <option value="own" disabled={SCOPE_RANK['own'] > SCOPE_RANK[maxActorScope]}>
        Own
      </option>
      <option value="all" disabled={SCOPE_RANK['all'] > SCOPE_RANK[maxActorScope]}>
        All
      </option>
    </select>
  );
}

export function PermissionMatrixEditor({
  value,
  onChange,
  actor,
  locked = false,
  lockReason,
  externalSearch,
}: PermissionMatrixEditorProps) {
  const [internalSearch, setInternalSearch] = useState('');
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const grouped = useMemo(() => resourcesByGroup(), []);
  const isSuperAdminActor = Boolean(actor?.role?.isSuperAdmin);

  const search = externalSearch !== undefined ? externalSearch : internalSearch;

  const actorMaxScope = (resource: string, action: AuthzAction): ScopeMode => {
    if (isSuperAdminActor) return 'all';
    return resolvePermission(actor, resource, action);
  };

  const updateCell = (def: ResourceDef, patch: Partial<ResourcePermissionCell>) => {
    if (locked || def.locked) return;
    const prev = normalizeMatrixCell(value[def.key], def);
    const nextCell = applyCellTransition(prev, patch, def);
    onChange({ ...value, [def.key]: nextCell });
  };

  const isRowAllEnabled = (def: ResourceDef, cell: ResourcePermissionCell): boolean => {
    if (def.readOnly) return cell.view === 'all';
    return cell.view === 'all' && cell.create && cell.edit === 'all' && cell.delete === 'all';
  };

  const toggleRowAll = (def: ResourceDef, currentlyAll: boolean) => {
    if (locked || def.locked) return;
    const candidate = currentlyAll ? { ...EMPTY_CELL } : fullCellForResource(def);
    const normalized = normalizeMatrixCell(candidate, def);
    if (!isSuperAdminActor) {
      const clamp = (wanted: ScopeMode, max: ScopeMode): ScopeMode =>
        SCOPE_RANK[wanted] > SCOPE_RANK[max] ? max : wanted;
      normalized.view = clamp(normalized.view, actorMaxScope(def.key, 'view'));
      normalized.create = normalized.create && actorMaxScope(def.key, 'create') !== 'none';
      normalized.edit = clamp(normalized.edit, actorMaxScope(def.key, 'edit'));
      normalized.delete = clamp(normalized.delete, actorMaxScope(def.key, 'delete'));
    }
    onChange({ ...value, [def.key]: normalizeMatrixCell(normalized, def) });
  };

  const q = search.trim();

  return (
    <div className="za-matrix">
      {(externalSearch === undefined || lockReason) && (
        <div className="za-matrix__toolbar">
          {externalSearch === undefined && (
            <div className="za-search-box" style={{ flex: '1 1 280px', width: 'auto' }}>
              <Search aria-hidden="true" />
              <input
                type="search"
                className="za-input"
                placeholder="Search resources, routes, APIs, or services..."
                value={internalSearch}
                onChange={(e) => setInternalSearch(e.target.value)}
              />
            </div>
          )}
          {lockReason && (
            <span className="za-badge-pill za-badge-pill--warn">
              <Lock size={12} aria-hidden="true" />
              {lockReason}
            </span>
          )}
        </div>
      )}

      <div className="za-matrix__card">
        <div className="za-matrix__table-wrap">
          <table className="za-matrix__table">
            <thead>
              <tr>
                <th>Resource</th>
                <th>View</th>
                <th>Create</th>
                <th>Edit</th>
                <th>Delete</th>
                <th>All</th>
              </tr>
            </thead>
            <tbody>
              {RESOURCE_GROUPS.map((group) => {
                const rows = grouped[group].filter((def) => matchesQuery(def, q));
                if (rows.length === 0) return null;

                return (
                  <Fragment key={group}>
                    <tr className="za-matrix__group-row">
                      <td colSpan={6}>{group}</td>
                    </tr>
                    {rows.map((def) => {
                      const cell = normalizeMatrixCell(value[def.key], def);
                      const rowLocked = locked || def.locked;
                      const maxView = actorMaxScope(def.key, 'view');
                      const maxCreate = actorMaxScope(def.key, 'create');
                      const maxEdit = actorMaxScope(def.key, 'edit');
                      const maxDelete = actorMaxScope(def.key, 'delete');
                      const showDetails = Boolean(expandedDetails[def.key]);
                      const allOn = isRowAllEnabled(def, cell);
                      const ResourceIcon = RESOURCE_ICONS[def.key] ?? FileText;

                      return (
                        <tr
                          key={def.key}
                          className={`za-matrix__row ${rowLocked ? 'is-locked' : ''}`}
                        >
                          <td>
                            <div className="za-matrix__res">
                              <span className="za-matrix__res-icon" aria-hidden="true">
                                <ResourceIcon />
                              </span>
                              <div className="za-matrix__res-body">
                                <div className="za-matrix__res-head">
                                  <span className="za-matrix__res-name">{def.label}</span>
                                  {def.locked && (
                                    <span className="za-badge-pill za-badge-pill--muted">
                                      Locked
                                    </span>
                                  )}
                                  {def.readOnly && (
                                    <span className="za-badge-pill za-badge-pill--muted">
                                      Read-only
                                    </span>
                                  )}
                                </div>
                                <p className="za-matrix__res-desc">
                                  {def.key} · {def.description}
                                </p>
                                <button
                                  type="button"
                                  className="za-link-btn"
                                  style={{ textAlign: 'left', fontSize: '11.5px' }}
                                  onClick={() =>
                                    setExpandedDetails((prev) => ({
                                      ...prev,
                                      [def.key]: !prev[def.key],
                                    }))
                                  }
                                >
                                  {showDetails
                                    ? 'Hide guarded endpoints'
                                    : `Enforces ${def.pages.length} page(s), ${def.apis.length} API(s), ${def.services.length} service(s)`}
                                </button>
                                {showDetails && (
                                  <div className="za-matrix__chips">
                                    {def.pages.length > 0 && (
                                      <div className="za-matrix__chip-row">
                                        <span className="za-matrix__chip-label">Pages:</span>
                                        {def.pages.map((p) => (
                                          <code key={p} className="za-code">
                                            {p}
                                          </code>
                                        ))}
                                      </div>
                                    )}
                                    {def.apis.length > 0 && (
                                      <div className="za-matrix__chip-row">
                                        <span className="za-matrix__chip-label">APIs:</span>
                                        {def.apis.map((a) => (
                                          <code key={a} className="za-code">
                                            {a}
                                          </code>
                                        ))}
                                      </div>
                                    )}
                                    {def.services.length > 0 && (
                                      <div className="za-matrix__chip-row">
                                        <span className="za-matrix__chip-label">Services:</span>
                                        {def.services.map((s) => (
                                          <code key={s} className="za-code">
                                            {s}
                                          </code>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td>
                            <ScopeControl
                              ariaLabel={`${def.label} view scope`}
                              value={cell.view}
                              supportsOwnScope={def.supportsOwnScope}
                              maxActorScope={maxView}
                              disabled={rowLocked}
                              onChange={(view) => updateCell(def, { view })}
                            />
                          </td>

                          <td>
                            {def.readOnly ? (
                              <span className="za-na">—</span>
                            ) : (
                              <button
                                type="button"
                                aria-label={`${def.label} create permission`}
                                aria-pressed={cell.create}
                                className={`za-checkbox-btn ${cell.create ? 'is-checked' : ''}`}
                                disabled={rowLocked || maxCreate === 'none'}
                                onClick={() => updateCell(def, { create: !cell.create })}
                              >
                                {cell.create && <Check aria-hidden="true" />}
                              </button>
                            )}
                          </td>

                          <td>
                            {def.readOnly ? (
                              <span className="za-na">—</span>
                            ) : (
                              <ScopeControl
                                ariaLabel={`${def.label} edit scope`}
                                value={cell.edit}
                                supportsOwnScope={def.supportsOwnScope}
                                maxActorScope={maxEdit}
                                disabled={rowLocked}
                                onChange={(edit) => updateCell(def, { edit })}
                              />
                            )}
                          </td>

                          <td>
                            {def.readOnly ? (
                              <span className="za-na">—</span>
                            ) : (
                              <ScopeControl
                                ariaLabel={`${def.label} delete scope`}
                                value={cell.delete}
                                supportsOwnScope={def.supportsOwnScope}
                                maxActorScope={maxDelete}
                                disabled={rowLocked}
                                onChange={(del) => updateCell(def, { delete: del })}
                              />
                            )}
                          </td>

                          <td>
                            <button
                              type="button"
                              aria-label={`Toggle all permissions for ${def.label}`}
                              aria-pressed={allOn}
                              className={`za-checkbox-btn ${allOn ? 'is-checked' : ''}`}
                              disabled={rowLocked}
                              onClick={() => toggleRowAll(def, allOn)}
                            >
                              {allOn && <Check aria-hidden="true" />}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
