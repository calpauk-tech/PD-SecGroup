import * as XLSX from 'xlsx-js-style';
import type {
  AccessLevelReviewRow,
  DefinitionCollection,
  Employee,
  EmployeeExecutionResult,
  EmployeeSecurityGroupMembership,
  OperationMode,
  SkippedUnmappedEmployee,
} from '../types';

// Exact template column headers
export const COL_PLANDAY_API_ID = 'Planday API ID';
export const COL_FIRST_NAME = 'First name';
export const COL_LAST_NAME = 'Last name';
export const COL_SALARY_ID = 'Salary Identifier';
export const COL_EMAIL = 'Email';
export const COL_DEPARTMENTS = 'Departments';
export const COL_EMPLOYEE_TYPE = 'Employee Type';
export const COL_REMOVE_ACCESS_LEVEL = 'Remove Access Level';
export const COL_ACCESS_LEVEL = 'Access Level';
export const COL_ALL_OR_SPECIFIC_DEPTS = 'All or Specific Departments';
export const COL_ALL_MEMBERS = 'All Members';
export const COL_ONLY_PRIMARY_MEMBERS = 'Only Primary Members';

export const ASSIGN_TEMPLATE_HEADERS = [
  COL_PLANDAY_API_ID,
  COL_FIRST_NAME,
  COL_LAST_NAME,
  COL_SALARY_ID,
  COL_EMAIL,
  COL_DEPARTMENTS,
  COL_EMPLOYEE_TYPE,
  COL_ACCESS_LEVEL,
  COL_ALL_OR_SPECIFIC_DEPTS,
  COL_ALL_MEMBERS,
  COL_ONLY_PRIMARY_MEMBERS,
] as const;

export const REMOVE_TEMPLATE_HEADERS = [
  COL_PLANDAY_API_ID,
  COL_FIRST_NAME,
  COL_LAST_NAME,
  COL_SALARY_ID,
  COL_EMAIL,
  COL_DEPARTMENTS,
  COL_EMPLOYEE_TYPE,
  COL_REMOVE_ACCESS_LEVEL,
  COL_ACCESS_LEVEL,
  COL_ALL_OR_SPECIFIC_DEPTS,
  COL_ALL_MEMBERS,
  COL_ONLY_PRIMARY_MEMBERS,
] as const;

// --- String & Fuzzy Matching Utilities ---

export const cleanCellString = (val: any): string => {
  if (val === undefined || val === null) return '';
  return String(val)
    .normalize('NFKC')
    .replace(
      /^[\s\u00A0\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F\u2060\u3000\uFEFF]+|[\s\u00A0\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F\u2060\u3000\uFEFF]+$/g,
      ''
    )
    .trim();
};

export const normalizeText = (s: string): string => {
  if (!s) return '';
  return cleanCellString(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ё/gu, 'е')
    .replace(/[\u0640\u064B-\u065F\u0670]/gu, '')
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/ة/gu, 'ه')
    .replace(/ى/gu, 'ي')
    .trim();
};

export const isMarkedX = (val: any): boolean => {
  if (typeof val === 'boolean') return val;
  const s = cleanCellString(val).toLowerCase();
  return s === 'x' || s === 'yes' || s === 'true' || s === '✓' || s === '✔';
};

export const calculateSimilarity = (s1: string, s2: string): number => {
  const norm = (s: string) => normalizeText(s).replace(/[^\p{L}\p{N} ]/gu, '');
  const a = norm(s1);
  const b = norm(s2);
  if (a === b) return 1;
  if (!a || !b) return 0;

  const aNoSpace = a.replace(/ /g, '');
  const bNoSpace = b.replace(/ /g, '');
  if (aNoSpace === bNoSpace) return 1;

  const SYNONYM_GROUPS: string[][] = [
    ['planday api id', 'planday employee id', 'planday id', 'api id', 'user id', 'userid', 'employee id'],
    ['first name', 'firstname', 'fornavn', 'fornamn', 'vorname'],
    ['last name', 'lastname', 'efternavn', 'efternamn', 'nachname'],
    ['salary identifier', 'payroll id', 'salary id', 'employee number', 'medarbejdernummer'],
    ['email', 'username', 'user name', 'e-mail', 'mail', 'brugernavn'],
    ['access level', 'security group', 'securitygroup', 'role', 'roles', 'permission', 'accesslevel'],
    ['all or specific departments', 'departments scope', 'managed departments', 'target departments', 'department scope'],
    ['all members', 'all employees', 'all staff'],
    ['only primary members', 'primary members', 'primary only', 'based on primary', 'primary department members'],
    ['remove access level', 'remove', 'unassign', 'delete access level', 'remove role'],
  ];

  for (const group of SYNONYM_GROUPS) {
    const normGroup = group.map((t) => normalizeText(t).replace(/[^\p{L}\p{N}]/gu, ''));
    const aMatch = normGroup.some((t) => aNoSpace === t || aNoSpace.includes(t) || t.includes(aNoSpace));
    const bMatch = normGroup.some((t) => bNoSpace === t || bNoSpace.includes(t) || t.includes(bNoSpace));
    if (aMatch && bMatch) return 0.95;
  }

  const arr1 = Array.from(a);
  const arr2 = Array.from(b);
  const m = arr1.length;
  const n = arr2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = arr1[i - 1] === arr2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return 1 - dp[m][n] / Math.max(m, n);
};

export const getEmployeeDepartmentNames = (
  emp: Employee,
  defs: DefinitionCollection
): string => {
  const deptIds = emp.departments || emp.departmentIds || [];
  if (!Array.isArray(deptIds) || deptIds.length === 0) return '';
  const deptMap = new Map(defs.departments.map((d) => [d.id, d.name]));
  return deptIds
    .map((id) => deptMap.get(id))
    .filter((name): name is string => Boolean(name))
    .join('; ');
};

export const getEmployeeTypeName = (
  emp: Employee,
  defs: DefinitionCollection
): string => {
  if (!emp.employeeTypeId) return '';
  return defs.employeeTypes.find((t) => t.id === emp.employeeTypeId)?.name || '';
};

export const getExportFileName = (portalName: string | null, baseFileName: string): string => {
  const safePortal = (portalName || 'Planday')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const dateStr = new Date().toISOString().split('T')[0];
  return `${safePortal}_${baseFileName}_${dateStr}.xlsx`;
};

