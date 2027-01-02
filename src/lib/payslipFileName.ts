export function payslipFileName(employeeName: string | undefined, period: { month: number; year: number }) {
  const name = (employeeName ?? "").replace(/[\s\\/:*?"<>|]+/g, "-").replace(/^-+|-+$/g, "");
  return `payslip-${name || "employee"}-${period.year}-${String(period.month).padStart(2, "0")}.pdf`;
}
