// Employment Act 1955, section 60I(1A): ordinary daily rate = monthly rate of pay / 26.
const ORDINARY_RATE_DAYS = 26;

export interface WorkedSession {
  employeeId: string;
  clockIn: string;
  hours: number;
}

export function sumDailyOvertimeHours(sessions: WorkedSession[], dailyThreshold: number): Map<string, number> {
  const hoursByDay = new Map<string, { employeeId: string; hours: number }>();
  for (const { employeeId, clockIn, hours } of sessions) {
    const key = `${employeeId}|${new Date(clockIn).toDateString()}`;
    hoursByDay.set(key, { employeeId, hours: (hoursByDay.get(key)?.hours ?? 0) + hours });
  }

  const overtime = new Map<string, number>();
  for (const { employeeId, hours } of hoursByDay.values()) {
    overtime.set(employeeId, (overtime.get(employeeId) ?? 0) + Math.max(0, hours - dailyThreshold));
  }
  return overtime;
}

export function computeOvertimePay(
  basicSalary: number,
  overtimeHours: number,
  threshold: number,
  multiplier: number,
): number {
  if (overtimeHours <= 0) return 0;
  const monthlyHours = threshold * ORDINARY_RATE_DAYS;
  if (monthlyHours <= 0) return 0;
  const hourlyRate = basicSalary / monthlyHours;
  return Math.round(overtimeHours * hourlyRate * multiplier * 100) / 100;
}