// --- Styling Helpers for XLSX ---

const borderThin = {
  top: { style: 'thin', color: { rgb: 'D1D5DB' } },
  bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
  left: { style: 'thin', color: { rgb: 'D1D5DB' } },
  right: { style: 'thin', color: { rgb: 'D1D5DB' } },
};

const styleReadOnlyHeader = {
  font: { bold: true, color: { rgb: '1F2937' }, sz: 11, name: 'Calibri' },
  fill: { fgColor: { rgb: 'F3F4F6' } },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  border: borderThin,
};

const styleAssignInputHeader = {
  font: { bold: true, color: { rgb: '1E3A8A' }, sz: 11, name: 'Calibri' },
  fill: { fgColor: { rgb: 'DBEAFE' } },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  border: borderThin,
};

const styleRemoveInputHeader = {
  font: { bold: true, color: { rgb: '991B1B' }, sz: 11, name: 'Calibri' },
  fill: { fgColor: { rgb: 'FEE2E2' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: borderThin,
};

const styleDataCell = {
  font: { color: { rgb: '1F2937' }, sz: 10, name: 'Calibri' },
  alignment: { vertical: 'center', wrapText: false },
  border: borderThin,
};

const styleInputCellAssign = {
  font: { color: { rgb: '111827' }, sz: 10, name: 'Calibri' },
  fill: { fgColor: { rgb: 'F8FAFC' } },
  alignment: { vertical: 'center', wrapText: false },
  border: borderThin,
};

const styleInputCellRemove = {
  font: { bold: true, color: { rgb: '991B1B' }, sz: 10, name: 'Calibri' },
  fill: { fgColor: { rgb: 'FEF2F2' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: borderThin,
};

function applyInstructionSheetStyles(ws: XLSX.WorkSheet, rowCount: number) {
  ws['!cols'] = [
    { wch: 32 },
    { wch: 16 },
    { wch: 70 },
  ];

  const headerTitleStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 12, name: 'Calibri' },
    fill: { fgColor: { rgb: '2563EB' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  };

  const sectionHeaderStyle = {
    font: { bold: true, color: { rgb: '1E3A8A' }, sz: 11, name: 'Calibri' },
    fill: { fgColor: { rgb: 'DBEAFE' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: borderThin,
  };

  const tableHeaderStyle = {
    font: { bold: true, color: { rgb: '1F2937' }, sz: 10, name: 'Calibri' },
    fill: { fgColor: { rgb: 'E5E7EB' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: borderThin,
  };

  const noteStyle = {
    font: { color: { rgb: '1F2937' }, sz: 10, name: 'Calibri' },
    fill: { fgColor: { rgb: 'FEF3C7' } },
    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
    border: borderThin,
  };

  const bodyCellStyle = {
    font: { color: { rgb: '1F2937' }, sz: 10, name: 'Calibri' },
    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
    border: borderThin,
  };

  for (let r = 0; r < rowCount; r++) {
    const aCell = ws[XLSX.utils.encode_cell({ r, c: 0 })];
    const aVal = aCell ? String(aCell.v || '') : '';

    for (let c = 0; c < 3; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      if (r === 0) {
        ws[ref].s = headerTitleStyle;
      } else if (aVal === 'IMPORTANT NOTES') {
        ws[ref].s = noteStyle;
      } else if (
        aVal === 'COLUMN GUIDE' ||
        aVal === 'AVAILABLE ACCESS LEVELS' ||
        aVal === 'AVAILABLE DEPARTMENTS'
      ) {
        ws[ref].s = sectionHeaderStyle;
      } else if (
        aVal === 'Column Name' ||
        aVal === 'Access Level Name' ||
        aVal === 'Department Name'
      ) {
        ws[ref].s = tableHeaderStyle;
      } else if (aVal !== '' || (ws[XLSX.utils.encode_cell({ r, c: 2 })]?.v ?? '') !== '') {
        ws[ref].s = bodyCellStyle;
      }
    }
  }
}

// --- Template Builders ---

export function buildAssignTemplateWorkbook(
  employees: Employee[],
  defs: DefinitionCollection
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Data sheet
  const dataRows: any[][] = [
    [...ASSIGN_TEMPLATE_HEADERS],
    ...employees.map((emp) => [
      emp.id,
      emp.firstName || '',
      emp.lastName || '',
      emp.salaryIdentifier || '',
      emp.email || emp.userName || '',
      getEmployeeDepartmentNames(emp, defs),
      getEmployeeTypeName(emp, defs),
      '', // Access Level
      '', // All or Specific Departments
      '', // All Members
      '', // Only Primary Members
    ]),
  ];

  const wsData = XLSX.utils.aoa_to_sheet(dataRows);
  wsData['!cols'] = [
    { wch: 16 }, // Planday API ID
    { wch: 18 }, // First name
    { wch: 18 }, // Last name
    { wch: 18 }, // Salary Identifier
    { wch: 28 }, // Email
    { wch: 30 }, // Departments
    { wch: 18 }, // Employee Type
    { wch: 26 }, // Access Level
    { wch: 34 }, // All or Specific Departments
    { wch: 15 }, // All Members
    { wch: 22 }, // Only Primary Members
  ];
  wsData['!rows'] = [{ hpt: 28 }];

  // Style header and cells
  for (let c = 0; c < ASSIGN_TEMPLATE_HEADERS.length; c++) {
    const headerRef = XLSX.utils.encode_cell({ r: 0, c });
    if (wsData[headerRef]) {
      wsData[headerRef].s = c >= 7 ? styleAssignInputHeader : styleReadOnlyHeader;
    }
  }
  for (let r = 1; r < dataRows.length; r++) {
    for (let c = 0; c < ASSIGN_TEMPLATE_HEADERS.length; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (wsData[ref]) {
        wsData[ref].s =
          c >= 7
            ? {
                ...styleInputCellAssign,
                alignment: {
                  horizontal: c >= 9 ? 'center' : 'left',
                  vertical: 'center',
                },
              }
            : styleDataCell;
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, wsData, 'Access Levels');

  // Sheet 2: Instructions
  const importantNotes = [
    '• Do NOT edit the first 7 identification columns (grey headers).',
    '• Fill in ONLY the last 4 blue-highlighted columns to assign access levels.',
    '• Add 1 Access Level per row. To assign multiple access levels to the same employee, duplicate that employee\'s row and enter the second Access Level on the new row.',
    '• This tool ALWAYS adds or updates the listed access level without removing any other existing access levels.',
    '• In "All or Specific Departments", type "All" to grant access to all departments, OR enter exact department names separated by semicolon (;) or comma (,).',
    '• If you enter "All", leave "All Members" and "Only Primary Members" blank (they are not used for All departments).',
    '• If you enter specific departments, type "x" in ONLY ONE of "All Members" or "Only Primary Members".',
    '• Leave the last 4 columns blank for employees you do not want to update.',
  ].join('\n');

  const instRows: any[][] = [
    ['Planday Bulk Access Level Updater — Assign Access Levels Guide', '', ''],
    ['IMPORTANT NOTES', 'Read First', importantNotes],
    ['', '', ''],
    ['COLUMN GUIDE', '', ''],
    ['Column Name', 'Editable?', 'Instructions'],
    [COL_PLANDAY_API_ID, 'No', 'Unique Planday Employee ID. Used for identification — do not modify.'],
    [COL_FIRST_NAME, 'No', 'Employee first name (for identification & cross-check).'],
    [COL_LAST_NAME, 'No', 'Employee last name (for identification & cross-check).'],
    [COL_SALARY_ID, 'No', 'Employee Salary Identifier / Payroll ID.'],
    [COL_EMAIL, 'No', 'Employee email address.'],
    [COL_DEPARTMENTS, 'No', 'Employee\'s current Planday departments (reference only).'],
    [COL_EMPLOYEE_TYPE, 'No', 'Employee\'s current Employee Type (reference only).'],
    [COL_ACCESS_LEVEL, 'YES (Input)', 'Enter 1 exact Access Level name from the "AVAILABLE ACCESS LEVELS" list below. Duplicate the employee row to assign additional access levels.'],
    [COL_ALL_OR_SPECIFIC_DEPTS, 'YES (Input)', 'Enter "All" for all departments, OR specific department names separated by ";" or "," (see "AVAILABLE DEPARTMENTS" below).'],
    [COL_ALL_MEMBERS, 'YES (Input)', 'When specific departments are entered, type "x" here to manage ALL members of those departments. Leave blank if "Only Primary Members" has "x" or if "All" departments is selected.'],
    [COL_ONLY_PRIMARY_MEMBERS, 'YES (Input)', 'When specific departments are entered, type "x" here to manage ONLY primary department members. Leave blank if "All Members" has "x" or if "All" departments is selected.'],
    ['', '', ''],
    ['AVAILABLE ACCESS LEVELS', `Total: ${defs.securityGroups.length}`, 'Copy and paste the exact Access Level name into the "Access Level" column.'],
    ['Access Level Name', 'Assigned Staff', 'Notes'],
    ...defs.securityGroups.map((sg) => [
      sg.name,
      sg.employeeCount,
      'Use this exact name in the "Access Level" column',
    ]),
    ['', '', ''],
    ['AVAILABLE DEPARTMENTS', `Total: ${defs.departments.length}`, 'Copy and paste exact Department names (separated by ";" or ",") into "All or Specific Departments".'],
    ['Department Name', 'Department ID', 'Notes'],
    ...defs.departments.map((d) => [
      d.name,
      d.id,
      'Valid department name for "All or Specific Departments"',
    ]),
  ];

  const wsInst = XLSX.utils.aoa_to_sheet(instRows);
  wsInst['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  wsInst['!rows'] = [{ hpt: 28 }, { hpt: 135 }];
  applyInstructionSheetStyles(wsInst, instRows.length);

  XLSX.utils.book_append_sheet(wb, wsInst, 'Instructions');
  return wb;
}

export function buildRemoveTemplateWorkbook(
  employees: Employee[],
  membershipsByEmployee: Map<number, EmployeeSecurityGroupMembership[]>,
  defs: DefinitionCollection
): { workbook: XLSX.WorkBook; exportedRowCount: number; employeesWithRolesCount: number } {
  const wb = XLSX.utils.book_new();
  const deptMap = new Map(defs.departments.map((d) => [d.id, d.name]));

  const rows: any[][] = [[...REMOVE_TEMPLATE_HEADERS]];
  let employeesWithRolesCount = 0;

  for (const emp of employees) {
    const memberships = membershipsByEmployee.get(emp.id) || [];
    // Per user confirmation: hide employees without any assigned access levels
    if (memberships.length === 0) continue;
    employeesWithRolesCount++;

    const empDepts = getEmployeeDepartmentNames(emp, defs);
    const empType = getEmployeeTypeName(emp, defs);

    for (const mem of memberships) {
      let scopeDisplay = '';
      let allMembersCell = '';
      let onlyPrimaryCell = '';

      if (mem.allDepartments) {
        scopeDisplay = 'All';
      } else {
        const deptNames = (mem.departments || []).map(
          (d) => deptMap.get(d.id) || `Dept #${d.id}`
        );
        scopeDisplay = deptNames.join('; ');

        const hasPrimaryOnly = (mem.departments || []).some((d) => d.basedOnPrimary);
        const hasAllMembers = (mem.departments || []).some((d) => !d.basedOnPrimary);

        if (hasPrimaryOnly && !hasAllMembers) {
          onlyPrimaryCell = 'x';
        } else if (hasAllMembers && !hasPrimaryOnly) {
          allMembersCell = 'x';
        } else if (hasPrimaryOnly && hasAllMembers) {
          allMembersCell = 'x (Mixed)';
          onlyPrimaryCell = 'x (Mixed)';
        }
      }

      rows.push([
        emp.id,
        emp.firstName || '',
        emp.lastName || '',
        emp.salaryIdentifier || '',
        emp.email || emp.userName || '',
        empDepts,
        empType,
        '', // Remove Access Level (blank for user to type "x")
        mem.name,
        scopeDisplay,
        allMembersCell,
        onlyPrimaryCell,
      ]);
    }
  }

  const wsData = XLSX.utils.aoa_to_sheet(rows);
  wsData['!cols'] = [
    { wch: 16 }, // Planday API ID
    { wch: 18 }, // First name
    { wch: 18 }, // Last name
    { wch: 18 }, // Salary Identifier
    { wch: 28 }, // Email
    { wch: 30 }, // Departments
    { wch: 18 }, // Employee Type
    { wch: 20 }, // Remove Access Level
    { wch: 26 }, // Access Level
    { wch: 34 }, // All or Specific Departments
    { wch: 15 }, // All Members
    { wch: 22 }, // Only Primary Members
  ];
  wsData['!rows'] = [{ hpt: 28 }];

  for (let c = 0; c < REMOVE_TEMPLATE_HEADERS.length; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (wsData[ref]) {
      wsData[ref].s = c === 7 ? styleRemoveInputHeader : styleReadOnlyHeader;
    }
  }

  for (let r = 1; r < rows.length; r++) {
    for (let c = 0; c < REMOVE_TEMPLATE_HEADERS.length; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (wsData[ref]) {
        wsData[ref].s =
          c === 7
            ? styleInputCellRemove
            : {
                ...styleDataCell,
                alignment: {
                  horizontal: c >= 10 ? 'center' : 'left',
                  vertical: 'center',
                },
              };
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, wsData, 'Remove Access Levels');

  const importantNotes = [
    '• Each row represents ONE Access Level currently assigned to an employee.',
    '• Employees who do not have any Access Levels assigned are omitted from this sheet.',
    '• To REMOVE an access level from an employee, type "x" in the red-highlighted "Remove Access Level" column on that row.',
    '• Leave "Remove Access Level" blank to KEEP that access level unchanged.',
    '• Do NOT edit the other pre-filled columns.',
  ].join('\n');

  const instRows: any[][] = [
    ['Planday Bulk Access Level Updater — Remove Access Levels Guide', '', ''],
    ['IMPORTANT NOTES', 'Read First', importantNotes],
    ['', '', ''],
    ['COLUMN GUIDE', '', ''],
    ['Column Name', 'Editable?', 'Instructions'],
    [COL_PLANDAY_API_ID, 'No', 'Unique Planday Employee ID. Do not modify.'],
    [COL_FIRST_NAME, 'No', 'Employee first name.'],
    [COL_LAST_NAME, 'No', 'Employee last name.'],
    [COL_SALARY_ID, 'No', 'Employee Salary Identifier / Payroll ID.'],
    [COL_EMAIL, 'No', 'Employee email address.'],
    [COL_DEPARTMENTS, 'No', 'Employee\'s Planday departments (reference only).'],
    [COL_EMPLOYEE_TYPE, 'No', 'Employee Type (reference only).'],
    [COL_REMOVE_ACCESS_LEVEL, 'YES (Input)', 'Type "x" to REMOVE the access level listed on this row. Leave blank to keep it.'],
    [COL_ACCESS_LEVEL, 'No', 'Currently assigned Access Level name.'],
    [COL_ALL_OR_SPECIFIC_DEPTS, 'No', 'Current department scope assigned to this access level.'],
    [COL_ALL_MEMBERS, 'No', 'Marked with "x" if this role currently applies to all members of the listed departments.'],
    [COL_ONLY_PRIMARY_MEMBERS, 'No', 'Marked with "x" if this role currently applies only to primary department members.'],
    ['', '', ''],
    ['AVAILABLE ACCESS LEVELS', `Total: ${defs.securityGroups.length}`, 'Portal security groups for reference.'],
    ['Access Level Name', 'Assigned Staff', 'Notes'],
    ...defs.securityGroups.map((sg) => [sg.name, sg.employeeCount, 'Portal Access Level']),
  ];

  const wsInst = XLSX.utils.aoa_to_sheet(instRows);
  wsInst['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  wsInst['!rows'] = [{ hpt: 28 }, { hpt: 105 }];
  applyInstructionSheetStyles(wsInst, instRows.length);

  XLSX.utils.book_append_sheet(wb, wsInst, 'Instructions');

  return {
    workbook: wb,
    exportedRowCount: rows.length - 1,
    employeesWithRolesCount,
  };
}

// --- Excel File Parsing ---

export interface ParsedExcelFile {
  rows: Record<string, any>[];
  headers: string[];
  skippedHiddenRowsCount: number;
  detectedTemplateMode: OperationMode | null;
  sheetName: string;
}

export async function parseUploadedExcel(file: File): Promise<ParsedExcelFile> {
  const arrayBuffer = await file.arrayBuffer();
  const wb = XLSX.read(arrayBuffer, { type: 'array' });

  // Always read data from the first sheet only
  const firstSheetName = wb.SheetNames[0];
  const ws = firstSheetName ? wb.Sheets[firstSheetName] : undefined;

  if (!ws) {
    return {
      rows: [],
      headers: [],
      skippedHiddenRowsCount: 0,
      detectedTemplateMode: null,
      sheetName: firstSheetName || '',
    };
  }

  // Determine the full worksheet bounds from both !ref and actual populated cell keys
  // so no columns or rows are ever missed even if !ref is stale or narrow.
  let minR = Number.POSITIVE_INFINITY;
  let maxR = -1;
  let minC = Number.POSITIVE_INFINITY;
  let maxC = -1;

  if (ws['!ref']) {
    const refRange = XLSX.utils.decode_range(ws['!ref']);
    minR = refRange.s.r;
    maxR = refRange.e.r;
    minC = refRange.s.c;
    maxC = refRange.e.c;
  }

  for (const key of Object.keys(ws)) {
    if (key.startsWith('!')) continue;
    const cell = ws[key];
    if (!cell || (cell.v === undefined && cell.w === undefined)) continue;
    try {
      const addr = XLSX.utils.decode_cell(key);
      if (addr.r < minR) minR = addr.r;
      if (addr.r > maxR) maxR = addr.r;
      if (addr.c < minC) minC = addr.c;
      if (addr.c > maxC) maxC = addr.c;
    } catch {
      // Ignore non-cell keys
    }
  }

  if (maxR < 0 || maxC < 0 || !isFinite(minR) || !isFinite(minC)) {
    return {
      rows: [],
      headers: [],
      skippedHiddenRowsCount: 0,
      detectedTemplateMode: null,
      sheetName: firstSheetName,
    };
  }

  const rowsMeta = ws['!rows'] || [];

  const getCellHeaderText = (cell: any): string => {
    if (!cell) return '';
    const vText = cell.v !== undefined && cell.v !== null ? cleanCellString(cell.v) : '';
    if (vText) return vText;
    return cell.w !== undefined && cell.w !== null ? cleanCellString(cell.w) : '';
  };

  // Find the first non-empty visible row to use as the header row
  let headerRowIdx = -1;
  for (let r = minR; r <= maxR; r++) {
    if (rowsMeta[r]?.hidden) continue;
    for (let c = minC; c <= maxC; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (getCellHeaderText(cell) !== '') {
        headerRowIdx = r;
        break;
      }
    }
    if (headerRowIdx !== -1) break;
  }

  if (headerRowIdx === -1) {
    return {
      rows: [],
      headers: [],
      skippedHiddenRowsCount: 0,
      detectedTemplateMode: null,
      sheetName: firstSheetName,
    };
  }

  const headers: string[] = [];
  const headerColIndices: number[] = [];

  for (let c = minC; c <= maxC; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: headerRowIdx, c })];
    const text = getCellHeaderText(cell);
    if (text) {
      // Deduplicate identical headers cleanly
      let uniqueHeader = text;
      let suffix = 2;
      while (headers.includes(uniqueHeader)) {
        uniqueHeader = `${text} (${suffix++})`;
      }
      headers.push(uniqueHeader);
      headerColIndices.push(c);
    }
  }

  const rows: Record<string, any>[] = [];
  let skippedHiddenRowsCount = 0;

  for (let r = headerRowIdx + 1; r <= maxR; r++) {
    const rowObj: Record<string, any> = {};
    const rawObj: Record<string, string> = {};
    let hasAnyValue = false;

    for (let i = 0; i < headers.length; i++) {
      const c = headerColIndices[i];
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      const val = cell ? (cell.w !== undefined && typeof cell.v === 'string' ? cell.v : cell.v) : '';
      const rawStr = val === undefined || val === null ? '' : String(val);
      const cleaned = cleanCellString(val);
      rowObj[headers[i]] = cleaned;
      rawObj[headers[i]] = rawStr;
      if (cleaned !== '') hasAnyValue = true;
    }

    if (!hasAnyValue) continue;

    if (rowsMeta[r]?.hidden) {
      skippedHiddenRowsCount++;
      continue;
    }

    rowObj.__originalRowNumber__ = r + 1; // 1-indexed Excel row number
    rowObj.__raw__ = rawObj;
    rows.push(rowObj);
  }

  // Detect if this is an official app template
  const normHeaders = new Set(headers.map((h) => normalizeText(h)));
  const hasApiId = normHeaders.has(normalizeText(COL_PLANDAY_API_ID));
  const hasAccessLevel = normHeaders.has(normalizeText(COL_ACCESS_LEVEL));
  const hasRemoveCol = normHeaders.has(normalizeText(COL_REMOVE_ACCESS_LEVEL));
  const hasScopeCol = normHeaders.has(normalizeText(COL_ALL_OR_SPECIFIC_DEPTS));

  let detectedTemplateMode: OperationMode | null = null;
  if (hasApiId && hasAccessLevel && hasRemoveCol) {
    detectedTemplateMode = 'remove';
  } else if (hasApiId && hasAccessLevel && hasScopeCol) {
    detectedTemplateMode = 'assign';
  }

  return {
    rows,
    headers,
    skippedHiddenRowsCount,
    detectedTemplateMode,
    sheetName: firstSheetName,
  };
}

// --- Fuzzy Value Mapping Engine (Access Levels & Departments) ---

export const ALL_DEPARTMENTS_SENTINEL = '__ALL__';

export interface ValueMappingEntry {
  rawValue: string;
  hasOuterSpaces: boolean;
  rowCount: number;
  sampleRows: number[];
  suggestedValue: string; // Official Planday name, ALL_DEPARTMENTS_SENTINEL, or ''
  matchType: 'exact' | 'auto' | 'none';
  reason: string;
  confidence: number;
}

export interface ValueMappingAnalysis {
  accessLevelEntries: ValueMappingEntry[];
  departmentEntries: ValueMappingEntry[];
  hasNonExactAccessLevels: boolean;
  hasNonExactDepartments: boolean;
  needsReview: boolean;
}

const damerauLevenshtein = (aStr: string, bStr: string): number => {
  const a = Array.from(aStr);
  const b = Array.from(bStr);
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
};

const stripPunctuation = (s: string): string =>
  normalizeText(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const expandCommonAbbreviations = (s: string): string => {
  const map: Record<string, string> = {
    mgr: 'manager',
    mngr: 'manager',
    mgmt: 'management',
    adm: 'admin',
    admn: 'admin',
    dept: 'department',
    depts: 'departments',
    dep: 'department',
    acc: 'accountant',
    acct: 'accountant',
    sched: 'schedule',
    sup: 'supervisor',
    emp: 'employee',
  };
  return stripPunctuation(s)
    .split(' ')
    .map((tok) => map[tok] || tok)
    .join(' ');
};

export function findBestFuzzyCandidate(
  rawInput: string,
  candidates: string[],
  allowAllDepartmentsSentinel = false
): {
  suggestedValue: string;
  matchType: 'exact' | 'auto' | 'none';
  reason: string;
  confidence: number;
} {
  const hasOuterSpaces = rawInput !== rawInput.trim();
  const trimmed = cleanCellString(rawInput);

  if (!trimmed) {
    return { suggestedValue: '', matchType: 'none', reason: 'Empty value', confidence: 0 };
  }

  // Special handling for "All" in department scope
  if (allowAllDepartmentsSentinel) {
    if (rawInput === 'All') {
      return {
        suggestedValue: ALL_DEPARTMENTS_SENTINEL,
        matchType: 'exact',
        reason: 'Exact match',
        confidence: 1,
      };
    }
    const normTrimmed = stripPunctuation(trimmed);
    const allSynonyms = [
      'all',
      'all departments',
      'all department',
      'all dept',
      'all depts',
      'every department',
      'all locations',
      'alle',
      'alle afdelinger',
      'alla avdelningar',
      'alle abteilungen',
    ];
    if (allSynonyms.includes(normTrimmed)) {
      return {
        suggestedValue: ALL_DEPARTMENTS_SENTINEL,
        matchType: 'auto',
        reason:
          trimmed.toLowerCase() === 'all'
            ? hasOuterSpaces
              ? 'Leading/trailing spaces or capitalization'
              : 'Capitalization difference'
            : 'Matched to "All" departments',
        confidence: 0.99,
      };
    }
    // Check close typo for "All" or "All departments"
    if (
      damerauLevenshtein(normTrimmed, 'all departments') <= 2 ||
      (normTrimmed.length >= 3 && damerauLevenshtein(normTrimmed, 'all') === 1 && ['al', 'alll', 'aal'].includes(normTrimmed))
    ) {
      return {
        suggestedValue: ALL_DEPARTMENTS_SENTINEL,
        matchType: 'auto',
        reason: 'Likely misspelling of "All"',
        confidence: 0.88,
      };
    }
  }

  // 1. Exact character-for-character match
  const exact = candidates.find((c) => c === rawInput);
  if (exact) {
    return { suggestedValue: exact, matchType: 'exact', reason: 'Exact match', confidence: 1 };
  }

  // 2. Leading/trailing or extra whitespace match (exact same letters & casing once trimmed/collapsed)
  const collapsedRaw = rawInput.replace(/\s+/g, ' ').trim();
  const spaceMatch = candidates.find((c) => c.replace(/\s+/g, ' ').trim() === collapsedRaw);
  if (spaceMatch) {
    return {
      suggestedValue: spaceMatch,
      matchType: 'auto',
      reason: hasOuterSpaces ? 'Leading/trailing spaces' : 'Extra internal spaces',
      confidence: 0.99,
    };
  }

  // 3. Case / diacritic / unicode normalization match
  const normInput = normalizeText(trimmed);
  const caseMatch = candidates.find((c) => normalizeText(c) === normInput);
  if (caseMatch) {
    return {
      suggestedValue: caseMatch,
      matchType: 'auto',
      reason: hasOuterSpaces
        ? 'Leading/trailing spaces & capitalization'
        : 'Capitalization / accent difference',
      confidence: 0.98,
    };
  }

  // 4. Punctuation / hyphen / spacing stripped match
  const punctInput = stripPunctuation(trimmed);
  const punctMatch = candidates.find((c) => stripPunctuation(c) === punctInput);
  if (punctMatch) {
    return {
      suggestedValue: punctMatch,
      matchType: 'auto',
      reason: 'Punctuation / spacing difference',
      confidence: 0.96,
    };
  }

  // 5. Abbreviation-expanded exact match (e.g. "HR mgr" -> "HR manager")
  const expandedInput = expandCommonAbbreviations(trimmed);
  const abbrMatch = candidates.find((c) => expandCommonAbbreviations(c) === expandedInput);
  if (abbrMatch) {
    return {
      suggestedValue: abbrMatch,
      matchType: 'auto',
      reason: 'Abbreviation / shorthand match',
      confidence: 0.94,
    };
  }

  // 6. Fuzzy similarity (Damerau-Levenshtein + token-level matching for misspellings)
  let bestCandidate = '';
  let bestScore = 0;

  const inputNoSpace = expandedInput.replace(/ /g, '');
  const inputTokens = expandedInput.split(' ').filter(Boolean);

  for (const cand of candidates) {
    const expandedCand = expandCommonAbbreviations(cand);
    const candNoSpace = expandedCand.replace(/ /g, '');
    const candTokens = expandedCand.split(' ').filter(Boolean);

    const maxLen = Math.max(expandedInput.length, expandedCand.length);
    const charSim =
      maxLen > 0 ? 1 - damerauLevenshtein(expandedInput, expandedCand) / maxLen : 0;

    const maxNoSpace = Math.max(inputNoSpace.length, candNoSpace.length);
    const noSpaceSim =
      maxNoSpace > 0 ? 1 - damerauLevenshtein(inputNoSpace, candNoSpace) / maxNoSpace : 0;

    // Bidirectional token similarity (handles word order swaps and per-word typos)
    let tokenSim = 0;
    if (inputTokens.length > 0 && candTokens.length > 0) {
      const forward =
        inputTokens.reduce((sum, t1) => {
          let bestT = 0;
          for (const t2 of candTokens) {
            const d = damerauLevenshtein(t1, t2);
            const s = 1 - d / Math.max(t1.length, t2.length);
            if (s > bestT) bestT = s;
          }
          return sum + bestT;
        }, 0) / inputTokens.length;

      const backward =
        candTokens.reduce((sum, t2) => {
          let bestT = 0;
          for (const t1 of inputTokens) {
            const d = damerauLevenshtein(t1, t2);
            const s = 1 - d / Math.max(t1.length, t2.length);
            if (s > bestT) bestT = s;
          }
          return sum + bestT;
        }, 0) / candTokens.length;

      tokenSim = (forward + backward) / 2;
    }

    // Small containment boost when input is a substantial prefix/substring of candidate
    let containBonus = 0;
    if (
      inputNoSpace.length >= 4 &&
      (candNoSpace.includes(inputNoSpace) || inputNoSpace.includes(candNoSpace))
    ) {
      const ratio =
        Math.min(inputNoSpace.length, candNoSpace.length) /
        Math.max(inputNoSpace.length, candNoSpace.length);
      containBonus = ratio * 0.82;
    }

    const combined = Math.max(charSim, noSpaceSim * 0.98, tokenSim * 0.95, containBonus);
    if (combined > bestScore) {
      bestScore = combined;
      bestCandidate = cand;
    }
  }

  if (bestCandidate && bestScore >= 0.62) {
    return {
      suggestedValue: bestCandidate,
      matchType: 'auto',
      reason: hasOuterSpaces
        ? 'Leading/trailing spaces & likely misspelling'
        : 'Likely misspelling / similar name',
      confidence: Number(bestScore.toFixed(2)),
    };
  }

  return {
    suggestedValue: '',
    matchType: 'none',
    reason: 'No close match found in Planday',
    confidence: Number(bestScore.toFixed(2)),
  };
}

export function splitRawDepartmentTokens(rawCell: string): string[] {
  if (!rawCell || !rawCell.trim()) return [];
  const parts = rawCell.split(/[;,]/);
  if (parts.length === 1) {
    // Preserve exact leading/trailing spaces on single value so trailing space check works
    return [parts[0]];
  }
  return parts
    .map((part, idx) => {
      // Strip a single standard separator space right after semicolon/comma (e.g. "Dept A; Dept B")
      const normalizedSep = idx > 0 && part.startsWith(' ') ? part.slice(1) : part;
      return normalizedSep;
    })
    .filter((p) => p.trim() !== '');
}

export function analyzeUploadedValuesForMapping(
  rows: Record<string, any>[],
  empMap: Map<number, number | null>,
  colMap: {
    accessLevelCol: string;
    departmentsScopeCol: string;
    removeFlagCol: string;
  },
  mode: OperationMode,
  defs: DefinitionCollection
): ValueMappingAnalysis {
  const sgNames = defs.securityGroups.map((sg) => sg.name);
  const deptNames = defs.departments.map((d) => d.name);

  const accessLevelStats = new Map<string, { count: number; sampleRows: number[] }>();
  const deptStats = new Map<string, { count: number; sampleRows: number[] }>();

  rows.forEach((row, idx) => {
    // Only inspect rows mapped to an employee
    if (!empMap.get(idx)) return;
    const rowNum = Number(row.__originalRowNumber__ || idx + 2);
    const rawMap: Record<string, string> = row.__raw__ || {};

    if (mode === 'remove' && colMap.removeFlagCol) {
      if (!isMarkedX(row[colMap.removeFlagCol])) return;
    }

    if (colMap.accessLevelCol) {
      const rawAL =
        rawMap[colMap.accessLevelCol] !== undefined
          ? rawMap[colMap.accessLevelCol]
          : String(row[colMap.accessLevelCol] ?? '');
      if (rawAL.trim() !== '') {
        const entry = accessLevelStats.get(rawAL) || { count: 0, sampleRows: [] };
        entry.count++;
        if (entry.sampleRows.length < 4) entry.sampleRows.push(rowNum);
        accessLevelStats.set(rawAL, entry);
      }
    }

    if (mode === 'assign' && colMap.departmentsScopeCol) {
      const rawScope =
        rawMap[colMap.departmentsScopeCol] !== undefined
          ? rawMap[colMap.departmentsScopeCol]
          : String(row[colMap.departmentsScopeCol] ?? '');
      if (rawScope.trim() !== '') {
        const tokens = splitRawDepartmentTokens(rawScope);
        for (const tok of tokens) {
          const entry = deptStats.get(tok) || { count: 0, sampleRows: [] };
          entry.count++;
          if (entry.sampleRows.length < 4) entry.sampleRows.push(rowNum);
          deptStats.set(tok, entry);
        }
      }
    }
  });

  const buildEntries = (
    statsMap: Map<string, { count: number; sampleRows: number[] }>,
    candidates: string[],
    allowAllSentinel: boolean
  ): ValueMappingEntry[] => {
    const entries: ValueMappingEntry[] = [];
    statsMap.forEach((stat, rawValue) => {
      const match = findBestFuzzyCandidate(rawValue, candidates, allowAllSentinel);
      entries.push({
        rawValue,
        hasOuterSpaces: rawValue !== rawValue.trim(),
        rowCount: stat.count,
        sampleRows: stat.sampleRows,
        suggestedValue: match.suggestedValue,
        matchType: match.matchType,
        reason: match.reason,
        confidence: match.confidence,
      });
    });

    // Sort: unmapped first, then auto-suggested, then exact matches
    const order = { none: 0, auto: 1, exact: 2 };
    return entries.sort(
      (a, b) => order[a.matchType] - order[b.matchType] || a.rawValue.localeCompare(b.rawValue)
    );
  };

  const accessLevelEntries = buildEntries(accessLevelStats, sgNames, false);
  const departmentEntries =
    mode === 'assign' ? buildEntries(deptStats, deptNames, true) : [];

  const hasNonExactAccessLevels = accessLevelEntries.some((e) => e.matchType !== 'exact');
  const hasNonExactDepartments = departmentEntries.some((e) => e.matchType !== 'exact');

  return {
    accessLevelEntries,
    departmentEntries,
    hasNonExactAccessLevels,
    hasNonExactDepartments,
    needsReview: hasNonExactAccessLevels || hasNonExactDepartments,
  };
}

// --- Row Validation & Normalization ---

export function validateSingleReviewRow(
  row: Omit<
    AccessLevelReviewRow,
    | 'roleId'
    | 'manageAllDepartments'
    | 'resolvedDepartmentIds'
    | 'resolvedDepartmentNames'
    | 'unknownDepartments'
    | 'isBlankAction'
    | 'validationErrors'
    | 'warnings'
  >,
  defs: DefinitionCollection
): AccessLevelReviewRow {
  const securityGroupByNorm = new Map(
    defs.securityGroups.map((sg) => [normalizeText(sg.name), sg])
  );
  const deptByNorm = new Map(
    defs.departments.map((d) => [normalizeText(d.name), d])
  );

  const errors: string[] = [];
  const warnings: string[] = [];

  const trimmedRole = cleanCellString(row.accessLevelName);
  const trimmedScope = cleanCellString(row.departmentsInput);

  const matchedRole = trimmedRole
    ? securityGroupByNorm.get(normalizeText(trimmedRole)) || null
    : null;

  let manageAllDepartments = false;
  const resolvedDepartmentIds: number[] = [];
  const resolvedDepartmentNames: string[] = [];
  const unknownDepartments: string[] = [];

  const isBlankAction =
    row.mode === 'assign'
      ? !trimmedRole && !trimmedScope && !row.allMembers && !row.onlyPrimaryMembers
      : !row.removeMarked;

  if (!isBlankAction) {
    if (!trimmedRole) {
      errors.push('Access Level is required.');
    } else if (!matchedRole) {
      errors.push(`Access Level "${trimmedRole}" does not exist in Planday.`);
    }

    if (row.mode === 'assign') {
      if (!trimmedScope) {
        errors.push('Enter "All" or at least one Department name.');
      } else if (normalizeText(trimmedScope) === 'all') {
        manageAllDepartments = true;
      } else {
        manageAllDepartments = false;
        const rawTokens = trimmedScope
          .split(/[;,]/)
          .map((t) => cleanCellString(t))
          .filter(Boolean);

        const seenIds = new Set<number>();
        for (const token of rawTokens) {
          const dept = deptByNorm.get(normalizeText(token));
          if (dept) {
            if (!seenIds.has(dept.id)) {
              seenIds.add(dept.id);
              resolvedDepartmentIds.push(dept.id);
              resolvedDepartmentNames.push(dept.name);
            }
          } else {
            unknownDepartments.push(token);
          }
        }

        if (unknownDepartments.length > 0) {
          errors.push(
            `Unknown department(s): ${unknownDepartments.join(', ')}.`
          );
        } else if (resolvedDepartmentIds.length === 0) {
          errors.push('Enter "All" or at least one valid Department name.');
        }

        // Only check All Members vs Only Primary Members when specific departments are chosen
        if (row.allMembers && row.onlyPrimaryMembers) {
          errors.push(
            'Select only ONE of "All Members" or "Only Primary Members" (not both).'
          );
        } else if (!row.allMembers && !row.onlyPrimaryMembers) {
          errors.push(
            'Mark either "All Members" or "Only Primary Members" with "x" for specific departments.'
          );
        }
      }
    } else {
      // Remove mode: informational scope parsing (not blocking)
      if (normalizeText(trimmedScope) === 'all') {
        manageAllDepartments = true;
      } else if (trimmedScope) {
        const rawTokens = trimmedScope
          .split(/[;,]/)
          .map((t) => cleanCellString(t))
          .filter(Boolean);
        const seenIds = new Set<number>();
        for (const token of rawTokens) {
          const dept = deptByNorm.get(normalizeText(token));
          if (dept) {
            if (!seenIds.has(dept.id)) {
              seenIds.add(dept.id);
              resolvedDepartmentIds.push(dept.id);
              resolvedDepartmentNames.push(dept.name);
            }
          } else {
            unknownDepartments.push(token);
          }
        }
      }
    }
  }

  return {
    ...row,
    accessLevelName: matchedRole ? matchedRole.name : trimmedRole,
    departmentsInput: row.departmentsInput ?? '',
    roleId: matchedRole ? matchedRole.id : null,
    manageAllDepartments,
    resolvedDepartmentIds,
    resolvedDepartmentNames,
    unknownDepartments,
    isBlankAction,
    validationErrors: errors,
    warnings,
  };
}

export function revalidateAllReviewRows(
  rows: AccessLevelReviewRow[],
  defs: DefinitionCollection
): AccessLevelReviewRow[] {
  const validated = rows.map((r) => validateSingleReviewRow(r, defs));

  // Detect duplicate (employeeId, roleId) among included actionable rows
  const seenKeys = new Map<string, number[]>();
  validated.forEach((r, idx) => {
    if (!r.included || r.isBlankAction || r.roleId === null) return;
    const key = `${r.employeeId}::${r.roleId}`;
    const list = seenKeys.get(key) || [];
    list.push(idx);
    seenKeys.set(key, list);
  });

  seenKeys.forEach((indices) => {
    if (indices.length > 1) {
      indices.forEach((idx) => {
        validated[idx] = {
          ...validated[idx],
          warnings: [
            ...validated[idx].warnings,
            validated[idx].mode === 'assign'
              ? 'Duplicate employee + access level row in file; later row will overwrite the earlier row\'s department scope.'
              : 'Duplicate removal row for the same employee + access level (will be deduplicated automatically).',
          ],
        };
      });
    }
  });

  return validated;
}

// --- Detailed Results Export ---

export function exportResultsToExcel(
  results: EmployeeExecutionResult[],
  skippedUnmapped: SkippedUnmappedEmployee[],
  mode: OperationMode,
  portalName: string | null
) {
  const wb = XLSX.utils.book_new();

  const headers = [
    'Planday API ID',
    'Employee Name',
    'Email',
    'Salary Identifier',
    'Action',
    'Access Level',
    'Department Scope',
    'Status',
    'Details',
  ];

  const rows: any[][] = [headers];

  for (const res of results) {
    if (res.outcomes.length === 0) {
      rows.push([
        res.employeeId,
        res.employeeName,
        res.email,
        res.salaryIdentifier,
        mode === 'assign' ? 'Assign' : 'Remove',
        '-',
        '-',
        res.status === 'no_updates' ? 'No updates' : res.status,
        res.status === 'no_updates'
          ? 'No changes selected for this employee'
          : res.status === 'aborted'
          ? 'Aborted before execution'
          : '-',
      ]);
      continue;
    }

    for (const outcome of res.outcomes) {
      rows.push([
        res.employeeId,
        res.employeeName,
        res.email,
        res.salaryIdentifier,
        outcome.action === 'assign' ? 'Assign' : 'Remove',
        outcome.roleName,
        outcome.scopeSummary,
        outcome.success ? 'Success' : 'Failed',
        outcome.message,
      ]);
    }
  }

  for (const unmapped of skippedUnmapped) {
    rows.push([
      '-',
      unmapped.employeeName,
      '',
      unmapped.identifier || '',
      mode === 'assign' ? 'Assign' : 'Remove',
      '-',
      '-',
      'Excluded (Unmapped)',
      `Row #${unmapped.rowNumber}: ${unmapped.reason}`,
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 28 },
    { wch: 18 },
    { wch: 12 },
    { wch: 26 },
    { wch: 34 },
    { wch: 18 },
    { wch: 48 },
  ];
  ws['!rows'] = [{ hpt: 26 }];

  for (let c = 0; c < headers.length; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[ref]) ws[ref].s = styleReadOnlyHeader;
  }

  for (let r = 1; r < rows.length; r++) {
    const statusVal = String(rows[r][7] || '');
    for (let c = 0; c < headers.length; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      if (c === 7) {
        ws[ref].s = {
          ...styleDataCell,
          font: {
            bold: true,
            sz: 10,
            name: 'Calibri',
            color: {
              rgb:
                statusVal === 'Success'
                  ? '166534'
                  : statusVal === 'Failed'
                  ? '991B1B'
                  : '4B5563',
            },
          },
          fill: {
            fgColor: {
              rgb:
                statusVal === 'Success'
                  ? 'DCFCE7'
                  : statusVal === 'Failed'
                  ? 'FEE2E2'
                  : 'F3F4F6',
            },
          },
        };
      } else {
        ws[ref].s = styleDataCell;
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Update Results');
  XLSX.writeFile(
    wb,
    getExportFileName(
      portalName,
      mode === 'assign' ? 'Access_Levels_Assign_Results' : 'Access_Levels_Remove_Results'
    )
  );
}
