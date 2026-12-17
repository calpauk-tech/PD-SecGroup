import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx-js-style';
import type {
  AccessLevelReviewRow,
  DefinitionCollection,
  DiscrepancyItem,
  Employee,
  EmployeeExecutionResult,
  EmployeeSecurityGroupMembership,
  OperationMode,
  PlandayApiCredentials,
  RoleExecutionOutcome,
  SharedSalaryIdGroup,
  SharedSalaryIdState,
  SkippedUnmappedEmployee,
} from './types';
import {
  PLANDAY_CONNECT_APP_ID,
  assignSecurityGroupMembership,
  fetchAllDefinitions,
  fetchEmployeeSecurityGroupMembership,
  fetchEmployees,
  fetchPortalInfo,
  initializeService,
  removeSecurityGroupMembership,
  revokeToken,
  validateAndAuthenticate,
} from './services/plandayService';
import {
  ALL_DEPARTMENTS_SENTINEL,
  COL_ACCESS_LEVEL,
  COL_ALL_MEMBERS,
  COL_ALL_OR_SPECIFIC_DEPTS,
  COL_FIRST_NAME,
  COL_LAST_NAME,
  COL_ONLY_PRIMARY_MEMBERS,
  COL_PLANDAY_API_ID,
  COL_REMOVE_ACCESS_LEVEL,
  analyzeUploadedValuesForMapping,
  buildAssignTemplateWorkbook,
  buildRemoveTemplateWorkbook,
  cleanCellString,
  exportResultsToExcel,
  getEmployeeDepartmentNames,
  getEmployeeTypeName,
  getExportFileName,
  isMarkedX,
  normalizeText,
  parseUploadedExcel,
  revalidateAllReviewRows,
  splitRawDepartmentTokens,
  type ValueMappingAnalysis,
} from './utils/excelUtils';
import {
  AlertIcon,
  AppInfoFooter,
  CloudUploadIcon,
  ConfirmModal,
  DownloadIcon,
  HelpModal,
  Loader,
  MultiSelectMenu,
  PageHeader,
  ProgressBar,
  ReviewDiscrepanciesModal,
  SharedSalaryIdInfoModal,
  ShieldMinusIcon,
  ShieldPlusIcon,
  Stepper,
  TokenGuide,
} from './components/CommonUI';
import {
  EmployeeMapper,
  FieldMapper,
  IdentitySelector,
  type AccessLevelColumnMapping,
  type IdentityConfig,
  type IdentityMethod,
} from './components/MappingSteps';
import { ResultsSummary, ReviewTable } from './components/ReviewAndResults';
import { ValueMapper, type ConfirmedValueMappings } from './components/ValueMapper';

type AppStep =
  | 'auth'
  | 'configure'
  | 'generate_template'
  | 'upload'
  | 'identity_method'
  | 'map_employees'
  | 'map_fields'
  | 'map_values'
  | 'review'
  | 'processing'
  | 'summary';

const STEP_CONFIG = {
  labels: [
    { title: 'Authentication', subtitle: 'Connect to Planday' },
    { title: 'Configure', subtitle: 'Action & Template' },
    { title: 'Upload', subtitle: 'Upload & Map' },
    { title: 'Review', subtitle: 'Check & Validate' },
    { title: 'Update Process', subtitle: 'Updating access levels' },
    { title: 'Results', subtitle: 'View results' },
  ],
};

const getStepIndex = (step: AppStep): number => {
  switch (step) {
    case 'auth':
      return 0;
    case 'configure':
    case 'generate_template':
      return 1;
    case 'upload':
    case 'identity_method':
    case 'map_employees':
    case 'map_fields':
    case 'map_values':
      return 2;
    case 'review':
      return 3;
    case 'processing':
      return 4;
    case 'summary':
      return 5;
    default:
      return 0;
  }
};

// --- Auth Form Component ---
const AuthForm: React.FC<{
  isLoading: boolean;
  onSuccess: (creds: PlandayApiCredentials) => void;
}> = ({ isLoading, onSuccess }) => {
  const [token, setToken] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (trimmed) {
      onSuccess({ clientId: PLANDAY_CONNECT_APP_ID, refreshToken: trimmed });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-6">
      <div className="mb-4">
        <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="token">
          Refresh Token
        </label>
        <input
          className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline bg-white"
          id="token"
          type="password"
          placeholder="Enter your token here..."
          value={token}
          onChange={(e) => setToken(e.target.value)}
          disabled={isLoading}
          required
        />
      </div>
      <div className="flex items-center justify-between">
        <button
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded focus:outline-none focus:shadow-outline w-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          type="submit"
          disabled={!token.trim() || isLoading}
        >
          {isLoading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Connecting...
            </>
          ) : (
            'Connect'
          )}
        </button>
      </div>
    </form>
  );
};

// --- Main Application ---

