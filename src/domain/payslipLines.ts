import type { PayrollRun, Payslip } from "./types";

export interface PayslipLine {
  label: string;
  amount: number;
}

export interface YearToDate {
  lines: PayslipLine[];
  complete: boolean;
}

const paid = (lines: PayslipLine[]) => lines.filter((line) => line.amount > 0);

export function earningLines({ earnings }: Payslip): PayslipLine[] {
  return paid([
    { label: "Basic salary", amount: earnings.basicSalary },
    { label: "Allowances", amount: earnings.allowances },
    { label: "Overtime", amount: earnings.overtime },
    { label: "Bonus", amount: earnings.bonus },
    { label: "Commissions", amount: earnings.commissions },
    ...(earnings.customEarnings ?? []).map(({ name, amount }) => ({ label: name, amount })),
  ]);
}

export function deductionLines({ deductions }: Payslip): PayslipLine[] {
  return paid([
    { label: "EPF", amount: deductions.epfEmployee },
    { label: "SOCSO", amount: deductions.socsoEmployee },
    { label: "EIS", amount: deductions.eisEmployee },
    { label: "Lindung 24 Jam (SKBBK)", amount: deductions.skbbkEmployee ?? 0 },
    { label: "PCB / Tax (estimate)", amount: deductions.pcb },
    ...(deductions.customDeductions ?? []).map(({ name, amount }) => ({ label: name, amount })),
  ]);
}

export function employerLines({ employerContributions }: Payslip): PayslipLine[] {
  return [
    { label: "EPF", amount: employerContributions.epfEmployer },
    { label: "SOCSO", amount: employerContributions.socsoEmployer },
    { label: "EIS", amount: employerContributions.eisEmployer },
  ];
}

export function totalEmployerContributions(payslip: Payslip): number {
  return employerLines(payslip).reduce((sum, line) => sum + line.amount, 0);
}

export function totalEmployerCost(payslip: Payslip): number {
  return payslip.grossPay + totalEmployerContributions(payslip);
}

function sumByLabel(lines: PayslipLine[]): PayslipLine[] {
  const totals = new Map<string, number>();
  for (const { label, amount } of lines) totals.set(label, (totals.get(label) ?? 0) + amount);
  return [...totals].map(([label, amount]) => ({ label, amount: Math.round(amount * 100) / 100 }));
}

export function yearToDate(current: Payslip, payslips: Payslip[], runs: PayrollRun[]): YearToDate | null {
  const run = runs.find((r) => r.id === current.payrollRunId);
  if (!run) return null;

  const earlierMonths = new Map(
    runs
      .filter((r) => r.year === run.year && r.month < run.month && r.status === "FINALIZED")
      .map((r) => [r.id, r.month]),
  );
  const earlier = payslips.filter((p) => p.employeeId === current.employeeId && earlierMonths.has(p.payrollRunId));
  const included = [current, ...earlier];

  const [joinedYear, joinedMonth] = (current.employee?.dateJoined ?? "").split("-").map(Number);
  const firstMonth = joinedYear === run.year ? joinedMonth : 1;
  const covered = new Set([run.month, ...earlier.map((p) => earlierMonths.get(p.payrollRunId))]);
  const expected = Array.from({ length: Math.max(0, run.month - firstMonth + 1) }, (_, i) => firstMonth + i);

  return {
    lines: [
      ...sumByLabel(included.flatMap(earningLines)),
      ...sumByLabel(included.flatMap(deductionLines)),
      ...sumByLabel(included.flatMap(employerLines)).map((line) => ({ ...line, label: `${line.label} employer` })),
    ],
    complete: expected.every((month) => covered.has(month)),
  };
}
