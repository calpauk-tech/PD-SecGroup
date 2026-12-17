import React, { useState, useMemo } from 'react';
import type { DefinitionCollection, OperationMode } from '../types';
import {
  ALL_DEPARTMENTS_SENTINEL,
  type ValueMappingAnalysis,
  type ValueMappingEntry,
} from '../utils/excelUtils';
import { SearchableSelect, type SelectOption } from './CommonUI';

export interface ConfirmedValueMappings {
  accessLevels: Record<string, string>; // rawValue -> official Planday access level name (or '' if unmapped)
  departments: Record<string, string>; // rawToken -> official Planday department name | ALL_DEPARTMENTS_SENTINEL | ''
}

const formatRawWithVisibleSpaces = (raw: string) => {
  const leadMatch = raw.match(/^(\s+)/);
  const trailMatch = raw.match(/(\s+)$/);
  const leadCount = leadMatch ? leadMatch[1].length : 0;
  const trailCount = trailMatch ? trailMatch[1].length : 0;
  const core = raw.trim();

  if (leadCount === 0 && trailCount === 0) {
    return <span className="font-mono font-semibold text-gray-900">{raw}</span>;
  }

  return (
    <span className="font-mono font-semibold text-gray-900 inline-flex items-center flex-wrap">
      {leadCount > 0 && (
        <span
          className="bg-yellow-200 text-yellow-900 px-1 rounded text-[11px] mr-0.5"
          title={`${leadCount} leading space${leadCount === 1 ? '' : 's'}`}
        >
          {'␣'.repeat(Math.min(leadCount, 4))}
          {leadCount > 4 ? `(${leadCount})` : ''}
        </span>
      )}
      <span>{core}</span>
      {trailCount > 0 && (
        <span
          className="bg-yellow-200 text-yellow-900 px-1 rounded text-[11px] ml-0.5"
          title={`${trailCount} trailing space${trailCount === 1 ? '' : 's'}`}
        >
          {'␣'.repeat(Math.min(trailCount, 4))}
          {trailCount > 4 ? `(${trailCount})` : ''}
        </span>
      )}
    </span>
  );
};

