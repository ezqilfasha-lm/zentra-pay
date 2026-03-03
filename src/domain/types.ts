export type Role = "ADMIN" | "HR" | "VIEWER";
export type PayrollStatus = "DRAFT" | "FINALIZED";
export type EmployeeStatus = "ACTIVE" | "INACTIVE" | "TERMINATED";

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
}

export interface PayslipDeductions {
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  pcb: number;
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
  earnings: PayslipEarnings;
  deductions: PayslipDeductions;
  employerContributions: PayslipEmployerContributions;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  createdAt: string;
}
