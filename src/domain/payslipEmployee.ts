import type { Payslip } from "./types";

export const FORMER_EMPLOYEE_LABEL = "Former employee";

export function payslipEmployeePosition(payslip: Payslip): string {
  if (payslip.employee?.deleted) return FORMER_EMPLOYEE_LABEL;
  return payslip.employee?.position ?? "";
}
