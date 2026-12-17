export interface PlandayApiCredentials {
  clientId: string;
  refreshToken: string;
}

export type OperationMode = 'assign' | 'remove';

export interface IdName {
  id: number;
  name: string;
}

export interface Department extends IdName {}
export interface EmployeeGroup extends IdName {}
export interface EmployeeType extends IdName {}

export interface SecurityGroup {
  id: number;
  name: string;
  employeeCount: number;
}

export interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  email?: string;
  userName?: string;
  departments?: number[];
  departmentIds?: number[];
  primaryDepartmentId?: number | null;
  employeeGroups?: number[];
  employeeGroupIds?: number[];
  salaryIdentifier?: string | null;
  employeeTypeId?: number | null;
}

export interface SecurityGroupDepartmentScope {
  id: number;
  basedOnPrimary: boolean;
}

export interface EmployeeSecurityGroupMembership {
  id: number;
  name: string;
  allDepartments: boolean;
  departments: SecurityGroupDepartmentScope[];
}

export interface AssignSecurityGroupPayload {
  userId: number;
  roleId: number;
  manageAllDepartments: boolean;
  departments: SecurityGroupDepartmentScope[];
}

export interface RemoveSecurityGroupPayload {
  userId: number;
  roleIds: number[];
}

export interface DefinitionCollection {
  departments: Department[];
  employeeGroups: EmployeeGroup[];
  employeeTypes: EmployeeType[];
  securityGroups: SecurityGroup[];
}

export interface DiscrepancyItem {
  rowIndex: number;
  rowNumber: number;
  idValue: string;
  idField: string;
  idMethod: 'ID' | 'API_ID' | 'USERNAME';
  expectedEmployeeId?: number;
  expectedName: string;
  uploadedName: string;
  isSharedSalaryId?: boolean;
  sharedCandidates?: { id: number; name: string }[];
}

export interface SharedSalaryIdGroup {
  salaryId: string;
  employees: Employee[];
}

export interface SharedSalaryIdState {
  detected: boolean;
  sharedGroups: SharedSalaryIdGroup[];
  smartMatchedRowIndices: Set<number>;
  unresolvedRowIndices: Set<number>;
  salaryIdColumn?: string;
}

export interface SkippedUnmappedEmployee {
  rowIndex: number;
  rowNumber: number;
  employeeName: string;
  identifier?: string;
  rowData: Record<string, any>;
  reason: string;
}

export interface AccessLevelReviewRow {
  rowId: string;
  rowNumber: number;
  employeeId: number;
  employeeName: string;
  firstName: string;
  lastName: string;
  email: string;
  salaryIdentifier: string;
  employeeDepartmentsDisplay: string;
  employeeTypeDisplay: string;
  mode: OperationMode;
  // Editable fields
  accessLevelName: string;
  departmentsInput: string; // "All" or semicolon/comma-separated department names
  allMembers: boolean;
  onlyPrimaryMembers: boolean;
  removeMarked: boolean; // Used in 'remove' mode
  included: boolean; // User can uncheck a row in review table to exclude it
  // Derived / validated values
  roleId: number | null;
  manageAllDepartments: boolean;
  resolvedDepartmentIds: number[];
  resolvedDepartmentNames: string[];
  unknownDepartments: string[];
  isBlankAction: boolean; // Assign: no access level entered; Remove: removeMarked is false
  validationErrors: string[];
  warnings: string[];
}

export interface RoleExecutionOutcome {
  rowId: string;
  rowNumber: number;
  roleId: number;
  roleName: string;
  action: 'assign' | 'remove';
  scopeSummary: string;
  success: boolean;
  message: string;
}

export interface EmployeeExecutionResult {
  employeeId: number;
  employeeName: string;
  email: string;
  salaryIdentifier: string;
  status: 'success' | 'partial' | 'error' | 'no_updates' | 'aborted';
  outcomes: RoleExecutionOutcome[];
}