export default function App() {
  const [currentStep, setCurrentStep] = useState<AppStep>('auth');
  const [operationMode, setOperationMode] = useState<OperationMode>('assign');
  const [portalName, setPortalName] = useState<string | null>(null);
  const [definitions, setDefinitions] = useState<DefinitionCollection | null>(null);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);

  // Global loading / error / progress state
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressCurrent, setProgressCurrent] = useState<number | undefined>(undefined);
  const [progressTotal, setProgressTotal] = useState<number | undefined>(undefined);

  // Template filters & generated workbook state
  const [filterDepartments, setFilterDepartments] = useState<number[]>([]);
  const [filterPrimaryDepartment, setFilterPrimaryDepartment] = useState(false);
  const [filterGroups, setFilterGroups] = useState<number[]>([]);
  const [filterTypes, setFilterTypes] = useState<number[]>([]);
  const [generatedWorkbook, setGeneratedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [generatedFileName, setGeneratedFileName] = useState('');
  const [templateSummaryText, setTemplateSummaryText] = useState('');
  const [showAvailableRoles, setShowAvailableRoles] = useState(false);

  // Upload & custom mapping state
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedRows, setUploadedRows] = useState<Record<string, any>[]>([]);
  const [uploadedHeaders, setUploadedHeaders] = useState<string[]>([]);
  const [skippedHiddenRowsCount, setSkippedHiddenRowsCount] = useState(0);
  const [initialEmployeeMapping, setInitialEmployeeMapping] = useState<Map<number, number | null>>(new Map());
  const [employeeMapping, setEmployeeMapping] = useState<Map<number, number | null>>(new Map());
  const [columnMapping, setColumnMapping] = useState<AccessLevelColumnMapping | null>(null);
  const [usedFastPath, setUsedFastPath] = useState(false);
  const [valueMappingAnalysis, setValueMappingAnalysis] = useState<ValueMappingAnalysis | null>(null);
  const [confirmedValueMappings, setConfirmedValueMappings] = useState<ConfirmedValueMappings | null>(null);
  const [enteredValueMapper, setEnteredValueMapper] = useState(false);

  // Safeguard modals
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyItem[]>([]);
  const [showDiscrepancyModal, setShowDiscrepancyModal] = useState(false);
  const [pendingAfterDiscrepancy, setPendingAfterDiscrepancy] = useState<(() => void) | null>(null);

  const [sharedSalaryIdState, setSharedSalaryIdState] = useState<SharedSalaryIdState | null>(null);
  const [showSharedSalaryIdModal, setShowSharedSalaryIdModal] = useState(false);
  const [pendingNextStepIfAllMapped, setPendingNextStepIfAllMapped] = useState<AppStep | null>(null);

  const [modeMismatchPrompt, setModeMismatchPrompt] = useState<{
    detectedMode: OperationMode;
    onSwitch: () => void;
    onKeepCurrent: () => void;
  } | null>(null);

  // Review & Execution state
  const [reviewRows, setReviewRows] = useState<AccessLevelReviewRow[]>([]);
  const [skippedUnmappedEmployees, setSkippedUnmappedEmployees] = useState<SkippedUnmappedEmployee[]>([]);
  const [showConfirmUpdateModal, setShowConfirmUpdateModal] = useState(false);
  const [showAbortConfirm, setShowAbortConfirm] = useState(false);
  const [isStopTemplateModalOpen, setIsStopTemplateModalOpen] = useState(false);
  const abortRef = useRef(false);

  const [executionResults, setExecutionResults] = useState<EmployeeExecutionResult[]>([]);

  // --- Portal Data Loader ---
  const loadPortalData = useCallback(async () => {
    setIsLoading(true);
    setLoadingText('Loading Planday portal data, employees, and access levels...');
    setError(null);
    try {
      const [info, defs, emps] = await Promise.all([
        fetchPortalInfo(),
        fetchAllDefinitions(),
        fetchEmployees(),
      ]);
      setPortalName(info?.companyName || info?.name || 'Connected Portal');
      setDefinitions(defs);
      setAllEmployees(emps);
      return { defs, emps };
    } catch (err: any) {
      setError(err?.message || 'Failed to load portal data from Planday.');
      return null;
    } finally {
      setIsLoading(false);
      setLoadingText('');
    }
  }, []);

  // Auto-restore session credentials on initial mount
  useEffect(() => {
    const restore = async () => {
      try {
        const saved = sessionStorage.getItem('plandayCredentials');
        if (!saved) return;
        const parsed: PlandayApiCredentials = JSON.parse(saved);
        if (parsed?.clientId === PLANDAY_CONNECT_APP_ID && parsed?.refreshToken) {
          initializeService(parsed);
          const check = await validateAndAuthenticate(parsed);
          if (check.ok) {
            const loaded = await loadPortalData();
            if (loaded) {
              setCurrentStep('configure');
            }
          }
        }
      } catch {
        // Ignore stale credentials
      }
    };
    restore();
  }, [loadPortalData]);

  // --- Auth Handlers ---
  const handleAuthSuccess = async (creds: PlandayApiCredentials) => {
    setIsLoading(true);
    setError(null);
    setLoadingText('Authenticating with Planday...');

    const result = await validateAndAuthenticate(creds);
    if (!result.ok) {
      setIsLoading(false);
      setLoadingText('');
      setError(result.error || 'Authentication failed. Please check your refresh token.');
      return;
    }

    try {
      sessionStorage.setItem('plandayCredentials', JSON.stringify(creds));
    } catch {}

    const loaded = await loadPortalData();
    if (loaded) {
      setCurrentStep('configure');
    }
  };

  const handleLogout = async () => {
    await revokeToken();
    try {
      sessionStorage.removeItem('plandayCredentials');
    } catch {}
    setPortalName(null);
    setDefinitions(null);
    setAllEmployees([]);
    setReviewRows([]);
    setExecutionResults([]);
    setUploadedRows([]);
    setUploadedHeaders([]);
    setSkippedUnmappedEmployees([]);
    setValueMappingAnalysis(null);
    setConfirmedValueMappings(null);
    setEnteredValueMapper(false);
    setError(null);
    setCurrentStep('auth');
  };

  // --- Filtered Employees for Template Generation ---
  const filteredTemplateEmployees = useMemo(() => {
    return allEmployees.filter((emp) => {
      if (filterPrimaryDepartment) {
        const prim = emp.primaryDepartmentId;
        if (!prim) return false;
        if (filterDepartments.length > 0 && !filterDepartments.includes(prim)) return false;
      } else if (filterDepartments.length > 0) {
        const deps = emp.departments || emp.departmentIds || [];
        if (!filterDepartments.some((d) => deps.includes(d))) return false;
      }

      if (filterGroups.length > 0) {
        const groups = emp.employeeGroups || emp.employeeGroupIds || [];
        if (!filterGroups.some((g) => groups.includes(g))) return false;
      }

      if (filterTypes.length > 0) {
        if (!filterTypes.includes(emp.employeeTypeId || -1)) return false;
      }

      return true;
    });
  }, [
    allEmployees,
    filterDepartments,
    filterPrimaryDepartment,
    filterGroups,
    filterTypes,
  ]);

  // --- Step 2: Generate Template ---
  const handleGenerateTemplate = async () => {
    if (!definitions) return;
    setError(null);
    setCurrentStep('generate_template');
    setIsLoading(true);
    setProgress(0);
    setProgressCurrent(undefined);
    setProgressTotal(undefined);
    setGeneratedWorkbook(null);
    setTemplateSummaryText('');
    abortRef.current = false;
    setIsStopTemplateModalOpen(false);

    try {
      const targetEmployees = filteredTemplateEmployees;
      if (targetEmployees.length === 0) {
        setError('No employees match your selected filters. Please adjust the filters and try again.');
        setIsLoading(false);
        setCurrentStep('configure');
        return;
      }

      if (operationMode === 'assign') {
        setLoadingText(`Building Assign Access Levels template for ${targetEmployees.length} employee(s)...`);
        setProgress(60);

        const wb = buildAssignTemplateWorkbook(targetEmployees, definitions);
        const fileName = getExportFileName(portalName, 'Assign_Access_Levels_Template');
        setProgress(100);
        setGeneratedWorkbook(wb);
        setGeneratedFileName(fileName);
        setTemplateSummaryText(
          `Populated ${targetEmployees.length} employee(s) with ${definitions.securityGroups.length} available access levels listed in the Instructions tab.`
        );
        XLSX.writeFile(wb, fileName);
      } else {
        // Remove Mode: fetch current security group membership per employee
        setProgressTotal(targetEmployees.length);
        setProgressCurrent(0);
        setLoadingText(`Fetching current access levels for ${targetEmployees.length} employee(s)...`);

        const membershipsByEmp = new Map<number, EmployeeSecurityGroupMembership[]>();
        const BATCH = 4;

        for (let i = 0; i < targetEmployees.length; i += BATCH) {
          if (abortRef.current) {
            setIsLoading(false);
            setCurrentStep('configure');
            return;
          }

          const batch = targetEmployees.slice(i, i + BATCH);
          await Promise.all(
            batch.map(async (emp) => {
              const list = await fetchEmployeeSecurityGroupMembership(emp.id);
              membershipsByEmp.set(emp.id, list);
            })
          );

          const doneCount = Math.min(i + BATCH, targetEmployees.length);
          setProgressCurrent(doneCount);
          setProgress(Math.round((doneCount / targetEmployees.length) * 90));
          setLoadingText(`Fetched access levels for ${doneCount} / ${targetEmployees.length} employees...`);

          if (doneCount < targetEmployees.length) {
            await new Promise((r) => setTimeout(r, 150));
          }
        }

        if (abortRef.current) {
          setIsLoading(false);
          setCurrentStep('configure');
          return;
        }

        setLoadingText('Building Remove Access Levels Excel template...');
        setProgress(95);

        const { workbook, exportedRowCount, employeesWithRolesCount } =
          buildRemoveTemplateWorkbook(targetEmployees, membershipsByEmp, definitions);

        const fileName = getExportFileName(portalName, 'Remove_Access_Levels_Template');
        setProgress(100);
        setGeneratedWorkbook(workbook);
        setGeneratedFileName(fileName);

        if (exportedRowCount === 0) {
          setTemplateSummaryText(
            `Checked ${targetEmployees.length} employee(s), but none currently have any assigned access levels. An empty template with instructions has been downloaded.`
          );
        } else {
          setTemplateSummaryText(
            `Exported ${exportedRowCount} assigned access level row(s) across ${employeesWithRolesCount} employee(s). (${
              targetEmployees.length - employeesWithRolesCount
            } employee(s) without assigned roles were excluded.)`
          );
        }
        XLSX.writeFile(workbook, fileName);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to generate Excel template.');
      setCurrentStep('configure');
    } finally {
      setIsLoading(false);
      setLoadingText('');
    }
  };

  // --- Helper: Build Review Rows from Mapping ---
  const buildReviewRowsFromMapping = useCallback(
    (
      rows: Record<string, any>[],
      empMap: Map<number, number | null>,
      colMap: AccessLevelColumnMapping,
      mode: OperationMode,
      valueMaps?: ConfirmedValueMappings | null
    ) => {
      if (!definitions) return;

      const empById = new Map<number, Employee>(allEmployees.map((e) => [e.id, e]));
      const unmapped: SkippedUnmappedEmployee[] = [];
      const built: AccessLevelReviewRow[] = [];

      rows.forEach((rawRow, idx) => {
        const rowNum = Number(rawRow.__originalRowNumber__ || idx + 2);
        const mappedEmpId = empMap.get(idx);
        const emp = mappedEmpId ? empById.get(mappedEmpId) : undefined;

        if (!emp) {
          const fallbackName =
            [rawRow[COL_FIRST_NAME], rawRow[COL_LAST_NAME]].filter(Boolean).join(' ') ||
            Object.entries(rawRow)
              .filter(([k, v]) => k !== '__originalRowNumber__' && k !== '__raw__' && cleanCellString(v))
              .slice(0, 2)
              .map(([, v]) => cleanCellString(v))
              .join(' ') ||
            `Row #${rowNum}`;

          unmapped.push({
            rowIndex: idx,
            rowNumber: rowNum,
            employeeName: fallbackName,
            identifier: cleanCellString(rawRow[COL_PLANDAY_API_ID]) || undefined,
            rowData: rawRow,
            reason: 'Not mapped to a Planday employee during mapping stage',
          });
          return;
        }

        const rawMap: Record<string, string> = rawRow.__raw__ || {};

        // Resolve Access Level using ValueMapper results if available
        let accessLevelName = colMap.accessLevelCol
          ? cleanCellString(rawRow[colMap.accessLevelCol])
          : '';
        if (colMap.accessLevelCol && valueMaps?.accessLevels) {
          const rawAL =
            rawMap[colMap.accessLevelCol] !== undefined
              ? rawMap[colMap.accessLevelCol]
              : String(rawRow[colMap.accessLevelCol] ?? '');
          const mappedAL = valueMaps.accessLevels[rawAL];
          if (mappedAL) {
            accessLevelName = mappedAL;
          }
        }

        // Resolve Department Scope using ValueMapper results if available
        let departmentsInput = colMap.departmentsScopeCol
          ? cleanCellString(rawRow[colMap.departmentsScopeCol])
          : '';
        let allMembers = colMap.allMembersCol
          ? isMarkedX(rawRow[colMap.allMembersCol])
          : false;
        let onlyPrimaryMembers = colMap.onlyPrimaryMembersCol
          ? isMarkedX(rawRow[colMap.onlyPrimaryMembersCol])
          : false;

        if (mode === 'assign' && colMap.departmentsScopeCol && valueMaps?.departments) {
          const rawScope =
            rawMap[colMap.departmentsScopeCol] !== undefined
              ? rawMap[colMap.departmentsScopeCol]
              : String(rawRow[colMap.departmentsScopeCol] ?? '');
          const tokens = splitRawDepartmentTokens(rawScope);
          if (tokens.length > 0) {
            let mappedToAll = false;
            const resolvedTokens: string[] = [];
            const seenNorm = new Set<string>();

            for (const tok of tokens) {
              const mapped = valueMaps.departments[tok];
              if (mapped === ALL_DEPARTMENTS_SENTINEL) {
                mappedToAll = true;
                break;
              }
              const finalTok = mapped || cleanCellString(tok);
              if (finalTok && !seenNorm.has(normalizeText(finalTok))) {
                seenNorm.add(normalizeText(finalTok));
                resolvedTokens.push(finalTok);
              }
            }

            if (mappedToAll) {
              departmentsInput = 'All';
              allMembers = false;
              onlyPrimaryMembers = false;
            } else {
              departmentsInput = resolvedTokens.join('; ');
            }
          }
        }

        const removeMarked = colMap.removeFlagCol
          ? isMarkedX(rawRow[colMap.removeFlagCol])
          : false;

        built.push({
          rowId: `row-${idx}-${rowNum}`,
          rowNumber: rowNum,
          employeeId: emp.id,
          employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
          firstName: emp.firstName || '',
          lastName: emp.lastName || '',
          email: emp.email || emp.userName || '',
          salaryIdentifier: emp.salaryIdentifier || '',
          employeeDepartmentsDisplay: getEmployeeDepartmentNames(emp, definitions),
          employeeTypeDisplay: getEmployeeTypeName(emp, definitions),
          mode,
          accessLevelName,
          departmentsInput,
          allMembers,
          onlyPrimaryMembers,
          removeMarked,
          included: true,
          roleId: null,
          manageAllDepartments: false,
          resolvedDepartmentIds: [],
          resolvedDepartmentNames: [],
          unknownDepartments: [],
          isBlankAction: false,
          validationErrors: [],
          warnings: [],
        });
      });

      const validated = revalidateAllReviewRows(built, definitions);
      setSkippedUnmappedEmployees(unmapped);
      setReviewRows(validated);
      setCurrentStep('review');
    },
    [allEmployees, definitions]
  );

  // --- Helper: Analyze values & route to ValueMapper if any non-exact names exist ---
  const proceedToValueMappingOrReview = useCallback(
    (
      rows: Record<string, any>[],
      empMap: Map<number, number | null>,
      colMap: AccessLevelColumnMapping,
      mode: OperationMode,
      forceOpen = false
    ) => {
      if (!definitions) return;
      const analysis = analyzeUploadedValuesForMapping(rows, empMap, colMap, mode, definitions);
      setValueMappingAnalysis(analysis);

      if (forceOpen || analysis.needsReview) {
        setEnteredValueMapper(true);
        setCurrentStep('map_values');
      } else {
        setEnteredValueMapper(false);
        setConfirmedValueMappings(null);
        buildReviewRowsFromMapping(rows, empMap, colMap, mode, null);
      }
    },
    [definitions, buildReviewRowsFromMapping]
  );

  // --- Name Discrepancy Helper ---
  const checkNameMismatch = (emp: Employee, uploadedName: string): boolean => {
    const cleanUploaded = normalizeText(uploadedName);
    if (!cleanUploaded) return false;
    const expectedFull = normalizeText(`${emp.firstName || ''} ${emp.lastName || ''}`);
    const expectedReversed = normalizeText(`${emp.lastName || ''} ${emp.firstName || ''}`);
    if (cleanUploaded === expectedFull || cleanUploaded === expectedReversed) return false;
    if (expectedFull.includes(cleanUploaded) || cleanUploaded.includes(expectedFull)) return false;
    return true;
  };

  // --- Process Uploaded File ---
  const processUploadedFile = async (file: File) => {
    if (!definitions) return;
    setIsLoading(true);
    setLoadingText('Parsing Excel file...');
    setError(null);

    try {
      const parsed = await parseUploadedExcel(file);
      if (parsed.rows.length === 0) {
        setError('The uploaded Excel file appears to be empty (or all rows are hidden).');
        setIsLoading(false);
        setLoadingText('');
        return;
      }

      setUploadedRows(parsed.rows);
      setUploadedHeaders(parsed.headers);
      setSkippedHiddenRowsCount(parsed.skippedHiddenRowsCount);

      const proceedWithMode = (activeMode: OperationMode) => {
        const findHeader = (target: string) =>
          parsed.headers.find((h) => normalizeText(h) === normalizeText(target)) || '';

        const isOfficialTemplate =
          (activeMode === 'assign' && parsed.detectedTemplateMode === 'assign') ||
          (activeMode === 'remove' && parsed.detectedTemplateMode === 'remove');

        if (isOfficialTemplate) {
          // Fast path: auto-map employees by Planday API ID & auto-map template columns
          const apiIdHeader = findHeader(COL_PLANDAY_API_ID);
          const firstNameHeader = findHeader(COL_FIRST_NAME);
          const lastNameHeader = findHeader(COL_LAST_NAME);

          const empById = new Map<number, Employee>(allEmployees.map((e) => [e.id, e]));
          const autoMap = new Map<number, number | null>();
          const foundDiscrepancies: DiscrepancyItem[] = [];
          let missingCount = 0;

          parsed.rows.forEach((row, idx) => {
            const rawId = cleanCellString(row[apiIdHeader]);
            const parsedId = parseInt(rawId, 10);
            const emp = !isNaN(parsedId) ? empById.get(parsedId) : undefined;
            if (emp) {
              autoMap.set(idx, emp.id);
              const uploadedFull = [
                firstNameHeader ? cleanCellString(row[firstNameHeader]) : '',
                lastNameHeader ? cleanCellString(row[lastNameHeader]) : '',
              ]
                .filter(Boolean)
                .join(' ');
              if (uploadedFull && checkNameMismatch(emp, uploadedFull)) {
                foundDiscrepancies.push({
                  rowIndex: idx,
                  rowNumber: Number(row.__originalRowNumber__ || idx + 2),
                  idValue: rawId,
                  idField: apiIdHeader,
                  idMethod: 'API_ID',
                  expectedEmployeeId: emp.id,
                  expectedName: `${emp.firstName} ${emp.lastName}`.trim(),
                  uploadedName: uploadedFull,
                });
              }
            } else {
              autoMap.set(idx, null);
              missingCount++;
            }
          });

          const templateColMap: AccessLevelColumnMapping = {
            accessLevelCol: findHeader(COL_ACCESS_LEVEL),
            departmentsScopeCol: findHeader(COL_ALL_OR_SPECIFIC_DEPTS),
            allMembersCol: findHeader(COL_ALL_MEMBERS),
            onlyPrimaryMembersCol: findHeader(COL_ONLY_PRIMARY_MEMBERS),
            removeFlagCol: findHeader(COL_REMOVE_ACCESS_LEVEL),
          };

          setInitialEmployeeMapping(autoMap);
          setEmployeeMapping(autoMap);
          setColumnMapping(templateColMap);
          setConfirmedValueMappings(null);
          setUsedFastPath(true);

          const continueAfterCheck = () => {
            if (missingCount > 0) {
              // Let user fix unmapped rows first, then proceed
              setCurrentStep('map_employees');
            } else {
              proceedToValueMappingOrReview(parsed.rows, autoMap, templateColMap, activeMode);
            }
          };

          if (foundDiscrepancies.length > 0) {
            setDiscrepancies(foundDiscrepancies);
            setPendingAfterDiscrepancy(() => continueAfterCheck);
            setShowDiscrepancyModal(true);
          } else {
            continueAfterCheck();
          }
        } else {
          // Custom file workflow
          setUsedFastPath(false);
          setColumnMapping(null);
          setCurrentStep('identity_method');
        }
      };

      // Check if uploaded file is an official template for the OPPOSITE mode
      if (parsed.detectedTemplateMode && parsed.detectedTemplateMode !== operationMode) {
        setModeMismatchPrompt({
          detectedMode: parsed.detectedTemplateMode,
          onSwitch: () => {
            const newMode = parsed.detectedTemplateMode as OperationMode;
            setOperationMode(newMode);
            setModeMismatchPrompt(null);
            proceedWithMode(newMode);
          },
          onKeepCurrent: () => {
            setModeMismatchPrompt(null);
            setUsedFastPath(false);
            setCurrentStep('identity_method');
          },
        });
      } else {
        proceedWithMode(operationMode);
      }
    } catch (err: any) {
      setError(`Failed to read Excel file: ${err?.message || 'Invalid workbook format'}`);
    } finally {
      setIsLoading(false);
      setLoadingText('');
    }
  };

  // --- Step 3a: Identity Method Handler (Custom Files) ---
  const handleIdentityMethodSelection = (method: IdentityMethod, config: IdentityConfig) => {
    const autoMap = new Map<number, number | null>();
    const foundDiscrepancies: DiscrepancyItem[] = [];

    const getUploadedName = (row: Record<string, any>): string => {
      if (method === 'NAME') {
        if (config.nameMode === 'SPLIT') {
          return [
            config.nameCol1 ? cleanCellString(row[config.nameCol1]) : '',
            config.nameCol2 ? cleanCellString(row[config.nameCol2]) : '',
          ]
            .filter(Boolean)
            .join(' ');
        }
        return config.nameCol1 ? cleanCellString(row[config.nameCol1]) : '';
      }
      if (config.nameOption === 'SPLIT') {
        return [
          config.nameCol1 ? cleanCellString(row[config.nameCol1]) : '',
          config.nameCol2 ? cleanCellString(row[config.nameCol2]) : '',
        ]
          .filter(Boolean)
          .join(' ');
      }
      if (config.nameOption === 'SINGLE') {
        return config.nameCol1 ? cleanCellString(row[config.nameCol1]) : '';
      }
      return '';
    };

    // Detect shared Salary IDs when matching by Salary Identifier
    let sharedState: SharedSalaryIdState | null = null;
    const salaryIdToEmps = new Map<string, Employee[]>();
    if (method === 'ID') {
      allEmployees.forEach((e) => {
        const sid = cleanCellString(e.salaryIdentifier);
        if (!sid) return;
        const key = normalizeText(sid);
        const list = salaryIdToEmps.get(key) || [];
        list.push(e);
        salaryIdToEmps.set(key, list);
      });
    }

    const empById = new Map<number, Employee>(allEmployees.map((e) => [e.id, e]));
    const empByEmail = new Map<string, Employee>();
    allEmployees.forEach((e) => {
      if (e.email) empByEmail.set(normalizeText(e.email), e);
      if (e.userName) empByEmail.set(normalizeText(e.userName), e);
    });
    const empByName = new Map<string, Employee[]>();
    allEmployees.forEach((e) => {
      const full = normalizeText(`${e.firstName || ''} ${e.lastName || ''}`);
      if (!full) return;
      const list = empByName.get(full) || [];
      list.push(e);
      empByName.set(full, list);
    });

    const smartMatched = new Set<number>();
    const unresolvedShared = new Set<number>();
    const sharedGroupsMap = new Map<string, SharedSalaryIdGroup>();

    uploadedRows.forEach((row, idx) => {
      const rowNum = Number(row.__originalRowNumber__ || idx + 2);
      const uploadedName = getUploadedName(row);

      if (method === 'API_ID' && config.idColumn) {
        const raw = cleanCellString(row[config.idColumn]);
        const idNum = parseInt(raw, 10);
        const emp = !isNaN(idNum) ? empById.get(idNum) : undefined;
        autoMap.set(idx, emp ? emp.id : null);
        if (emp && uploadedName && checkNameMismatch(emp, uploadedName)) {
          foundDiscrepancies.push({
            rowIndex: idx,
            rowNumber: rowNum,
            idValue: raw,
            idField: config.idColumn,
            idMethod: 'API_ID',
            expectedEmployeeId: emp.id,
            expectedName: `${emp.firstName} ${emp.lastName}`.trim(),
            uploadedName,
          });
        }
      } else if (method === 'ID' && config.idColumn) {
        const raw = cleanCellString(row[config.idColumn]);
        const key = normalizeText(raw);
        const candidates = key ? salaryIdToEmps.get(key) || [] : [];
        if (candidates.length === 1) {
          const emp = candidates[0];
          autoMap.set(idx, emp.id);
          if (uploadedName && checkNameMismatch(emp, uploadedName)) {
            foundDiscrepancies.push({
              rowIndex: idx,
              rowNumber: rowNum,
              idValue: raw,
              idField: config.idColumn,
              idMethod: 'ID',
              expectedEmployeeId: emp.id,
              expectedName: `${emp.firstName} ${emp.lastName}`.trim(),
              uploadedName,
            });
          }
        } else if (candidates.length > 1) {
          sharedGroupsMap.set(key, { salaryId: raw, employees: candidates });
          const matchedCandidate = uploadedName
            ? candidates.find((c) => !checkNameMismatch(c, uploadedName))
            : undefined;
          if (matchedCandidate) {
            autoMap.set(idx, matchedCandidate.id);
            smartMatched.add(idx);
          } else {
            autoMap.set(idx, null);
            unresolvedShared.add(idx);
          }
        } else {
          autoMap.set(idx, null);
        }
      } else if (method === 'USERNAME' && config.idColumn) {
        const raw = cleanCellString(row[config.idColumn]);
        const emp = raw ? empByEmail.get(normalizeText(raw)) : undefined;
        autoMap.set(idx, emp ? emp.id : null);
        if (emp && uploadedName && checkNameMismatch(emp, uploadedName)) {
          foundDiscrepancies.push({
            rowIndex: idx,
            rowNumber: rowNum,
            idValue: raw,
            idField: config.idColumn,
            idMethod: 'USERNAME',
            expectedEmployeeId: emp.id,
            expectedName: `${emp.firstName} ${emp.lastName}`.trim(),
            uploadedName,
          });
        }
      } else if (method === 'NAME') {
        const normName = normalizeText(uploadedName);
        const candidates = normName ? empByName.get(normName) || [] : [];
        autoMap.set(idx, candidates.length === 1 ? candidates[0].id : null);
      }
    });

    if (sharedGroupsMap.size > 0) {
      sharedState = {
        detected: true,
        sharedGroups: Array.from(sharedGroupsMap.values()),
        smartMatchedRowIndices: smartMatched,
        unresolvedRowIndices: unresolvedShared,
        salaryIdColumn: config.idColumn,
      };
    }

    setSharedSalaryIdState(sharedState);
    setInitialEmployeeMapping(autoMap);
    setEmployeeMapping(autoMap);

    const allMapped = uploadedRows.every((_, idx) => Boolean(autoMap.get(idx)));

    const finishRouting = () => {
      if (sharedState?.detected) {
        setPendingNextStepIfAllMapped(allMapped ? 'map_fields' : null);
        setShowSharedSalaryIdModal(true);
      } else if (allMapped) {
        setCurrentStep('map_fields');
      } else {
        setCurrentStep('map_employees');
      }
    };

    if (foundDiscrepancies.length > 0) {
      setDiscrepancies(foundDiscrepancies);
      setPendingAfterDiscrepancy(() => finishRouting);
      setShowDiscrepancyModal(true);
    } else {
      finishRouting();
    }
  };

  // --- Step 4: Review Table Inline Edits ---
  const handleUpdateReviewRow = (rowId: string, patch: Partial<AccessLevelReviewRow>) => {
    if (!definitions) return;
    setReviewRows((prev) =>
      revalidateAllReviewRows(
        prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)),
        definitions
      )
    );
  };

  const handleToggleIncludeAll = (included: boolean, visibleRowIds: string[]) => {
    if (!definitions) return;
    const idSet = new Set(visibleRowIds);
    setReviewRows((prev) =>
      revalidateAllReviewRows(
        prev.map((r) => (idSet.has(r.rowId) ? { ...r, included } : r)),
        definitions
      )
    );
  };

  // --- Step 5: Execute Bulk Updates ---
  const handleExecuteUpdates = async () => {
    setCurrentStep('processing');
    setIsLoading(true);
    setError(null);
    abortRef.current = false;
    setShowAbortConfirm(false);

    const actionableRows = reviewRows.filter(
      (r) => r.included && !r.isBlankAction && r.validationErrors.length === 0 && r.roleId !== null
    );

    // Track employees with no updates for comprehensive reporting
    const allEmpMeta = new Map<
      number,
      { employeeName: string; email: string; salaryIdentifier: string }
    >();
    reviewRows.forEach((r) => {
      if (!allEmpMeta.has(r.employeeId)) {
        allEmpMeta.set(r.employeeId, {
          employeeName: r.employeeName,
          email: r.email,
          salaryIdentifier: r.salaryIdentifier,
        });
      }
    });

    const groupedByEmployee = new Map<number, AccessLevelReviewRow[]>();
    actionableRows.forEach((r) => {
      const list = groupedByEmployee.get(r.employeeId) || [];
      list.push(r);
      groupedByEmployee.set(r.employeeId, list);
    });

    const empIdsToProcess = Array.from(groupedByEmployee.keys());
    const totalEmployees = empIdsToProcess.length;
    setProgressTotal(totalEmployees);
    setProgressCurrent(0);
    setProgress(0);

    const results: EmployeeExecutionResult[] = [];

    for (let i = 0; i < empIdsToProcess.length; i++) {
      const empId = empIdsToProcess[i];
      const meta = allEmpMeta.get(empId)!;
      const empRows = groupedByEmployee.get(empId)!;

      if (abortRef.current) {
        results.push({
          employeeId: empId,
          employeeName: meta.employeeName,
          email: meta.email,
          salaryIdentifier: meta.salaryIdentifier,
          status: 'aborted',
          outcomes: empRows.map((r) => ({
            rowId: r.rowId,
            rowNumber: r.rowNumber,
            roleId: r.roleId!,
            roleName: r.accessLevelName,
            action: operationMode,
            scopeSummary:
              operationMode === 'assign'
                ? r.manageAllDepartments
                  ? 'All departments'
                  : `${r.resolvedDepartmentNames.join('; ')} (${
                      r.onlyPrimaryMembers ? 'Only Primary' : 'All Members'
                    })`
                : r.departmentsInput || '',
            success: false,
            message: 'Aborted by user',
          })),
        });
        continue;
      }

      setLoadingText(
        `${operationMode === 'assign' ? 'Assigning' : 'Removing'} access levels for ${
          meta.employeeName
        } (${i + 1}/${totalEmployees})...`
      );

      const outcomes: RoleExecutionOutcome[] = [];

      if (operationMode === 'assign') {
        for (const r of empRows) {
          const scopeSummary = r.manageAllDepartments
            ? 'All departments'
            : `${r.resolvedDepartmentNames.join('; ')} (${
                r.onlyPrimaryMembers ? 'Only Primary Members' : 'All Members'
              })`;

          try {
            await assignSecurityGroupMembership({
              userId: empId,
              roleId: r.roleId!,
              manageAllDepartments: r.manageAllDepartments,
              departments: r.manageAllDepartments
                ? []
                : r.resolvedDepartmentIds.map((deptId) => ({
                    id: deptId,
                    basedOnPrimary: r.onlyPrimaryMembers,
                  })),
            });
            outcomes.push({
              rowId: r.rowId,
              rowNumber: r.rowNumber,
              roleId: r.roleId!,
              roleName: r.accessLevelName,
              action: 'assign',
              scopeSummary,
              success: true,
              message: 'Assigned successfully',
            });
          } catch (err: any) {
            outcomes.push({
              rowId: r.rowId,
              rowNumber: r.rowNumber,
              roleId: r.roleId!,
              roleName: r.accessLevelName,
              action: 'assign',
              scopeSummary,
              success: false,
              message: err?.message || 'Failed to assign access level',
            });
          }
        }
      } else {
        // Remove mode: deduplicate roleIds for this employee and send single DELETE payload
        const uniqueRoleMap = new Map<number, AccessLevelReviewRow>();
        empRows.forEach((r) => {
          if (r.roleId !== null && !uniqueRoleMap.has(r.roleId)) {
            uniqueRoleMap.set(r.roleId, r);
          }
        });
        const uniqueRoleIds = Array.from(uniqueRoleMap.keys());

        try {
          await removeSecurityGroupMembership({
            userId: empId,
            roleIds: uniqueRoleIds,
          });
          uniqueRoleMap.forEach((r, roleId) => {
            outcomes.push({
              rowId: r.rowId,
              rowNumber: r.rowNumber,
              roleId,
              roleName: r.accessLevelName,
              action: 'remove',
              scopeSummary: r.departmentsInput || 'Removed',
              success: true,
              message: 'Removed successfully',
            });
          });
        } catch (err: any) {
          const errMsg = err?.message || 'Failed to remove access levels';
          uniqueRoleMap.forEach((r, roleId) => {
            outcomes.push({
              rowId: r.rowId,
              rowNumber: r.rowNumber,
              roleId,
              roleName: r.accessLevelName,
              action: 'remove',
              scopeSummary: r.departmentsInput || '',
              success: false,
              message: errMsg,
            });
          });
        }
      }

      const okCount = outcomes.filter((o) => o.success).length;
      const status: EmployeeExecutionResult['status'] =
        okCount === outcomes.length
          ? 'success'
          : okCount === 0
          ? 'error'
          : 'partial';

      results.push({
        employeeId: empId,
        employeeName: meta.employeeName,
        email: meta.email,
        salaryIdentifier: meta.salaryIdentifier,
        status,
        outcomes,
      });

      setProgressCurrent(i + 1);
      setProgress(Math.round(((i + 1) / totalEmployees) * 100));
    }

    // Add no-update employees for transparency
    allEmpMeta.forEach((meta, empId) => {
      if (!groupedByEmployee.has(empId)) {
        results.push({
          employeeId: empId,
          employeeName: meta.employeeName,
          email: meta.email,
          salaryIdentifier: meta.salaryIdentifier,
          status: 'no_updates',
          outcomes: [],
        });
      }
    });

    setExecutionResults(results);
    setIsLoading(false);
    setLoadingText('');
    setCurrentStep('summary');
  };

  const handleStartNewUpdate = () => {
    setUploadedRows([]);
    setUploadedHeaders([]);
    setSkippedHiddenRowsCount(0);
    setReviewRows([]);
    setSkippedUnmappedEmployees([]);
    setExecutionResults([]);
    setGeneratedWorkbook(null);
    setValueMappingAnalysis(null);
    setConfirmedValueMappings(null);
    setEnteredValueMapper(false);
    setError(null);
    setCurrentStep('configure');
  };

  // Summary numbers for ConfirmModal
  const pendingActionStats = useMemo(() => {
    const actionable = reviewRows.filter(
      (r) => r.included && !r.isBlankAction && r.validationErrors.length === 0 && r.roleId !== null
    );
    const empSet = new Set(actionable.map((r) => r.employeeId));
    return { rowCount: actionable.length, empCount: empSet.size };
  }, [reviewRows]);

  return (
    <div className="min-h-screen font-sans flex flex-col bg-gray-50 text-gray-800">
      <div className="container mx-auto px-4 py-8 flex-grow flex flex-col">
        <PageHeader />

        <div className="my-12 max-w-7xl mx-auto w-full">
          <Stepper
            current={getStepIndex(currentStep)}
            steps={STEP_CONFIG.labels}
            onStepClick={(index) => {
              if (index === 0 && currentStep !== 'auth') {
                handleLogout();
              }
            }}
          />

          {currentStep !== 'auth' && (
            <div className="flex justify-center mt-6 text-sm items-center">
              {currentStep !== 'processing' && currentStep !== 'summary' && (
                <button
                  type="button"
                  onClick={() => loadPortalData()}
                  className="mr-2 text-gray-500 hover:text-blue-600 transition-colors"
                  title="Refresh portal employees, departments, and access levels"
                  disabled={isLoading}
                >
                  <svg
                    className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                </button>
              )}
              <span className="text-gray-600">
                Logged in: <strong>{portalName || 'Loading...'}</strong>
              </span>
              <span className="text-gray-400 mx-2">|</span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-gray-600 hover:text-red-700 underline transition-colors"
              >
                Change credentials (log out)
              </button>
            </div>
          )}
        </div>

        <main className="max-w-7xl mx-auto w-full relative">
          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6 rounded shadow max-w-4xl mx-auto flex items-start justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-700 hover:text-red-900 font-bold text-sm shrink-0"
              >
                ✕
              </button>
            </div>
          )}

          {/* STEP 1: AUTHENTICATION */}
          {currentStep === 'auth' && (
            <div className="grid md:grid-cols-2 gap-8 items-start max-w-7xl mx-auto">
              <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100">
                <h2 className="text-2xl font-bold mb-4 text-gray-900">Connect to Planday</h2>
                <div className="mb-6">
                  <p className="text-gray-500 mb-1">
                    Enter your Planday refresh token to connect with the Access Level Updater.
                  </p>
                </div>
                <AuthForm isLoading={isLoading} onSuccess={handleAuthSuccess} />
              </div>
              <TokenGuide />
            </div>
          )}

          {/* STEP 2: CONFIGURE ACTION & FILTERS */}
          {currentStep === 'configure' && (
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-4xl mx-auto">
              <h2 className="text-2xl font-bold mb-2">Select Access Level Action</h2>
              <p className="text-gray-500 mb-6 text-sm">
                Choose whether to assign new access levels to employees or remove currently assigned access levels using an Excel file.
              </p>

              <div className="grid md:grid-cols-2 gap-4 mb-6">
                <label
                  className={`cursor-pointer border rounded-xl p-5 flex flex-col items-center justify-center gap-2 transition-colors ${
                    operationMode === 'assign'
                      ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="operationMode"
                    value="assign"
                    checked={operationMode === 'assign'}
                    onChange={() => setOperationMode('assign')}
                    className="sr-only"
                  />
                  <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                    <ShieldPlusIcon className="w-6 h-6" />
                  </div>
                  <div className="text-lg font-bold text-gray-800">Assign Access Levels</div>
                  <div className="text-sm text-gray-500 text-center">
                    Add or update employee access levels via Excel without removing existing roles
                  </div>
                </label>

                <label
                  className={`cursor-pointer border rounded-xl p-5 flex flex-col items-center justify-center gap-2 transition-colors ${
                    operationMode === 'remove'
                      ? 'border-red-500 bg-red-50 ring-1 ring-red-500'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="operationMode"
                    value="remove"
                    checked={operationMode === 'remove'}
                    onChange={() => setOperationMode('remove')}
                    className="sr-only"
                  />
                  <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                    <ShieldMinusIcon className="w-6 h-6" />
                  </div>
                  <div className="text-lg font-bold text-gray-800">Remove Access Levels</div>
                  <div className="text-sm text-gray-500 text-center">
                    Export current access levels, mark rows with &quot;x&quot;, and bulk-remove
                  </div>
                </label>
              </div>

              {/* Live Available Access Levels Reference */}
              {definitions && (
                <div className="mb-6 border border-blue-100 bg-blue-50/60 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAvailableRoles((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-blue-50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-blue-900">
                        Available Access Levels in Portal
                      </span>
                      <span className="bg-blue-200 text-blue-900 text-xs font-bold px-2 py-0.5 rounded-full">
                        {definitions.securityGroups.length}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-blue-700">
                      {showAvailableRoles ? 'Hide list ▲' : 'View list ▼'}
                    </span>
                  </button>
                  {showAvailableRoles && (
                    <div className="px-4 pb-4 pt-1 border-t border-blue-100">
                      <p className="text-xs text-blue-800 mb-2.5">
                        These exact Access Level names are also included in the template&apos;s <strong>Instructions</strong> tab:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {definitions.securityGroups.map((sg) => (
                          <span
                            key={sg.id}
                            className="inline-flex items-center gap-1.5 bg-white border border-blue-200 text-gray-800 px-2.5 py-1 rounded-lg text-xs font-medium shadow-2xs"
                          >
                            <span>{sg.name}</span>
                            <span className="text-[10px] text-gray-400 font-mono">
                              ({sg.employeeCount})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Employee Filters */}
              <div className="mb-8 p-4 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-gray-700 text-sm">
                    Filter Employees for Template (Optional)
                  </h3>
                  <span className="text-xs text-gray-500 font-medium">
                    Matching employees: <strong className="text-gray-800">{filteredTemplateEmployees.length}</strong> / {allEmployees.length}
                  </span>
                </div>
                {definitions ? (
                  <div className="flex flex-wrap gap-4">
                    <MultiSelectMenu
                      label="Department"
                      options={definitions.departments}
                      selectedIds={filterDepartments}
                      onChange={setFilterDepartments}
                      toggleOptionEnabled={filterPrimaryDepartment}
                      onToggleOption={setFilterPrimaryDepartment}
                      toggleOptionLabel="Primary Department Only"
                    />
                    <MultiSelectMenu
                      label="Employee Group"
                      options={definitions.employeeGroups}
                      selectedIds={filterGroups}
                      onChange={setFilterGroups}
                    />
                    <MultiSelectMenu
                      label="Employee Type"
                      options={definitions.employeeTypes}
                      selectedIds={filterTypes}
                      onChange={setFilterTypes}
                    />
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 italic">Loading portal filters...</div>
                )}
              </div>

              {isLoading ? (
                <div className="py-4 flex justify-center">
                  <Loader text={loadingText || 'Loading portal data...'} />
                </div>
              ) : (
                <div className="flex flex-wrap justify-end gap-4">
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(true)}
                    className="bg-orange-100 text-orange-700 border border-orange-300 px-6 py-3 rounded-lg font-bold hover:bg-orange-200 transition-colors"
                  >
                    Can I use my own template/file?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setCurrentStep('upload');
                    }}
                    className="bg-green-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-green-700 transition-colors"
                  >
                    I have Excel file ready
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateTemplate}
                    disabled={!definitions}
                    className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 transition-colors"
                  >
                    <DownloadIcon className="w-5 h-5" />
                    Generate {operationMode === 'assign' ? 'Assign' : 'Remove'} Template
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2b: GENERATE TEMPLATE PROGRESS & READY */}
          {currentStep === 'generate_template' && (
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-2xl mx-auto">
              <h2 className="text-2xl font-bold mb-4">
                {operationMode === 'assign'
                  ? 'Assign Access Levels Template'
                  : 'Remove Access Levels Template'}
              </h2>
              <p className="text-gray-500 mb-8">
                {operationMode === 'assign'
                  ? 'Building your pre-populated employee spreadsheet with instructions and available access levels.'
                  : 'Fetching current access levels per employee and building your Remove Access Levels template.'}
              </p>

              {isLoading ? (
                <div className="p-6 mb-4">
                  <ProgressBar
                    percentage={progress}
                    current={progressCurrent}
                    total={progressTotal}
                    label={
                      operationMode === 'remove'
                        ? 'Fetching Employee Access Levels...'
                        : 'Generating Template...'
                    }
                  />
                  <p className="text-center text-xs text-blue-600 mt-3">{loadingText}</p>
                  {operationMode === 'remove' && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setIsStopTemplateModalOpen(true)}
                        className="text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 font-bold rounded-lg text-sm px-6 py-2.5 transition-colors shadow-sm"
                      >
                        Stop Process
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-green-50 border border-green-200 p-8 rounded-xl text-center">
                  <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" stroke="currentColor">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-green-800 mb-2">Template Ready!</h3>
                  <p className="text-green-700 mb-2">
                    Your template has been generated and should have downloaded automatically.
                  </p>
                  {templateSummaryText && (
                    <p className="text-xs text-green-800 bg-white/70 border border-green-200 rounded-lg p-3 mb-6">
                      {templateSummaryText}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row justify-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (generatedWorkbook && generatedFileName) {
                          XLSX.writeFile(generatedWorkbook, generatedFileName);
                        }
                      }}
                      disabled={!generatedWorkbook}
                      className="bg-white text-green-700 border border-green-300 px-6 py-3 rounded-lg font-bold hover:bg-green-50 transition-colors flex items-center justify-center gap-2"
                    >
                      <DownloadIcon className="w-5 h-5" /> Download Manually
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentStep('upload')}
                      className="bg-green-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-green-700 transition-colors"
                    >
                      Next: Upload Template
                    </button>
                  </div>
                </div>
              )}

              {!isLoading && (
                <>
                  <hr className="my-8 border-gray-100" />
                  <div className="flex justify-start">
                    <button
                      type="button"
                      onClick={() => setCurrentStep('configure')}
                      className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
                    >
                      &larr; Back
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 3: UPLOAD EXCEL FILE */}
          {currentStep === 'upload' && (
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-2xl mx-auto">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h2 className="text-2xl font-bold text-gray-900">
                  Upload File — {operationMode === 'assign' ? 'Assign Access Levels' : 'Remove Access Levels'}
                </h2>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    operationMode === 'assign'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {operationMode === 'assign' ? 'Assign Mode' : 'Remove Mode'}
                </span>
              </div>

              <p className="text-gray-500 mb-6 text-sm leading-relaxed">
                Select your completed Excel file (<code>.xlsx</code> or <code>.xls</code>). You can upload the template generated by this app (recommended — skips manual mapping) or your own custom spreadsheet.
              </p>

              <div className="mb-6 p-5 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-blue-900 mb-0.5">Need a template?</h3>
                  <p className="text-xs text-blue-700">
                    Go back to generate a pre-filled {operationMode === 'assign' ? 'Assign' : 'Remove'} template with instructions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep('configure')}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-700 flex items-center gap-2 shrink-0 text-sm"
                >
                  <DownloadIcon className="w-4 h-4" /> Get Template
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) processUploadedFile(file);
                }}
                className={`relative group cursor-pointer flex flex-col items-center justify-center w-full h-64 rounded-xl border-2 border-dashed transition-all duration-200 bg-gray-50 ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50 scale-[1.01]'
                    : 'border-gray-300 hover:border-gray-400 hover:bg-gray-100'
                }`}
              >
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  disabled={isLoading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) processUploadedFile(file);
                    e.target.value = '';
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />

                {isLoading ? (
                  <Loader text={loadingText || 'Reading file...'} />
                ) : (
                  <div className="text-center pointer-events-none">
                    <CloudUploadIcon
                      className={`w-12 h-12 mx-auto mb-4 transition-colors ${
                        isDragging ? 'text-blue-500' : 'text-gray-400'
                      }`}
                    />
                    <p
                      className={`text-lg font-medium transition-colors ${
                        isDragging ? 'text-blue-700' : 'text-gray-700'
                      }`}
                    >
                      Drop file or click to browse
                    </p>
                    <p className="text-sm text-gray-400 mt-2">Supports .xlsx, .xls</p>
                  </div>
                )}
              </div>

              <hr className="my-8 border-gray-100" />
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => setShowHelpModal(true)}
                  className="text-sm text-blue-600 hover:text-blue-800 font-semibold underline"
                >
                  How custom file mapping works
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentStep('configure')}
                  className="text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm px-5 py-2.5"
                >
                  &larr; Back
                </button>
              </div>
            </div>
          )}

          {/* STEP 3a: CUSTOM FILE IDENTITY METHOD */}
          {currentStep === 'identity_method' && (
            <IdentitySelector
              headers={uploadedHeaders}
              skippedHiddenRowsCount={skippedHiddenRowsCount}
              visibleRowsCount={uploadedRows.length}
              isLoading={isLoading}
              onNext={handleIdentityMethodSelection}
              onBack={() => {
                setUploadedRows([]);
                setUploadedHeaders([]);
                setCurrentStep('upload');
              }}
            />
          )}

          {/* STEP 3b: EMPLOYEE MAPPER */}
          {currentStep === 'map_employees' && (
            <EmployeeMapper
              rows={uploadedRows}
              employees={allEmployees}
              initialMapping={initialEmployeeMapping}
              sharedSalaryIdInfo={sharedSalaryIdState || undefined}
              onShowSharedSalaryModal={() => setShowSharedSalaryIdModal(true)}
              onComplete={(finalMap) => {
                setEmployeeMapping(finalMap);
                if (usedFastPath && columnMapping) {
                  proceedToValueMappingOrReview(uploadedRows, finalMap, columnMapping, operationMode);
                } else {
                  setCurrentStep('map_fields');
                }
              }}
              onBack={() =>
                setCurrentStep(usedFastPath ? 'upload' : 'identity_method')
              }
              onShowHelp={() => setShowHelpModal(true)}
            />
          )}

          {/* STEP 3c: FIELD MAPPER */}
          {currentStep === 'map_fields' && (
            <FieldMapper
              mode={operationMode}
              headers={uploadedHeaders}
              rows={uploadedRows}
              initialMapping={columnMapping || undefined}
              onComplete={(colMap) => {
                setColumnMapping(colMap);
                setConfirmedValueMappings(null);
                proceedToValueMappingOrReview(uploadedRows, employeeMapping, colMap, operationMode);
              }}
              onBack={() => setCurrentStep('map_employees')}
              onShowHelp={() => setShowHelpModal(true)}
            />
          )}

          {/* STEP 3d: ACCESS LEVEL & DEPARTMENT VALUE MAPPER */}
          {currentStep === 'map_values' && definitions && valueMappingAnalysis && columnMapping && (
            <ValueMapper
              mode={operationMode}
              analysis={valueMappingAnalysis}
              definitions={definitions}
              initialConfirmed={confirmedValueMappings}
              onComplete={(confirmed) => {
                setConfirmedValueMappings(confirmed);
                buildReviewRowsFromMapping(
                  uploadedRows,
                  employeeMapping,
                  columnMapping,
                  operationMode,
                  confirmed
                );
              }}
              onBack={() => setCurrentStep(usedFastPath ? 'upload' : 'map_fields')}
            />
          )}

          {/* STEP 4: REVIEW TABLE */}
          {currentStep === 'review' && definitions && (
            <ReviewTable
              mode={operationMode}
              rows={reviewRows}
              definitions={definitions}
              skippedUnmappedEmployees={skippedUnmappedEmployees}
              skippedHiddenRowsCount={skippedHiddenRowsCount}
              onUpdateRow={handleUpdateReviewRow}
              onToggleIncludeAll={handleToggleIncludeAll}
              onOpenValueMapper={
                valueMappingAnalysis &&
                (valueMappingAnalysis.accessLevelEntries.length > 0 ||
                  valueMappingAnalysis.departmentEntries.length > 0)
                  ? () => setCurrentStep('map_values')
                  : undefined
              }
              onBack={() =>
                setCurrentStep(
                  enteredValueMapper ? 'map_values' : usedFastPath ? 'upload' : 'map_fields'
                )
              }
              onStartUpdate={() => setShowConfirmUpdateModal(true)}
            />
          )}

          {/* STEP 5: PROCESSING */}
          {currentStep === 'processing' && (
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 max-w-2xl mx-auto text-center">
              <h2 className="text-2xl font-bold mb-2 text-gray-900">
                {operationMode === 'assign'
                  ? 'Assigning Access Levels...'
                  : 'Removing Access Levels...'}
              </h2>
              <p className="text-gray-500 mb-8 text-sm">
                Please keep this browser tab open while updates are sent to Planday.
              </p>

              <div className="mb-8 text-left">
                <ProgressBar
                  percentage={progress}
                  current={progressCurrent}
                  total={progressTotal}
                  label={
                    operationMode === 'assign'
                      ? 'Applying Access Level Assignments'
                      : 'Removing Marked Access Levels'
                  }
                />
                <p className="text-center text-xs text-blue-600 mt-3">{loadingText}</p>
              </div>

              <button
                type="button"
                onClick={() => setShowAbortConfirm(true)}
                className="text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 font-bold rounded-lg text-sm px-6 py-2.5 transition-colors"
              >
                Abort Update
              </button>
            </div>
          )}

          {/* STEP 6: SUMMARY */}
          {currentStep === 'summary' && (
            <ResultsSummary
              mode={operationMode}
              results={executionResults}
              skippedUnmappedEmployees={skippedUnmappedEmployees}
              onBackToReview={() => setCurrentStep('review')}
              onExportResults={() =>
                exportResultsToExcel(
                  executionResults,
                  skippedUnmappedEmployees,
                  operationMode,
                  portalName
                )
              }
              onStartNew={handleStartNewUpdate}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <HelpModal isOpen={showHelpModal} onClose={() => setShowHelpModal(false)} />

      <ReviewDiscrepanciesModal
        isOpen={showDiscrepancyModal}
        discrepancies={discrepancies}
        onCancelUploadNew={() => {
          setShowDiscrepancyModal(false);
          setDiscrepancies([]);
          setPendingAfterDiscrepancy(null);
          setUploadedRows([]);
          setUploadedHeaders([]);
          setCurrentStep('upload');
        }}
        onIgnoreAndProceed={() => {
          setShowDiscrepancyModal(false);
          const fn = pendingAfterDiscrepancy;
          setPendingAfterDiscrepancy(null);
          if (fn) fn();
        }}
      />

      <SharedSalaryIdInfoModal
        isOpen={showSharedSalaryIdModal}
        sharedGroups={sharedSalaryIdState?.sharedGroups || []}
        smartMatchedCount={sharedSalaryIdState?.smartMatchedRowIndices.size || 0}
        unresolvedCount={sharedSalaryIdState?.unresolvedRowIndices.size || 0}
        onReviewMappings={() => {
          setShowSharedSalaryIdModal(false);
          setCurrentStep('map_employees');
        }}
        canProceedToFields={pendingNextStepIfAllMapped === 'map_fields'}
        onProceedToFields={() => {
          setShowSharedSalaryIdModal(false);
          setPendingNextStepIfAllMapped(null);
          setCurrentStep('map_fields');
        }}
      />

      <ConfirmModal
        isOpen={showConfirmUpdateModal}
        onClose={() => setShowConfirmUpdateModal(false)}
        onConfirm={handleExecuteUpdates}
        confirmColor={operationMode === 'assign' ? 'green' : 'red'}
        title={
          operationMode === 'assign'
            ? 'Confirm Access Level Assignment'
            : 'Confirm Access Level Removal'
        }
        message={
          <>
            You are about to{' '}
            <strong className={operationMode === 'assign' ? 'text-blue-700' : 'text-red-700'}>
              {operationMode === 'assign' ? 'assign' : 'remove'} {pendingActionStats.rowCount}{' '}
              access level{pendingActionStats.rowCount === 1 ? '' : 's'}
            </strong>{' '}
            across <strong>{pendingActionStats.empCount}</strong> employee
            {pendingActionStats.empCount === 1 ? '' : 's'}.
            {operationMode === 'assign' ? (
              <p className="mt-2 text-sm text-blue-800 bg-blue-50 p-2.5 rounded border border-blue-200">
                Existing other access levels on these employees will remain untouched.
              </p>
            ) : (
              <p className="mt-2 text-sm text-red-800 bg-red-50 p-2.5 rounded border border-red-200">
                The marked access levels will be unassigned immediately from the selected employees.
              </p>
            )}
          </>
        }
        confirmText={
          operationMode === 'assign'
            ? 'Yes, Assign Access Levels'
            : 'Yes, Remove Access Levels'
        }
        cancelText="Cancel"
      />

      <ConfirmModal
        isOpen={showAbortConfirm}
        onClose={() => setShowAbortConfirm(false)}
        onConfirm={() => {
          abortRef.current = true;
        }}
        confirmColor="red"
        title="Abort Update"
        message="You are about to stop the update process. Some employees may have already been updated. Are you sure you want to abort?"
        confirmText="Yes, Abort"
        cancelText="Continue Running"
      />

      {/* Stop Template Fetch Modal */}
      {isStopTemplateModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 text-center">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertIcon className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Stop Process?</h3>
            <p className="text-gray-600 mb-6 font-medium">
              Are you sure you want to stop generating the template? The export will be cancelled.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button
                type="button"
                onClick={() => setIsStopTemplateModalOpen(false)}
                className="bg-white border border-gray-300 text-gray-700 px-6 py-2.5 rounded-lg font-bold hover:bg-gray-50"
              >
                No, return to wait
              </button>
              <button
                type="button"
                onClick={() => {
                  abortRef.current = true;
                  setIsStopTemplateModalOpen(false);
                }}
                className="bg-red-600 text-white px-6 py-2.5 rounded-lg font-bold hover:bg-red-700"
              >
                Yes, stop process
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mode Mismatch Prompt Modal */}
      {modeMismatchPrompt && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              {modeMismatchPrompt.detectedMode === 'remove'
                ? 'Remove Access Levels Template Detected'
                : 'Assign Access Levels Template Detected'}
            </h3>
            <p className="text-gray-600 text-sm mb-6 leading-relaxed">
              You are currently in{' '}
              <strong>
                {operationMode === 'assign' ? 'Assign Access Levels' : 'Remove Access Levels'}
              </strong>{' '}
              mode, but the uploaded file appears to be a{' '}
              <strong>
                {modeMismatchPrompt.detectedMode === 'remove'
                  ? 'Remove Access Levels'
                  : 'Assign Access Levels'}
              </strong>{' '}
              template. Would you like to switch modes automatically?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={modeMismatchPrompt.onKeepCurrent}
                className="px-4 py-2.5 rounded-lg text-gray-700 bg-gray-100 hover:bg-gray-200 font-medium text-sm"
              >
                Keep Current Mode (Map Manually)
              </button>
              <button
                type="button"
                onClick={modeMismatchPrompt.onSwitch}
                className="px-5 py-2.5 rounded-lg text-white bg-blue-600 hover:bg-blue-700 font-bold text-sm"
              >
                Switch to{' '}
                {modeMismatchPrompt.detectedMode === 'remove' ? 'Remove Mode' : 'Assign Mode'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AppInfoFooter />
    </div>
  );
}