export const ValueMapper: React.FC<{
  mode: OperationMode;
  analysis: ValueMappingAnalysis;
  definitions: DefinitionCollection;
  initialConfirmed?: ConfirmedValueMappings | null;
  onComplete: (confirmed: ConfirmedValueMappings) => void;
  onBack: () => void;
}> = ({ mode, analysis, definitions, initialConfirmed, onComplete, onBack }) => {
  // Initialize mapping state from auto-suggestions (or prior confirmed values)
  const [accessLevelMap, setAccessLevelMap] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    analysis.accessLevelEntries.forEach((e) => {
      init[e.rawValue] =
        initialConfirmed?.accessLevels?.[e.rawValue] !== undefined
          ? initialConfirmed.accessLevels[e.rawValue]
          : e.suggestedValue;
    });
    return init;
  });

  const [departmentMap, setDepartmentMap] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    analysis.departmentEntries.forEach((e) => {
      init[e.rawValue] =
        initialConfirmed?.departments?.[e.rawValue] !== undefined
          ? initialConfirmed.departments[e.rawValue]
          : e.suggestedValue;
    });
    return init;
  });

  // Track which entries were manually changed by the user (highlighted in blue)
  const [manualAccessLevels, setManualAccessLevels] = useState<Set<string>>(() => {
    const set = new Set<string>();
    if (initialConfirmed?.accessLevels) {
      analysis.accessLevelEntries.forEach((e) => {
        const prevVal = initialConfirmed.accessLevels[e.rawValue];
        if (prevVal !== undefined && prevVal !== e.suggestedValue) {
          set.add(e.rawValue);
        }
      });
    }
    return set;
  });

  const [manualDepartments, setManualDepartments] = useState<Set<string>>(() => {
    const set = new Set<string>();
    if (initialConfirmed?.departments) {
      analysis.departmentEntries.forEach((e) => {
        const prevVal = initialConfirmed.departments[e.rawValue];
        if (prevVal !== undefined && prevVal !== e.suggestedValue) {
          set.add(e.rawValue);
        }
      });
    }
    return set;
  });

  const [showExactMatches, setShowExactMatches] = useState<boolean>(!analysis.needsReview);

  const accessLevelOptions: SelectOption[] = useMemo(
    () =>
      definitions.securityGroups.map((sg) => ({
        value: sg.name,
        label: sg.name,
      })),
    [definitions.securityGroups]
  );

  const departmentOptions: SelectOption[] = useMemo(
    () => [
      { value: ALL_DEPARTMENTS_SENTINEL, label: 'All (All Departments)' },
      ...definitions.departments.map((d) => ({
        value: d.name,
        label: d.name,
      })),
    ],
    [definitions.departments]
  );

  const stats = useMemo(() => {
    const allEntries = [
      ...analysis.accessLevelEntries.map((e) => ({
        entry: e,
        val: accessLevelMap[e.rawValue] || '',
        isManual: manualAccessLevels.has(e.rawValue),
      })),
      ...analysis.departmentEntries.map((e) => ({
        entry: e,
        val: departmentMap[e.rawValue] || '',
        isManual: manualDepartments.has(e.rawValue),
      })),
    ];

    let autoCount = 0;
    let manualCount = 0;
    let exactCount = 0;
    let unmappedCount = 0;

    allEntries.forEach(({ entry, val, isManual }) => {
      if (!val) {
        unmappedCount++;
      } else if (isManual) {
        manualCount++;
      } else if (entry.matchType === 'auto') {
        autoCount++;
      } else {
        exactCount++;
      }
    });

    return {
      total: allEntries.length,
      nonExactTotal: allEntries.filter((x) => x.entry.matchType !== 'exact').length,
      autoCount,
      manualCount,
      exactCount,
      unmappedCount,
    };
  }, [analysis, accessLevelMap, departmentMap, manualAccessLevels, manualDepartments]);

  const visibleAccessLevelEntries = useMemo(
    () =>
      showExactMatches
        ? analysis.accessLevelEntries
        : analysis.accessLevelEntries.filter(
            (e) => e.matchType !== 'exact' || manualAccessLevels.has(e.rawValue)
          ),
    [analysis.accessLevelEntries, showExactMatches, manualAccessLevels]
  );

  const visibleDepartmentEntries = useMemo(
    () =>
      showExactMatches
        ? analysis.departmentEntries
        : analysis.departmentEntries.filter(
            (e) => e.matchType !== 'exact' || manualDepartments.has(e.rawValue)
          ),
    [analysis.departmentEntries, showExactMatches, manualDepartments]
  );

  const renderSection = (
    title: string,
    subtitle: string,
    entries: ValueMappingEntry[],
    totalInSection: number,
    options: SelectOption[],
    placeholder: string,
    valueMap: Record<string, string>,
    manualSet: Set<string>,
    onChangeValue: (rawValue: string, newVal: string) => void,
    onResetValue: (rawValue: string, suggestedValue: string) => void
  ) => {
    if (totalInSection === 0) return null;

    return (
      <div className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
          <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
            Showing {entries.length} of {totalInSection} unique value{totalInSection === 1 ? '' : 's'}
          </span>
        </div>

        {entries.length === 0 ? (
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-xs text-green-800 flex items-center justify-between">
            <span>
              ✓ All {totalInSection} {title.toLowerCase()} matched Planday exactly.
            </span>
            <button
              type="button"
              onClick={() => setShowExactMatches(true)}
              className="font-bold underline hover:text-green-900"
            >
              Show exact matches
            </button>
          </div>
        ) : (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="p-3 font-semibold text-gray-700 w-[34%]">
                    Value in Uploaded File
                  </th>
                  <th className="p-3 font-semibold text-gray-700 w-[26%]">
                    Match Status
                  </th>
                  <th className="p-3 font-semibold text-gray-700 w-[40%]">
                    Map to Planday Value
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {entries.map((entry) => {
                  const selected = valueMap[entry.rawValue] || '';
                  const isManual = manualSet.has(entry.rawValue);

                  let selectStatus: 'auto' | 'manual' | 'exact' | 'error' | 'none' = 'none';
                  let rowBg = '';
                  if (!selected) {
                    selectStatus = 'error';
                    rowBg = 'bg-red-50/30';
                  } else if (isManual) {
                    selectStatus = 'manual';
                    rowBg = 'bg-blue-50/30';
                  } else if (entry.matchType === 'auto') {
                    selectStatus = 'auto';
                    rowBg = 'bg-yellow-50/40';
                  } else if (entry.matchType === 'exact') {
                    selectStatus = 'exact';
                    rowBg = 'bg-green-50/20';
                  }

                  return (
                    <tr key={entry.rawValue} className={rowBg}>
                      <td className="p-3 align-middle">
                        <div className="flex items-center gap-2 flex-wrap">
                          {formatRawWithVisibleSpaces(entry.rawValue)}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                          <span>
                            {entry.rowCount} row{entry.rowCount === 1 ? '' : 's'}
                          </span>
                          <span className="text-gray-300">•</span>
                          <span>
                            Rows:{' '}
                            {entry.sampleRows.map((n) => `#${n}`).join(', ')}
                            {entry.rowCount > entry.sampleRows.length ? ', ...' : ''}
                          </span>
                        </div>
                      </td>

                      <td className="p-3 align-middle">
                        {!selected ? (
                          <div>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-200">
                              Unmapped
                            </span>
                            <p className="text-[11px] text-red-700 mt-1">{entry.reason}</p>
                          </div>
                        ) : isManual ? (
                          <div>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              Manually mapped
                            </span>
                            {entry.suggestedValue && entry.suggestedValue !== selected && (
                              <button
                                type="button"
                                onClick={() => onResetValue(entry.rawValue, entry.suggestedValue)}
                                className="block text-[11px] text-blue-600 hover:text-blue-800 underline mt-1"
                              >
                                Reset to suggestion
                              </button>
                            )}
                          </div>
                        ) : entry.matchType === 'auto' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-yellow-100 text-yellow-900 border border-yellow-300">
                              ✨ Auto-suggested
                            </span>
                            <p className="text-[11px] text-yellow-800 mt-1">{entry.reason}</p>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800 border border-green-200">
                              ✓ Exact match
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="p-3 align-middle">
                        <SearchableSelect
                          options={options}
                          value={selected}
                          matchStatus={selectStatus}
                          placeholder={placeholder}
                          onChange={(val) => onChangeValue(entry.rawValue, val)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-5xl mx-auto">
      <div className="flex flex-wrap justify-between items-start gap-4 mb-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Map Access Level {mode === 'assign' ? '& Department ' : ''}Names
          </h2>
          <p className="text-gray-500 mt-1 text-sm">
            Verify any misspelled names, capitalization differences, or leading/trailing spaces detected in your file before reviewing changes.
          </p>
        </div>

        {stats.exactCount > 0 && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-100">
            <input
              type="checkbox"
              checked={showExactMatches}
              onChange={(e) => setShowExactMatches(e.target.checked)}
            />
            <span>Show exact matches ({stats.exactCount})</span>
          </label>
        )}
      </div>

      {/* Color Legend Banner */}
      <div className="mb-6 p-3.5 bg-gray-50 border border-gray-200 rounded-xl flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <span className="font-bold text-gray-700 uppercase tracking-wider text-[11px]">
          Legend:
        </span>
        <span className="inline-flex items-center gap-1.5 text-yellow-900">
          <span className="w-3.5 h-3.5 rounded bg-yellow-100 border border-yellow-400 inline-block" />
          <strong>✨ Yellow:</strong> Auto-suggested ({stats.autoCount})
        </span>
        <span className="inline-flex items-center gap-1.5 text-blue-900">
          <span className="w-3.5 h-3.5 rounded bg-blue-100 border border-blue-400 inline-block" />
          <strong>Blue:</strong> Manually mapped ({stats.manualCount})
        </span>
        <span className="inline-flex items-center gap-1.5 text-green-900">
          <span className="w-3.5 h-3.5 rounded bg-green-100 border border-green-400 inline-block" />
          <strong>Green:</strong> Exact match ({stats.exactCount})
        </span>
        {stats.unmappedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-red-900">
            <span className="w-3.5 h-3.5 rounded bg-red-100 border border-red-400 inline-block" />
            <strong>Red:</strong> Unmapped ({stats.unmappedCount})
          </span>
        )}
      </div>

      {stats.unmappedCount > 0 && (
        <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          <strong>{stats.unmappedCount}</strong> value{stats.unmappedCount === 1 ? '' : 's'} could not be automatically matched. Please select the matching Planday option below (highlighted in blue once selected), or continue to fix individual rows in the Review table.
        </div>
      )}

      {renderSection(
        'Access Levels',
        'Map uploaded Access Level names to valid Planday security groups.',
        visibleAccessLevelEntries,
        analysis.accessLevelEntries.length,
        accessLevelOptions,
        '-- Select Planday Access Level --',
        accessLevelMap,
        manualAccessLevels,
        (raw, newVal) => {
          setAccessLevelMap((prev) => ({ ...prev, [raw]: newVal }));
          setManualAccessLevels((prev) => {
            const next = new Set(prev);
            if (newVal) next.add(raw);
            else next.delete(raw);
            return next;
          });
        },
        (raw, suggested) => {
          setAccessLevelMap((prev) => ({ ...prev, [raw]: suggested }));
          setManualAccessLevels((prev) => {
            const next = new Set(prev);
            next.delete(raw);
            return next;
          });
        }
      )}

      {mode === 'assign' &&
        renderSection(
          'Departments ("All or Specific Departments")',
          'Map uploaded department names (or "All" variants) to valid Planday departments.',
          visibleDepartmentEntries,
          analysis.departmentEntries.length,
          departmentOptions,
          '-- Select Planday Department or All --',
          departmentMap,
          manualDepartments,
          (raw, newVal) => {
            setDepartmentMap((prev) => ({ ...prev, [raw]: newVal }));
            setManualDepartments((prev) => {
              const next = new Set(prev);
              if (newVal) next.add(raw);
              else next.delete(raw);
              return next;
            });
          },
          (raw, suggested) => {
            setDepartmentMap((prev) => ({ ...prev, [raw]: suggested }));
            setManualDepartments((prev) => {
              const next = new Set(prev);
              next.delete(raw);
              return next;
            });
          }
        )}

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
          onClick={() =>
            onComplete({
              accessLevels: accessLevelMap,
              departments: departmentMap,
            })
          }
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 transition-colors"
        >
          Continue to Review &rarr;
        </button>
      </div>
    </div>
  );
};
