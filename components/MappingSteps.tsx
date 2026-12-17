import React, { useState, useEffect, useMemo } from 'react';
import type { Employee, OperationMode, SharedSalaryIdState } from '../types';
import {
  BadgeIdIcon,
  MailIcon,
  SearchableSelect,
  UserGroupIcon,
} from './CommonUI';
import {
  calculateSimilarity,
  cleanCellString,
  COL_ACCESS_LEVEL,
  COL_ALL_MEMBERS,
  COL_ALL_OR_SPECIFIC_DEPTS,
  COL_ONLY_PRIMARY_MEMBERS,
  COL_REMOVE_ACCESS_LEVEL,
  normalizeText,
} from '../utils/excelUtils';

export type IdentityMethod = 'API_ID' | 'ID' | 'USERNAME' | 'NAME';

export interface IdentityConfig {
  idColumn?: string;
  nameOption?: 'SPLIT' | 'SINGLE' | 'NONE';
  nameCol1?: string;
  nameCol2?: string;
  nameMode?: 'SPLIT' | 'SINGLE';
}

// --- Step 3a: Identity Selector ---

export const IdentitySelector: React.FC<{
  headers: string[];
  skippedHiddenRowsCount: number;
  visibleRowsCount: number;
  isLoading: boolean;
  onNext: (method: IdentityMethod, config: IdentityConfig) => void;
  onBack: () => void;
}> = ({
  headers,
  skippedHiddenRowsCount,
  visibleRowsCount,
  isLoading,
  onNext,
  onBack,
}) => {
  const [method, setMethod] = useState<IdentityMethod>('API_ID');
  const [selectedApiIdCol, setSelectedApiIdCol] = useState('');
  const [selectedSalaryCol, setSelectedSalaryCol] = useState('');
  const [selectedUsernameCol, setSelectedUsernameCol] = useState('');

  const [nameOption, setNameOption] = useState<'SPLIT' | 'SINGLE' | 'NONE'>('SPLIT');
  const [nameCol1, setNameCol1] = useState('');
  const [nameCol2, setNameCol2] = useState('');

  const [nameMode, setNameMode] = useState<'SPLIT' | 'SINGLE'>('SPLIT');
  const [directNameCol1, setDirectNameCol1] = useState('');
  const [directNameCol2, setDirectNameCol2] = useState('');

  const headerOptions = useMemo(
    () => headers.map((h) => ({ value: h, label: h })),
    [headers]
  );

  // Auto-detect best columns on mount
  useEffect(() => {
    const findBest = (keywords: string[]) => {
      let best = '';
      let bestScore = 0;
      for (const h of headers) {
        const nh = normalizeText(h);
        for (const kw of keywords) {
          if (nh === kw) return h;
          const score = calculateSimilarity(h, kw);
          if (score > bestScore && score >= 0.72) {
            bestScore = score;
            best = h;
          }
        }
      }
      return best;
    };

    const apiCol = findBest(['planday api id', 'planday employee id', 'planday id', 'api id', 'user id']);
    const salCol = findBest(['salary identifier', 'payroll id', 'salary id', 'employee number']);
    const mailCol = findBest(['email', 'username', 'user name', 'e-mail']);
    const firstCol = findBest(['first name', 'firstname', 'fornavn']);
    const lastCol = findBest(['last name', 'lastname', 'efternavn']);
    const fullCol = findBest(['full name', 'employee name', 'name']);

    if (apiCol) setSelectedApiIdCol(apiCol);
    if (salCol) setSelectedSalaryCol(salCol);
    if (mailCol) setSelectedUsernameCol(mailCol);

    if (firstCol && lastCol) {
      setNameOption('SPLIT');
      setNameCol1(firstCol);
      setNameCol2(lastCol);
      setNameMode('SPLIT');
      setDirectNameCol1(firstCol);
      setDirectNameCol2(lastCol);
    } else if (fullCol) {
      setNameOption('SINGLE');
      setNameCol1(fullCol);
      setNameMode('SINGLE');
      setDirectNameCol1(fullCol);
    } else {
      setNameOption('NONE');
    }

    if (apiCol) setMethod('API_ID');
    else if (salCol) setMethod('ID');
    else if (mailCol) setMethod('USERNAME');
    else setMethod('NAME');
  }, [headers]);

  const isNextDisabled = () => {
    if (method === 'API_ID') {
      if (!selectedApiIdCol) return true;
      if (nameOption === 'SPLIT' && (!nameCol1 || !nameCol2)) return true;
      if (nameOption === 'SINGLE' && !nameCol1) return true;
      return false;
    }
    if (method === 'ID') {
      if (!selectedSalaryCol) return true;
      if (nameOption === 'SPLIT' && (!nameCol1 || !nameCol2)) return true;
      if (nameOption === 'SINGLE' && !nameCol1) return true;
      return false;
    }
    if (method === 'USERNAME') {
      if (!selectedUsernameCol) return true;
      if (nameOption === 'SPLIT' && (!nameCol1 || !nameCol2)) return true;
      if (nameOption === 'SINGLE' && !nameCol1) return true;
      return false;
    }
    if (nameMode === 'SPLIT') return !directNameCol1 || !directNameCol2;
    return !directNameCol1;
  };

  const handleNext = () => {
    if (method === 'API_ID') {
      onNext('API_ID', {
        idColumn: selectedApiIdCol,
        nameOption,
        nameCol1,
        nameCol2,
      });
    } else if (method === 'ID') {
      onNext('ID', {
        idColumn: selectedSalaryCol,
        nameOption,
        nameCol1,
        nameCol2,
      });
    } else if (method === 'USERNAME') {
      onNext('USERNAME', {
        idColumn: selectedUsernameCol,
        nameOption,
        nameCol1,
        nameCol2,
      });
    } else {
      onNext('NAME', {
        nameMode,
        nameCol1: directNameCol1,
        nameCol2: directNameCol2,
      });
    }
  };

  const renderNameCrossCheck = () => (
    <div className="mt-4 pt-4 border-t border-gray-200/80">
      <p className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
        Optional Name Cross-Check (Prevents Shifted Row Errors)
      </p>
      <div className="flex flex-wrap gap-3 mb-3 text-xs">
        {(['SPLIT', 'SINGLE', 'NONE'] as const).map((opt) => (
          <label key={opt} className="inline-flex items-center gap-1.5 cursor-pointer text-gray-700">
            <input
              type="radio"
              name="nameCrossCheck"
              checked={nameOption === opt}
              onChange={() => setNameOption(opt)}
            />
            <span>
              {opt === 'SPLIT'
                ? 'First & Last Name columns'
                : opt === 'SINGLE'
                ? 'Single Full Name column'
                : 'Skip name check'}
            </span>
          </label>
        ))}
      </div>
      {nameOption === 'SPLIT' && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">First Name Column</label>
            <SearchableSelect
              options={headerOptions}
              value={nameCol1}
              onChange={setNameCol1}
              placeholder="-- Select First Name --"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Last Name Column</label>
            <SearchableSelect
              options={headerOptions}
              value={nameCol2}
              onChange={setNameCol2}
              placeholder="-- Select Last Name --"
            />
          </div>
        </div>
      )}
      {nameOption === 'SINGLE' && (
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Full Name Column</label>
          <SearchableSelect
            options={headerOptions}
            value={nameCol1}
            onChange={setNameCol1}
            placeholder="-- Select Full Name --"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold mb-2">Identify Employees</h2>
      <p className="text-gray-500 mb-6">
        Select how employees in your uploaded file should be matched to your Planday portal. Multiple rows for the same employee are fully supported.
      </p>

      {skippedHiddenRowsCount > 0 && (
        <div className="mb-6 bg-sky-50 border-l-4 border-sky-500 p-4 rounded-r-lg flex items-center">
          <div className="flex-shrink-0 text-sky-600 font-bold text-lg">✓</div>
          <div className="ml-3">
            <h3 className="text-sm font-semibold text-sky-900">Smart Row Filter Active</h3>
            <p className="mt-0.5 text-xs text-sky-700">
              Skipped <strong>{skippedHiddenRowsCount}</strong> hidden / filtered row{skippedHiddenRowsCount === 1 ? '' : 's'}. Loaded{' '}
              <strong>{visibleRowsCount}</strong> visible row{visibleRowsCount === 1 ? '' : 's'}.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-4 mb-8">
        {/* Option 1: Planday API ID */}
        <div
          onClick={() => setMethod('API_ID')}
          className={`p-4 border rounded-xl cursor-pointer transition-all ${
            method === 'API_ID'
              ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500'
              : 'border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${method === 'API_ID' ? 'border-blue-600' : 'border-gray-300'}`}>
              {method === 'API_ID' && <div className="w-2.5 h-2.5 bg-blue-600 rounded-full" />}
            </div>
            <BadgeIdIcon className="w-5 h-5 text-blue-600" />
            <div>
              <span className="font-bold text-gray-900">Match by Planday API ID</span>
              <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-semibold">Most Reliable</span>
            </div>
          </div>
          {method === 'API_ID' && (
            <div className="mt-4 pl-8" onClick={(e) => e.stopPropagation()}>
              <label className="block text-xs font-medium text-gray-600 mb-1">Planday API ID Column</label>
              <SearchableSelect
                options={headerOptions}
                value={selectedApiIdCol}
                onChange={setSelectedApiIdCol}
                placeholder="-- Select Planday API ID Column --"
              />
              {renderNameCrossCheck()}
            </div>
          )}
        </div>

        {/* Option 2: Salary Identifier */}
        <div
          onClick={() => setMethod('ID')}
          className={`p-4 border rounded-xl cursor-pointer transition-all ${
            method === 'ID'
              ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500'
              : 'border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${method === 'ID' ? 'border-blue-600' : 'border-gray-300'}`}>
              {method === 'ID' && <div className="w-2.5 h-2.5 bg-blue-600 rounded-full" />}
            </div>
            <BadgeIdIcon className="w-5 h-5 text-indigo-600" />
            <span className="font-bold text-gray-900">Match by Salary Identifier (Payroll ID)</span>
          </div>
          {method === 'ID' && (
            <div className="mt-4 pl-8" onClick={(e) => e.stopPropagation()}>
              <label className="block text-xs font-medium text-gray-600 mb-1">Salary Identifier Column</label>
              <SearchableSelect
                options={headerOptions}
                value={selectedSalaryCol}
                onChange={setSelectedSalaryCol}
                placeholder="-- Select Salary Identifier Column --"
              />
              {renderNameCrossCheck()}
            </div>
          )}
        </div>

        {/* Option 3: Email / Username */}
        <div
          onClick={() => setMethod('USERNAME')}
          className={`p-4 border rounded-xl cursor-pointer transition-all ${
            method === 'USERNAME'
              ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500'
              : 'border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${method === 'USERNAME' ? 'border-blue-600' : 'border-gray-300'}`}>
              {method === 'USERNAME' && <div className="w-2.5 h-2.5 bg-blue-600 rounded-full" />}
            </div>
            <MailIcon className="w-5 h-5 text-emerald-600" />
            <span className="font-bold text-gray-900">Match by Email / Username</span>
          </div>
          {method === 'USERNAME' && (
            <div className="mt-4 pl-8" onClick={(e) => e.stopPropagation()}>
              <label className="block text-xs font-medium text-gray-600 mb-1">Email / Username Column</label>
              <SearchableSelect
                options={headerOptions}
                value={selectedUsernameCol}
                onChange={setSelectedUsernameCol}
                placeholder="-- Select Email / Username Column --"
              />
              {renderNameCrossCheck()}
            </div>
          )}
        </div>

        {/* Option 4: Employee Name */}
        <div
          onClick={() => setMethod('NAME')}
          className={`p-4 border rounded-xl cursor-pointer transition-all ${
            method === 'NAME'
              ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500'
              : 'border-gray-200 hover:bg-gray-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${method === 'NAME' ? 'border-blue-600' : 'border-gray-300'}`}>
              {method === 'NAME' && <div className="w-2.5 h-2.5 bg-blue-600 rounded-full" />}
            </div>
            <UserGroupIcon className="w-5 h-5 text-amber-600" />
            <span className="font-bold text-gray-900">Match by Employee Name</span>
          </div>
          {method === 'NAME' && (
            <div className="mt-4 pl-8" onClick={(e) => e.stopPropagation()}>
              <div className="flex gap-4 mb-3 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="directNameMode"
                    checked={nameMode === 'SPLIT'}
                    onChange={() => setNameMode('SPLIT')}
                  />
                  <span>First &amp; Last Name columns</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="directNameMode"
                    checked={nameMode === 'SINGLE'}
                    onChange={() => setNameMode('SINGLE')}
                  />
                  <span>Single Full Name column</span>
                </label>
              </div>
              {nameMode === 'SPLIT' ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">First Name Column</label>
                    <SearchableSelect
                      options={headerOptions}
                      value={directNameCol1}
                      onChange={setDirectNameCol1}
                      placeholder="-- Select First Name --"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Last Name Column</label>
                    <SearchableSelect
                      options={headerOptions}
                      value={directNameCol2}
                      onChange={setDirectNameCol2}
                      placeholder="-- Select Last Name --"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Full Name Column</label>
                  <SearchableSelect
                    options={headerOptions}
                    value={directNameCol1}
                    onChange={setDirectNameCol1}
                    placeholder="-- Select Full Name --"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-between items-center pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={onBack}
          className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
        >
          &larr; Back
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={isNextDisabled() || isLoading}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Continue &rarr;
        </button>
      </div>
    </div>
  );
};

// --- Step 3b: Employee Mapper (supports duplicate rows for the same employee!) ---

export const EmployeeMapper: React.FC<{
  rows: Record<string, any>[];
  employees: Employee[];
  initialMapping: Map<number, number | null>;
  sharedSalaryIdInfo?: SharedSalaryIdState;
  onShowSharedSalaryModal: () => void;
  onComplete: (mapping: Map<number, number | null>) => void;
  onBack: () => void;
  onShowHelp: () => void;
}> = ({
  rows,
  employees,
  initialMapping,
  sharedSalaryIdInfo,
  onShowSharedSalaryModal,
  onComplete,
  onBack,
  onShowHelp,
}) => {
  const [mapping, setMapping] = useState<Map<number, number | null>>(() => new Map(initialMapping));
  const [manualRows, setManualRows] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<'all' | 'unmapped' | 'mapped'>('all');
  const [search, setSearch] = useState('');

  const employeeOptions = useMemo(
    () =>
      employees
        .slice()
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
        .map((e) => ({
          value: String(e.id),
          label: `${e.firstName} ${e.lastName} (ID: ${e.id}${e.salaryIdentifier ? `, Salary ID: ${e.salaryIdentifier}` : ''})`,
        })),
    [employees]
  );

  const mappedCount = useMemo(() => {
    let c = 0;
    rows.forEach((_, idx) => {
      if (mapping.get(idx)) c++;
    });
    return c;
  }, [rows, mapping]);

  const unmappedCount = rows.length - mappedCount;

  const getRowSummary = (row: Record<string, any>) => {
    const entries = Object.entries(row)
      .filter(([k, v]) => k !== '__originalRowNumber__' && k !== '__raw__' && cleanCellString(v) !== '')
      .slice(0, 4);
    return entries.map(([k, v]) => `${k}: ${v}`).join(' • ');
  };

  const visibleIndices = useMemo(() => {
    return rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row, idx }) => {
        const isMapped = Boolean(mapping.get(idx));
        if (filter === 'mapped' && !isMapped) return false;
        if (filter === 'unmapped' && isMapped) return false;
        if (search) {
          const q = normalizeText(search);
          const summary = normalizeText(getRowSummary(row));
          const empId = mapping.get(idx);
          const emp = empId ? employees.find((e) => e.id === empId) : null;
          const empText = emp ? normalizeText(`${emp.firstName} ${emp.lastName} ${emp.id}`) : '';
          if (!summary.includes(q) && !empText.includes(q)) return false;
        }
        return true;
      })
      .map((x) => x.idx);
  }, [rows, mapping, filter, search, employees]);

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-5xl mx-auto">
      <div className="flex flex-wrap justify-between items-start gap-4 mb-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Map Employees</h2>
          <p className="text-gray-500 mt-1">
            Verify that each row in your spreadsheet is linked to the right Planday employee. Multiple rows may point to the same employee.
          </p>
        </div>
        <button
          type="button"
          onClick={onShowHelp}
          className="text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg"
        >
          Mapping Guide
        </button>
      </div>

      {sharedSalaryIdInfo?.detected && (
        <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-3">
          <span className="text-xs text-amber-900">
            <strong>Shared Salary Identifiers detected:</strong> {sharedSalaryIdInfo.sharedGroups.length} Salary ID(s) are shared by multiple employees.
          </span>
          <button
            type="button"
            onClick={onShowSharedSalaryModal}
            className="text-xs font-bold text-amber-900 bg-white border border-amber-300 px-3 py-1.5 rounded-lg hover:bg-amber-100 shrink-0"
          >
            View Details
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
              filter === 'all' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            All ({rows.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('mapped')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
              filter === 'mapped' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            Mapped ({mappedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unmapped')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
              filter === 'unmapped' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            Unmapped ({unmappedCount})
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search rows or employees..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {unmappedCount > 0 && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
          <strong>{unmappedCount}</strong> row{unmappedCount === 1 ? '' : 's'} are currently unmapped. You can map them below, or continue to exclude them from the update.
        </div>
      )}

      <div className="border border-gray-200 rounded-xl overflow-hidden mb-6">
        <div className="max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 sticky top-0 z-10 border-b border-gray-200">
              <tr>
                <th className="p-3 font-semibold text-gray-700 w-24">Row</th>
                <th className="p-3 font-semibold text-gray-700">Uploaded Row Data</th>
                <th className="p-3 font-semibold text-gray-700 w-[340px]">Matched Planday Employee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleIndices.map((idx) => {
                const row = rows[idx];
                const mappedId = mapping.get(idx);
                const isManual = manualRows.has(idx);
                const matchStatus = mappedId ? (isManual ? 'manual' : 'auto') : 'none';

                return (
                  <tr key={idx} className={!mappedId ? 'bg-amber-50/30' : 'hover:bg-gray-50'}>
                    <td className="p-3 font-mono text-xs text-gray-500">
                      Row #{row.__originalRowNumber__ || idx + 2}
                    </td>
                    <td className="p-3 text-xs text-gray-700 break-words">
                      {getRowSummary(row)}
                    </td>
                    <td className="p-3">
                      <SearchableSelect
                        options={employeeOptions}
                        value={mappedId ? String(mappedId) : ''}
                        matchStatus={matchStatus}
                        placeholder="-- Skip / Unmapped --"
                        onChange={(val) => {
                          const next = new Map(mapping);
                          next.set(idx, val ? parseInt(val, 10) : null);
                          setMapping(next);
                          setManualRows((prev) => new Set(prev).add(idx));
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
              {visibleIndices.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-6 text-center text-gray-400 italic text-sm">
                    No matching rows found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-between items-center pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={onBack}
          className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
        >
          &larr; Back
        </button>
        <button
          type="button"
          onClick={() => onComplete(mapping)}
          disabled={mappedCount === 0}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Continue to Column Mapping ({mappedCount} rows) &rarr;
        </button>
      </div>
    </div>
  );
};

// --- Step 3c: Column / Field Mapper ---

export interface AccessLevelColumnMapping {
  accessLevelCol: string;
  departmentsScopeCol: string;
  allMembersCol: string;
  onlyPrimaryMembersCol: string;
  removeFlagCol: string;
}

export const FieldMapper: React.FC<{
  mode: OperationMode;
  headers: string[];
  rows: Record<string, any>[];
  initialMapping?: Partial<AccessLevelColumnMapping>;
  onComplete: (colMap: AccessLevelColumnMapping) => void;
  onBack: () => void;
  onShowHelp: () => void;
}> = ({
  mode,
  headers,
  rows,
  initialMapping,
  onComplete,
  onBack,
  onShowHelp,
}) => {
  const [colMap, setColMap] = useState<AccessLevelColumnMapping>({
    accessLevelCol: initialMapping?.accessLevelCol || '',
    departmentsScopeCol: initialMapping?.departmentsScopeCol || '',
    allMembersCol: initialMapping?.allMembersCol || '',
    onlyPrimaryMembersCol: initialMapping?.onlyPrimaryMembersCol || '',
    removeFlagCol: initialMapping?.removeFlagCol || '',
  });
  const [manualFields, setManualFields] = useState<Set<keyof AccessLevelColumnMapping>>(new Set());

  // Auto-match headers on first load
  useEffect(() => {
    const findBest = (targets: string[]) => {
      let best = '';
      let bestScore = 0;
      for (const h of headers) {
        const nh = normalizeText(h);
        for (const t of targets) {
          if (nh === normalizeText(t)) return h;
          const score = calculateSimilarity(h, t);
          if (score > bestScore && score >= 0.72) {
            bestScore = score;
            best = h;
          }
        }
      }
      return best;
    };

    setColMap((prev) => ({
      accessLevelCol:
        prev.accessLevelCol || findBest([COL_ACCESS_LEVEL, 'Security Group', 'Role']),
      departmentsScopeCol:
        prev.departmentsScopeCol ||
        findBest([COL_ALL_OR_SPECIFIC_DEPTS, 'Department Scope', 'Managed Departments']),
      allMembersCol: prev.allMembersCol || findBest([COL_ALL_MEMBERS]),
      onlyPrimaryMembersCol:
        prev.onlyPrimaryMembersCol || findBest([COL_ONLY_PRIMARY_MEMBERS, 'Primary Members']),
      removeFlagCol:
        prev.removeFlagCol || findBest([COL_REMOVE_ACCESS_LEVEL, 'Remove', 'Unassign']),
    }));
  }, [headers]);

  const headerOptions = useMemo(
    () => headers.map((h) => ({ value: h, label: h })),
    [headers]
  );

  const getSampleValues = (colName: string) => {
    if (!colName) return 'Not mapped';
    const samples: string[] = [];
    for (const r of rows) {
      const v = cleanCellString(r[colName]);
      if (v && !samples.includes(v)) {
        samples.push(v);
        if (samples.length >= 3) break;
      }
    }
    return samples.length > 0 ? samples.join(', ') : '(All cells blank)';
  };

  const fields: {
    key: keyof AccessLevelColumnMapping;
    label: string;
    required: boolean;
    description: string;
  }[] =
    mode === 'assign'
      ? [
          {
            key: 'accessLevelCol',
            label: COL_ACCESS_LEVEL,
            required: true,
            description: 'Column containing the Planday Access Level (security group) name.',
          },
          {
            key: 'departmentsScopeCol',
            label: COL_ALL_OR_SPECIFIC_DEPTS,
            required: true,
            description: 'Column containing "All" or department names separated by ";" or ",".',
          },
          {
            key: 'allMembersCol',
            label: COL_ALL_MEMBERS,
            required: false,
            description: 'Column marked with "x" for managing all members of specific departments.',
          },
          {
            key: 'onlyPrimaryMembersCol',
            label: COL_ONLY_PRIMARY_MEMBERS,
            required: false,
            description: 'Column marked with "x" for managing only primary members of specific departments.',
          },
        ]
      : [
          {
            key: 'removeFlagCol',
            label: COL_REMOVE_ACCESS_LEVEL,
            required: true,
            description: 'Column marked with "x" for rows where the access level should be removed.',
          },
          {
            key: 'accessLevelCol',
            label: COL_ACCESS_LEVEL,
            required: true,
            description: 'Column containing the Access Level name to remove.',
          },
          {
            key: 'departmentsScopeCol',
            label: COL_ALL_OR_SPECIFIC_DEPTS,
            required: false,
            description: 'Optional display column showing current department scope.',
          },
          {
            key: 'allMembersCol',
            label: COL_ALL_MEMBERS,
            required: false,
            description: 'Optional display column showing current All Members setting.',
          },
          {
            key: 'onlyPrimaryMembersCol',
            label: COL_ONLY_PRIMARY_MEMBERS,
            required: false,
            description: 'Optional display column showing current Only Primary Members setting.',
          },
        ];

  const isMissingRequired = fields.some((f) => f.required && !colMap[f.key]);

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-4xl mx-auto">
      <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Map Columns — {mode === 'assign' ? 'Assign Access Levels' : 'Remove Access Levels'}
          </h2>
          <p className="text-gray-500 mt-1">
            Match your spreadsheet columns to the required access level fields below. Auto-matched columns are highlighted in amber (✨).
          </p>
        </div>
        <button
          type="button"
          onClick={onShowHelp}
          className="text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg"
        >
          Mapping Guide
        </button>
      </div>

      <div className="space-y-4 mb-8">
        {fields.map((f) => {
          const val = colMap[f.key];
          const matchStatus = val
            ? manualFields.has(f.key)
              ? 'manual'
              : 'auto'
            : 'none';

          return (
            <div
              key={f.key}
              className="p-4 border border-gray-200 rounded-xl bg-gray-50/40 grid md:grid-cols-12 gap-4 items-center"
            >
              <div className="md:col-span-5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-900 text-sm">{f.label}</span>
                  {f.required ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                      Required
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium uppercase tracking-wider bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">
                      Optional
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-1">{f.description}</p>
              </div>
              <div className="md:col-span-4">
                <SearchableSelect
                  options={headerOptions}
                  value={val}
                  matchStatus={matchStatus}
                  placeholder="-- Select Spreadsheet Column --"
                  onChange={(newVal) => {
                    setColMap((prev) => ({ ...prev, [f.key]: newVal }));
                    setManualFields((prev) => new Set(prev).add(f.key));
                  }}
                />
              </div>
              <div className="md:col-span-3 text-xs text-gray-500">
                <span className="block text-[10px] uppercase tracking-wider text-gray-400 font-semibold">
                  Sample values
                </span>
                <span className="block truncate font-mono text-gray-700 mt-0.5" title={getSampleValues(val)}>
                  {getSampleValues(val)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-between items-center pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={onBack}
          className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
        >
          &larr; Back
        </button>
        <button
          type="button"
          onClick={() => onComplete(colMap)}
          disabled={isMissingRequired}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Review Changes &rarr;
        </button>
      </div>
    </div>
  );
};
