'use client';

import { useMemo, useState } from 'react';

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
}

const SCOPE_RANK: Record<ScopeMode, number> = { none: 0, own: 1, all: 2 };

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

function ScopeSelect({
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
  const options: { value: ScopeMode; label: string }[] = supportsOwnScope
    ? [
        { value: 'none', label: 'None' },
        { value: 'own', label: 'Own' },
        { value: 'all', label: 'All' },
      ]
    : [
        { value: 'none', label: 'None' },
        { value: 'all', label: 'All' },
      ];

  return (
    <select
      aria-label={ariaLabel}
      className="za-select za-select--compact"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as ScopeMode)}
    >
      {options.map((opt) => (
        <option
          key={opt.value}
          value={opt.value}
          disabled={SCOPE_RANK[opt.value] > SCOPE_RANK[maxActorScope]}
        >
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export function PermissionMatrixEditor({
  value,
  onChange,
  actor,
  locked = false,
  lockReason,
}: PermissionMatrixEditorProps) {
  const [search, setSearch] = useState('');
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const grouped = useMemo(() => resourcesByGroup(), []);
  const isSuperAdminActor = Boolean(actor?.role?.isSuperAdmin);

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

  const applyPreset = (def: ResourceDef, preset: 'all' | 'own' | 'none') => {
    if (locked || def.locked) return;
    let candidate: ResourcePermissionCell;
    if (preset === 'none') {
      candidate = { ...EMPTY_CELL };
    } else if (preset === 'own') {
      candidate = def.readOnly
        ? { view: 'own', create: false, edit: 'none', delete: 'none' }
        : { view: 'own', create: true, edit: 'own', delete: 'own' };
    } else {
      candidate = fullCellForResource(def);
    }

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
      <div className="za-matrix__toolbar">
        <input
          type="search"
          className="za-input za-matrix__search"
          placeholder="Search resources, routes (/admin/...), APIs (/api/...), or services..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {lockReason && <span className="za-badge-pill za-badge-pill--warn">{lockReason}</span>}
      </div>

      {RESOURCE_GROUPS.map((group) => {
        const rows = grouped[group].filter((def) => matchesQuery(def, q));
        if (rows.length === 0) return null;

        return (
          <div key={group} className="za-matrix__group">
            <h3 className="za-matrix__group-title">{group}</h3>
            <div className="za-matrix__table-wrap">
              <table className="za-matrix__table">
                <thead>
                  <tr>
                    <th>Resource &amp; Enforced Scope</th>
                    <th>View</th>
                    <th>Create</th>
                    <th>Edit</th>
                    <th>Delete</th>
                    <th>Presets</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((def) => {
                    const cell = normalizeMatrixCell(value[def.key], def);
                    const rowLocked = locked || def.locked;
                    const maxView = actorMaxScope(def.key, 'view');
                    const maxCreate = actorMaxScope(def.key, 'create');
                    const maxEdit = actorMaxScope(def.key, 'edit');
                    const maxDelete = actorMaxScope(def.key, 'delete');
                    const showDetails = Boolean(expandedDetails[def.key]);

                    return (
                      <tr key={def.key} className={rowLocked ? 'is-locked' : undefined}>
                        <td>
                          <div className="za-matrix__res">
                            <div className="za-matrix__res-head">
                              <span className="za-matrix__res-name">{def.label}</span>
                              <code className="za-code">{def.key}</code>
                              {def.locked && (
                                <span className="za-badge-pill za-badge-pill--muted">Locked</span>
                              )}
                              {def.readOnly && (
                                <span className="za-badge-pill za-badge-pill--muted">
                                  Read-only
                                </span>
                              )}
                            </div>
                            <p className="za-matrix__res-desc">{def.description}</p>
                            <button
                              type="button"
                              className="za-link-btn"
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
                        </td>

                        <td>
                          <ScopeSelect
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
                            <span className="za-na">N/A</span>
                          ) : (
                            <button
                              type="button"
                              aria-label={`${def.label} create permission`}
                              aria-pressed={cell.create}
                              className={`za-toggle ${cell.create ? 'is-on' : ''}`}
                              disabled={rowLocked || maxCreate === 'none'}
                              onClick={() => updateCell(def, { create: !cell.create })}
                            >
                              {cell.create ? 'On' : 'Off'}
                            </button>
                          )}
                        </td>

                        <td>
                          {def.readOnly ? (
                            <span className="za-na">N/A</span>
                          ) : (
                            <ScopeSelect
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
                            <span className="za-na">N/A</span>
                          ) : (
                            <ScopeSelect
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
                          <div className="za-presets">
                            <button
                              type="button"
                              className="za-chip-btn"
                              disabled={rowLocked}
                              onClick={() => applyPreset(def, 'all')}
                            >
                              All
                            </button>
                            {def.supportsOwnScope && !def.readOnly && (
                              <button
                                type="button"
                                className="za-chip-btn"
                                disabled={rowLocked}
                                onClick={() => applyPreset(def, 'own')}
                              >
                                Own
                              </button>
                            )}
                            <button
                              type="button"
                              className="za-chip-btn"
                              disabled={rowLocked}
                              onClick={() => applyPreset(def, 'none')}
                            >
                              None
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
