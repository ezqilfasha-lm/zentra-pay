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
  /** Soft-delete flag; deleted employees are hidden from UI and treated as former staff in payroll history. */
  deleted?: boolean;
  customPayItems?: CustomPayItem[];
  createdAt: string;
}

export interface StatutoryConfig {
  companyId: string;
  epfEmployeeRate: number;
  epfEmployerRate: number;
  epfEmployerRateAbove5k: number;
  eisEmployeeRate: number;
  eisEmployerRate: number;
  eisWageCap: number;
  pcbEnabled: boolean;
}

export interface SocsoWageBand {
  minWage: number;
  maxWage: number;
  employeeContribution: number;
  employerContribution: number;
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
  pcb: number;
  customDeductions?: { name: string; amount: number }[];
}

export interface PayslipEmployerContributions {
  epfEmployer: number;
  socsoEmployer: number;
  eisEmployer: number;
}

export interface Payslip {
  id: string;
  payrollRunId: string;
  employeeId: string;
  employee?: Employee;
  /** Snapshot of key employee fields at time of payroll generation, to preserve history even if employee is later deleted. */
  employeeNameSnapshot?: string;
  employeeIcNumberSnapshot?: string;
  employeePositionSnapshot?: string;
  employeeEpfNumberSnapshot?: string;
  employeeSocsoNumberSnapshot?: string;
  earnings: PayslipEarnings;
  deductions: PayslipDeductions;
  employerContributions: PayslipEmployerContributions;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  createdAt: string;
}
