export type Role = "ADMIN" | "HR" | "VIEWER";
export type PayrollStatus = "DRAFT" | "FINALIZED";
export type EmployeeStatus = "ACTIVE" | "INACTIVE" | "TERMINATED";
export type CustomItemType = "earning" | "deduction";
export type CustomItemFrequency = "fixed" | "one-time" | "percentage";

export interface CustomPayItem {
  id: string;
  name: string;
  type: CustomItemType;
  frequency: CustomItemFrequency;
  amount: number; // RM value for fixed/one-time, percentage (e.g. 5 = 5%) for percentage
  affectsStatutory: boolean;
  active: boolean;
}

export interface Company {
  id: string;
  name: string;
  registrationNumber: string;
  address: string;
  logoUrl?: string;
  createdAt: string;
}

export interface User {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface Employee {
  id: string;
  companyId: string;
  email?: string;
  name: string;
  icNumber: string;
  position: string;
  taxNumber: string;
  epfNumber: string;
  socsoNumber: string;
  eisNumber: string;
  basicSalary: number;
  allowances: number;
  dateJoined: string;
  status: EmployeeStatus;
  deleted?: boolean;
  isForeignWorker?: boolean;
  isPermanentResident?: boolean;
  dateOfBirth?: string;
  skbbkOptedOut?: boolean;
  customPayItems?: CustomPayItem[];
  employeeNo?: string;
  department?: string;
  bankName?: string;
  bankAccount?: string;
  createdAt: string;
}

export interface StatutoryConfig {
  companyId: string;
  epfEmployeeRate: number;
  epfEmployerRate: number;
  epfEmployerRateAbove5k: number;
  pcbEnabled: boolean;
  // Attendance-based overtime (optional, configured per company). Kept on this
  // object because payroll runs read statutory + overtime config together.
  attendanceOvertimeEnabled?: boolean;
  overtimeHoursThreshold?: number;
  overtimeRateMultiplier?: number;
}

export interface PerkesoWageBand {
  maxWage: number;
  socsoEmployee: number;
  socsoEmployer: number;
  socsoEmployerFrom60: number;
  skbbkEmployee: number;
  eisEachSide: number;
}

export interface PayrollPeriod {
  month: number;
  year: number;
}

export interface PayrollRun {
  id: string;
  companyId: string;
  month: number;
  year: number;
  status: PayrollStatus;
  createdAt: string;
}

export interface PayslipEarnings {
  basicSalary: number;
  allowances: number;
  overtime: number;
  bonus: number;
  commissions: number;
  customEarnings?: { name: string; amount: number }[];
}

export interface PayslipDeductions {
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  skbbkEmployee?: number;
  pcb: number;
  customDeductions?: { name: string; amount: number }[];
}

export interface PayslipEmployerContributions {
  epfEmployer: number;
  socsoEmployer: number;
  eisEmployer: number;
}

export type PayslipEmployeeDetails = Partial<
  Pick<
    Employee,
    | "name" | "icNumber" | "position" | "employeeNo" | "department"
    | "taxNumber" | "epfNumber" | "socsoNumber" | "eisNumber" | "bankName" | "bankAccount"
  >
>;

export interface Payslip {
  id: string;
  payrollRunId: string;
  employeeId: string;
  employee?: Employee;
  finalizedEmployeeDetails?: PayslipEmployeeDetails;
  earnings: PayslipEarnings;
  deductions: PayslipDeductions;
  employerContributions: PayslipEmployerContributions;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  createdAt: string;
}
