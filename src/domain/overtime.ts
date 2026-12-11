// Pure overtime-pay calculation, shared by the full payroll run and the
// single-employee payslip path so both compute overtime identically.

/**
 * Overtime pay = hourly rate × overtime hours × multiplier, where the hourly
 * rate is derived from basic salary over a standard month (threshold hours/day
 * × ~22 working days). Rounded to 2 decimals. Returns 0 when there is no
 * overtime or the inputs are degenerate.
 */
export function computeOvertimePay(
  basicSalary: number,
  overtimeHours: number,
  threshold: number,
  multiplier: number,
): number {
  if (overtimeHours <= 0) return 0;
  const monthlyHours = threshold * 22;
  if (monthlyHours <= 0) return 0;
  const hourlyRate = basicSalary / monthlyHours;
  return Math.round(overtimeHours * hourlyRate * multiplier * 100) / 100;
}
