import type { Employee, Payslip, PayslipEmployeeDetails } from "./types";

export const FORMER_EMPLOYEE_LABEL = "Former employee";

export function withFinalizedDetails(employee: Employee | undefined, details: PayslipEmployeeDetails | undefined) {
  return employee && { ...employee, ...details };
}

export function payslipEmployeePosition(payslip: Payslip): string {
  if (payslip.employee?.deleted) return FORMER_EMPLOYEE_LABEL;
  return payslip.employee?.position ?? "";
}
