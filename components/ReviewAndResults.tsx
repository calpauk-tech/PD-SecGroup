import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  AccessLevelReviewRow,
  DefinitionCollection,
  EmployeeExecutionResult,
  OperationMode,
  SkippedUnmappedEmployee,
} from '../types';
import { AlertIcon, DownloadIcon, InfoIcon, SearchableSelect } from './CommonUI';
import { normalizeText } from '../utils/excelUtils';

// Inline Department Scope Picker for Assign mode rows
const DepartmentScopeEditor: React.FC<{
  value: string;
  manageAll: boolean;
  hasError: boolean;
  departments: { id: number; name: string }[];
  onChange: (newVal: string) => void;
}> = ({ value, manageAll, hasError, departments, onChange }) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) {
      setSearch('');
      return;
    }
    const updatePos = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 240 && rect.top > 240) {
        setMenuStyle({
          position: 'fixed',
          bottom: window.innerHeight - rect.top + 4 + 'px',
          left: Math.max(12, rect.right - 280) + 'px',
          width: '280px',
          zIndex: 99999,
        });
      } else {
        setMenuStyle({
          position: 'fixed',
          top: rect.bottom + 4 + 'px',
          left: Math.max(12, rect.right - 280) + 'px',
          width: '280px',
          zIndex: 99999,
        });
      }
    };
    updatePos();
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
    };
  }, [pickerOpen]);

  const currentTokens = useMemo(() => {
    if (manageAll) return new Set<string>();
    return new Set(
      value
        .split(/[;,]/)
        .map((s) => normalizeText(s))
        .filter(Boolean)
    );
  }, [value, manageAll]);

  const toggleDept = (deptName: string) => {
    const existingList = manageAll
      ? []
      : value
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean);
    const normTarget = normalizeText(deptName);
    const idx = existingList.findIndex((x) => normalizeText(x) === normTarget);
    if (idx >= 0) {
      existingList.splice(idx, 1);
    } else {
      existingList.push(deptName);
    }
    onChange(existingList.join('; '));
  };

  const filteredDepts = useMemo(() => {
    if (!search) return departments;
    const q = normalizeText(search);
    return departments.filter((d) => normalizeText(d.name).includes(q));
  }, [departments, search]);

  return (
    <div className="flex items-center gap-1.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder='Type "All" or Dept A; Dept B'
        className={`w-full px-2.5 py-1.5 text-sm border rounded h-[38px] focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          hasError ? 'border-red-400 bg-red-50/40' : 'border-gray-300 bg-white'
        }`}
      />
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setPickerOpen(!pickerOpen)}
        title="Pick All or specific departments"
        className={`h-[38px] px-2.5 rounded border text-xs font-bold shrink-0 transition-colors ${
          manageAll
            ? 'bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200'
            : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
        }`}
      >
        Pick ▾
      </button>

      {pickerOpen &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className="bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="p-2 border-b border-gray-100 flex items-center justify-between gap-2 bg-gray-50">
              <button
                type="button"
                onClick={() => {
                  onChange('All');
                  setPickerOpen(false);
                }}
                className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors ${
                  manageAll
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-blue-300 text-blue-700 hover:bg-blue-50'
                }`}
              >
                All Departments
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="py-1.5 px-2.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200"
              >
                Clear
              </button>
            </div>
            <div className="p-2 border-b border-gray-100">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search departments..."
                className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="max-h-52 overflow-y-auto p-1">
              {filteredDepts.map((d) => {
                const checked = !manageAll && currentTokens.has(normalizeText(d.name));
                return (
                  <label
                    key={d.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-gray-50 rounded cursor-pointer text-xs text-gray-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDept(d.name)}
                    />
                    <span className="truncate">{d.name}</span>
                  </label>
                );
              })}
              {filteredDepts.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-400 italic">No departments found</div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

// --- Step 4: Review Table ---

export const ReviewTable: React.FC<{
  mode: OperationMode;
  rows: AccessLevelReviewRow[];
  definitions: DefinitionCollection;
  skippedUnmappedEmployees: SkippedUnmappedEmployee[];
  skippedHiddenRowsCount: number;
  onUpdateRow: (rowId: string, patch: Partial<AccessLevelReviewRow>) => void;
  onToggleIncludeAll: (included: boolean, visibleRowIds: string[]) => void;
  onBack: () => void;
  onStartUpdate: () => void;
  onOpenValueMapper?: () => void;
}> = ({
  mode,
  rows,
  definitions,
  skippedUnmappedEmployees,
  skippedHiddenRowsCount,
  onUpdateRow,
  onToggleIncludeAll,
  onBack,
  onStartUpdate,
  onOpenValueMapper,
}) => {
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'actionable' | 'errors'>('all');

  const securityGroupOptions = useMemo(
    () =>
      definitions.securityGroups.map((sg) => ({
        value: sg.name,
        label: sg.name,
      })),
    [definitions.securityGroups]
  );

  const stats = useMemo(() => {
    let actionable = 0;
    let errors = 0;
    let warnings = 0;
    let blank = 0;
    const affectedEmployees = new Set<number>();

    for (const r of rows) {
      if (!r.included) continue;
      if (r.isBlankAction) {
        blank++;
        continue;
      }
      if (r.validationErrors.length > 0) {
        errors++;
      } else {
        actionable++;
        affectedEmployees.add(r.employeeId);
      }
      if (r.warnings.length > 0) warnings++;
    }

    return {
      total: rows.length,
      actionable,
      affectedEmployeeCount: affectedEmployees.size,
      errors,
      warnings,
      blank,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (filterTab === 'actionable' && (!r.included || r.isBlankAction)) return false;
      if (filterTab === 'errors' && (!r.included || r.validationErrors.length === 0)) return false;
      if (search) {
        const q = normalizeText(search);
        const hay = normalizeText(
          `${r.employeeName} ${r.employeeId} ${r.email} ${r.salaryIdentifier} ${r.accessLevelName} ${r.departmentsInput}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, filterTab, search]);

  const allVisibleIncluded =
    filteredRows.length > 0 && filteredRows.every((r) => r.included);

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100">
      <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-gray-900">
              Review Changes — {mode === 'assign' ? 'Assign Access Levels' : 'Remove Access Levels'}
            </h2>
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                mode === 'assign'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-red-100 text-red-800'
              }`}
            >
              {mode === 'assign' ? 'Add / Update Only' : 'Remove Marked Roles'}
            </span>
          </div>
          <p className="text-gray-500 mt-1 text-sm">
            {mode === 'assign'
              ? 'Review or edit the access level assignments below before applying. Existing other access levels on each employee will never be removed.'
              : 'Review the access levels marked with "x" for removal. Uncheck any row you wish to keep.'}
          </p>
        </div>
        {onOpenValueMapper && (
          <button
            type="button"
            onClick={onOpenValueMapper}
            className="text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3.5 py-2 rounded-lg transition-colors shrink-0"
          >
            Map Access Level / Dept Names
          </button>
        )}
      </div>

      {/* Summary Banners */}
      {mode === 'assign' && (
        <div className="mb-5 p-3.5 bg-blue-50 border border-blue-200 rounded-lg flex items-start gap-3 text-sm text-blue-900">
          <InfoIcon className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
          <div>
            <strong>Non-destructive assignment:</strong> Assigning an access level always adds it alongside existing access levels. If an employee already has the same access level, its department scope will be updated to match the row below.
          </div>
        </div>
      )}

      {skippedUnmappedEmployees.length > 0 && (
        <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3 text-sm text-amber-900">
          <InfoIcon className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div>
            <strong>Unmapped rows excluded ({skippedUnmappedEmployees.length}):</strong> These rows were not mapped to a Planday employee and will be included in the downloadable results report.
          </div>
        </div>
      )}

      {skippedHiddenRowsCount > 0 && (
        <div className="mb-5 p-3.5 bg-sky-50 border border-sky-200 rounded-lg flex items-start gap-3 text-sm text-sky-900">
          <span className="text-sky-600 font-bold text-base leading-none mt-0.5">✓</span>
          <div>
            <strong>Hidden Excel rows skipped ({skippedHiddenRowsCount}):</strong> Rows hidden via Excel filters were excluded during import.
          </div>
        </div>
      )}

      {stats.errors > 0 && (
        <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertIcon className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
            <div className="text-sm text-red-800">
              <strong className="font-bold">
                {stats.errors} row{stats.errors === 1 ? '' : 's'} have validation errors.
              </strong>{' '}
              Fix them directly in the table below (or uncheck those rows to exclude them) before running the update.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFilterTab('errors')}
            className="text-xs font-bold bg-red-600 text-white px-3 py-1.5 rounded-lg hover:bg-red-700 shrink-0"
          >
            Show Errors ({stats.errors})
          </button>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
              filterTab === 'all'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            All Rows ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('actionable')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
              filterTab === 'actionable'
                ? mode === 'assign'
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-red-600 text-white border-red-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {mode === 'assign' ? 'Ready to Assign' : 'Marked for Removal'} ({stats.actionable})
          </button>
          {stats.errors > 0 && (
            <button
              type="button"
              onClick={() => setFilterTab('errors')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                filterTab === 'errors'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100'
              }`}
            >
              Errors ({stats.errors})
            </button>
          )}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee, ID, access level, department..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-72 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Main Editable Table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden mb-6">
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 sticky top-0 z-20 border-b border-gray-200 shadow-2xs">
              <tr>
                <th className="p-3 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={allVisibleIncluded}
                    onChange={(e) =>
                      onToggleIncludeAll(
                        e.target.checked,
                        filteredRows.map((r) => r.rowId)
                      )
                    }
                    title="Include / exclude all visible rows"
                  />
                </th>
                <th className="p-3 font-semibold text-gray-700 min-w-[200px]">Employee</th>
                {mode === 'remove' && (
                  <th className="p-3 font-semibold text-red-800 bg-red-50/70 w-[120px] text-center">
                    Remove (x)
                  </th>
                )}
                <th className="p-3 font-semibold text-gray-700 min-w-[210px]">Access Level</th>
                <th className="p-3 font-semibold text-gray-700 min-w-[260px]">
                  All or Specific Departments
                </th>
                <th className="p-3 font-semibold text-gray-700 w-[105px] text-center">
                  All Members
                </th>
                <th className="p-3 font-semibold text-gray-700 w-[125px] text-center">
                  Only Primary Members
                </th>
                <th className="p-3 font-semibold text-gray-700 min-w-[260px]">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredRows.map((row) => {
                const hasErrors = row.included && !row.isBlankAction && row.validationErrors.length > 0;
                const hasWarnings = row.included && !row.isBlankAction && row.warnings.length > 0;

                return (
                  <tr
                    key={row.rowId}
                    className={`transition-colors ${
                      !row.included
                        ? 'bg-gray-100/70 opacity-60'
                        : hasErrors
                        ? 'bg-red-50/40'
                        : row.isBlankAction
                        ? 'bg-slate-50/40'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="p-3 text-center align-top pt-4">
                      <input
                        type="checkbox"
                        checked={row.included}
                        onChange={(e) =>
                          onUpdateRow(row.rowId, { included: e.target.checked })
                        }
                      />
                    </td>

                    <td className="p-3 align-top">
                      <div className="font-semibold text-gray-900">{row.employeeName}</div>
                      <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded">
                          ID: {row.employeeId}
                        </span>
                        <span className="text-gray-400">Row #{row.rowNumber}</span>
                      </div>
                      {row.email && (
                        <div className="text-xs text-gray-400 truncate max-w-[190px]" title={row.email}>
                          {row.email}
                        </div>
                      )}
                    </td>

                    {mode === 'remove' && (
                      <td className="p-3 text-center align-top pt-4 bg-red-50/30">
                        <label className="inline-flex flex-col items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.removeMarked}
                            disabled={!row.included}
                            onChange={(e) =>
                              onUpdateRow(row.rowId, { removeMarked: e.target.checked })
                            }
                          />
                          <span className={`text-[10px] font-bold ${row.removeMarked ? 'text-red-700' : 'text-gray-400'}`}>
                            {row.removeMarked ? 'REMOVE' : 'Keep'}
                          </span>
                        </label>
                      </td>
                    )}

                    <td className="p-3 align-top">
                      {mode === 'assign' || hasErrors ? (
                        <SearchableSelect
                          options={securityGroupOptions}
                          value={row.accessLevelName}
                          disabled={!row.included}
                          placeholder="-- Select Access Level --"
                          onChange={(val) =>
                            onUpdateRow(row.rowId, { accessLevelName: val })
                          }
                        />
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-800 font-semibold text-xs border border-gray-200">
                          {row.accessLevelName || '-'}
                        </span>
                      )}
                    </td>

                    <td className="p-3 align-top">
                      {mode === 'assign' ? (
                        <DepartmentScopeEditor
                          value={row.departmentsInput}
                          manageAll={row.manageAllDepartments}
                          hasError={
                            hasErrors &&
                            (row.unknownDepartments.length > 0 || !row.departmentsInput)
                          }
                          departments={definitions.departments}
                          onChange={(val) =>
                            onUpdateRow(row.rowId, {
                              departmentsInput: val,
                              ...(normalizeText(val) === 'all'
                                ? { allMembers: false, onlyPrimaryMembers: false }
                                : {}),
                            })
                          }
                        />
                      ) : (
                        <span className="text-xs text-gray-700">
                          {row.departmentsInput || '-'}
                        </span>
                      )}
                    </td>

                    <td className="p-3 text-center align-top pt-4">
                      {mode === 'assign' ? (
                        row.manageAllDepartments ? (
                          <span
                            className="text-xs text-gray-400 italic"
                            title='Not used when "All" departments is selected'
                          >
                            N/A
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={row.allMembers}
                            disabled={!row.included}
                            onChange={(e) =>
                              onUpdateRow(row.rowId, {
                                allMembers: e.target.checked,
                                onlyPrimaryMembers: e.target.checked ? false : row.onlyPrimaryMembers,
                              })
                            }
                            title="Manage all members of the selected departments"
                          />
                        )
                      ) : (
                        <span className="text-xs font-bold text-gray-600">
                          {row.allMembers ? 'x' : '-'}
                        </span>
                      )}
                    </td>

                    <td className="p-3 text-center align-top pt-4">
                      {mode === 'assign' ? (
                        row.manageAllDepartments ? (
                          <span
                            className="text-xs text-gray-400 italic"
                            title='Not used when "All" departments is selected'
                          >
                            N/A
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={row.onlyPrimaryMembers}
                            disabled={!row.included}
                            onChange={(e) =>
                              onUpdateRow(row.rowId, {
                                onlyPrimaryMembers: e.target.checked,
                                allMembers: e.target.checked ? false : row.allMembers,
                              })
                            }
                            title="Manage only primary members of the selected departments"
                          />
                        )
                      ) : (
                        <span className="text-xs font-bold text-gray-600">
                          {row.onlyPrimaryMembers ? 'x' : '-'}
                        </span>
                      )}
                    </td>

                    <td className="p-3 align-top">
                      {!row.included ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-600">
                          Excluded
                        </span>
                      ) : row.isBlankAction ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          {mode === 'assign' ? 'No update (blank)' : 'Keep (not marked)'}
                        </span>
                      ) : (
                        <div className="space-y-1.5">
                          <div>
                            {hasErrors ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
                                Needs Fix
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                  mode === 'assign'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {mode === 'assign' ? 'Ready to Assign' : 'Ready to Remove'}
                              </span>
                            )}
                          </div>

                          {hasErrors &&
                            row.validationErrors.map((err, i) => (
                              <p key={i} className="text-xs text-red-700 leading-snug">
                                • {err}
                              </p>
                            ))}

                          {/* Dynamic Department Scope Preview */}
                          {row.manageAllDepartments ? (
                            <p className="text-[11px] text-gray-600">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-medium">
                                All departments
                              </span>
                              {mode === 'assign' && (
                                <span className="text-gray-400 ml-1">(no basedOnPrimary)</span>
                              )}
                            </p>
                          ) : (row.resolvedDepartmentNames.length > 0 ||
                              row.unknownDepartments.length > 0) && (
                            <div className="space-y-1">
                              {mode === 'assign' && (
                                <p className="text-[11px] text-gray-500">
                                  {row.resolvedDepartmentNames.length} dept
                                  {row.resolvedDepartmentNames.length === 1 ? '' : 's'}
                                  {row.onlyPrimaryMembers && !row.allMembers
                                    ? ' • Only Primary'
                                    : row.allMembers && !row.onlyPrimaryMembers
                                    ? ' • All Members'
                                    : ''}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-1">
                                {row.resolvedDepartmentNames.map((deptName) => (
                                  <span
                                    key={deptName}
                                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                                  >
                                    {deptName}
                                  </span>
                                ))}
                                {mode === 'assign' &&
                                  row.unknownDepartments.map((unk, idx) => (
                                    <span
                                      key={`${unk}-${idx}`}
                                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200"
                                      title="Department name not found in Planday"
                                    >
                                      ? {unk}
                                    </span>
                                  ))}
                              </div>
                            </div>
                          )}

                          {hasWarnings &&
                            row.warnings.map((w, i) => (
                              <p key={i} className="text-[11px] text-amber-700 leading-snug">
                                ⚠️ {w}
                              </p>
                            ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={mode === 'remove' ? 8 : 7} className="p-8 text-center text-gray-400 italic">
                    No rows match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap justify-between items-center gap-4 pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={onBack}
          className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
        >
          &larr; Back
        </button>

        <div className="flex items-center gap-4">
          <div className="text-sm text-gray-600 text-right">
            <strong className="text-gray-900">{stats.actionable}</strong>{' '}
            {mode === 'assign' ? 'assignment' : 'removal'}
            {stats.actionable === 1 ? '' : 's'} across{' '}
            <strong className="text-gray-900">{stats.affectedEmployeeCount}</strong> employee
            {stats.affectedEmployeeCount === 1 ? '' : 's'}
          </div>
          <button
            type="button"
            onClick={onStartUpdate}
            disabled={stats.errors > 0 || stats.actionable === 0}
            className={`px-6 py-3 rounded-lg font-bold text-white transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
              mode === 'assign'
                ? 'bg-green-600 hover:bg-green-700'
                : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {mode === 'assign'
              ? `Apply ${stats.actionable} Assignment${stats.actionable === 1 ? '' : 's'}`
              : `Remove ${stats.actionable} Access Level${stats.actionable === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Step 6: Results Summary ---

export const ResultsSummary: React.FC<{
  mode: OperationMode;
  results: EmployeeExecutionResult[];
  skippedUnmappedEmployees: SkippedUnmappedEmployee[];
  onBackToReview: () => void;
  onExportResults: () => void;
  onStartNew: () => void;
}> = ({
  mode,
  results,
  skippedUnmappedEmployees,
  onBackToReview,
  onExportResults,
  onStartNew,
}) => {
  const successCount = results.filter((r) => r.status === 'success').length;
  const partialCount = results.filter((r) => r.status === 'partial').length;
  const failedCount = results.filter((r) => r.status === 'error').length;
  const abortedCount = results.filter((r) => r.status === 'aborted').length;
  const noUpdatesCount = results.filter((r) => r.status === 'no_updates').length;

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100">
      <h2 className="text-3xl font-bold mb-6 text-gray-800 text-center">
        {mode === 'assign' ? 'Access Level Assignment Complete' : 'Access Level Removal Complete'}
      </h2>

      {abortedCount > 0 && (
        <div className="mb-6 bg-red-50 border border-red-200 p-4 rounded-lg flex items-start gap-3">
          <AlertIcon className="w-6 h-6 text-red-600 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-red-800 font-bold">Update Aborted</h3>
            <p className="text-red-700 text-sm mt-1">
              You cancelled the process. <strong>{abortedCount}</strong> employee(s) were skipped before completion. Download the detailed results below to see what was applied before aborting.
            </p>
          </div>
        </div>
      )}

      {(skippedUnmappedEmployees.length > 0 || noUpdatesCount > 0) && (
        <div className="mb-6 bg-amber-50 border border-amber-200 p-4 rounded-lg flex items-start gap-3">
          <InfoIcon className="w-6 h-6 text-amber-600 mt-0.5 shrink-0" />
          <div className="text-amber-800 text-sm space-y-1">
            <h3 className="font-bold">Excluded &amp; Skipped Rows</h3>
            {skippedUnmappedEmployees.length > 0 && (
              <p>
                <strong>{skippedUnmappedEmployees.length}</strong> row(s) were excluded because they were not mapped to a Planday employee.
              </p>
            )}
            {noUpdatesCount > 0 && (
              <p>
                <strong>{noUpdatesCount}</strong> employee(s) had no access level changes selected.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Counters matching original style */}
      <div className="flex flex-wrap justify-center gap-8 md:gap-12 mb-8">
        <div className="text-center">
          <p className="text-5xl font-bold text-green-500">{successCount}</p>
          <p className="text-gray-500 font-medium mt-2">Successful</p>
        </div>
        <div className="text-center">
          <p className="text-5xl font-bold text-yellow-500">{partialCount}</p>
          <p className="text-gray-500 font-medium mt-2">Partial</p>
        </div>
        <div className="text-center">
          <p className="text-5xl font-bold text-red-500">{failedCount}</p>
          <p className="text-gray-500 font-medium mt-2">Failed</p>
        </div>
        {abortedCount > 0 && (
          <div className="text-center">
            <p className="text-5xl font-bold text-red-400">{abortedCount}</p>
            <p className="text-gray-500 font-medium mt-2">Aborted</p>
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="mb-8 overflow-y-auto max-h-[420px] border rounded-lg">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 sticky top-0 shadow-2xs z-10">
            <tr>
              <th className="p-3 font-semibold text-gray-700 w-1/4">Employee</th>
              <th className="p-3 font-semibold text-gray-700 w-[146px]">Status</th>
              <th className="p-3 font-semibold text-gray-700">Access Level Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {results
              .filter((r) => r.status !== 'no_updates')
              .map((r) => (
                <tr key={r.employeeId} className="hover:bg-gray-50">
                  <td className="p-3 font-medium text-gray-900 align-top">
                    <div>{r.employeeName}</div>
                    <div className="text-xs text-gray-400 font-mono">ID: {r.employeeId}</div>
                  </td>
                  <td className="p-3 align-top">
                    {r.status === 'success' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Success
                      </span>
                    )}
                    {r.status === 'partial' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        Partial
                      </span>
                    )}
                    {r.status === 'error' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        Failed
                      </span>
                    )}
                    {r.status === 'aborted' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-100">
                        Aborted
                      </span>
                    )}
                  </td>
                  <td className="p-3 align-top space-y-1.5">
                    {r.outcomes.map((o, idx) => (
                      <div key={idx} className="text-xs flex items-start gap-2">
                        <span
                          className={`font-bold shrink-0 ${
                            o.success ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {o.success ? '✓' : '✕'}
                        </span>
                        <div>
                          <span className="font-semibold text-gray-800">{o.roleName}</span>
                          {o.scopeSummary && (
                            <span className="text-gray-500"> ({o.scopeSummary})</span>
                          )}
                          {!o.success && (
                            <span className="text-red-700 block mt-0.5">{o.message}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </td>
                </tr>
              ))}

            {results
              .filter((r) => r.status === 'no_updates')
              .map((r) => (
                <tr key={`no-upd-${r.employeeId}`} className="bg-slate-50/40">
                  <td className="p-3 font-medium text-gray-800 align-top">{r.employeeName}</td>
                  <td className="p-3 align-top">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                      No updates
                    </span>
                  </td>
                  <td className="p-3 align-top text-gray-500 italic text-xs">
                    No access level changes selected for this employee
                  </td>
                </tr>
              ))}

            {skippedUnmappedEmployees.map((s, idx) => (
              <tr key={`unmapped-${idx}`} className="bg-gray-50/60">
                <td className="p-3 font-medium text-gray-800 align-top">
                  <div className="flex items-center gap-2">
                    <span>{s.employeeName}</span>
                    <span className="text-xs bg-gray-200 text-gray-700 px-2 py-0.5 rounded font-mono">
                      Row #{s.rowNumber}
                    </span>
                  </div>
                </td>
                <td className="p-3 align-top">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-700 border border-gray-300">
                    Excluded (Unmapped)
                  </span>
                </td>
                <td className="p-3 align-top text-gray-500 italic text-xs">{s.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap justify-center gap-4">
        <button
          type="button"
          onClick={onBackToReview}
          className="bg-white text-black border-2 border-black px-6 py-3 rounded-lg font-bold hover:bg-gray-50 flex items-center gap-2"
        >
          Back to Review
        </button>
        <button
          type="button"
          onClick={onExportResults}
          className="bg-green-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-green-700 flex items-center gap-2 shadow-sm"
        >
          <DownloadIcon className="w-5 h-5" /> Export Detailed Results
        </button>
        <button
          type="button"
          onClick={onStartNew}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700"
        >
          Start New Update
        </button>
      </div>
    </div>
  );
};
