import { describe, expect, it } from "vitest";
import { totalEmployerCost, yearToDate } from "@/domain/payslipLines";
import { createEmployee, createPayrollRun, createPayslip } from "@/test-utils/testFactories";
import type { PayrollStatus } from "@/domain/types";

const contributions = { epfEmployer: 390, socsoEmployer: 51.65, eisEmployer: 5.9 };

function month(number: number, { year = 2026, status = "FINALIZED" as PayrollStatus, employeeId = "emp-1", dateJoined = "2020-01-01" } = {}) {
  const run = createPayrollRun({ id: `run-${year}-${number}`, month: number, year, status });
  const payslip = createPayslip({
    payrollRunId: run.id,
    employeeId,
    employee: createEmployee({ id: employeeId, dateJoined }),
    earnings: { basicSalary: 3000.1, allowances: 0, overtime: 0, bonus: 0, commissions: 0 },
    employerContributions: contributions,
  });
  return { run, payslip };
}

const total = (months: ReturnType<typeof month>[], label = "Basic salary") => {
  const current = months[months.length - 1].payslip;
  const result = yearToDate(current, months.map((m) => m.payslip), months.map((m) => m.run))!;
  return { amount: result.lines.find((line) => line.label === label)?.amount, complete: result.complete };
};

describe("yearToDate", () => {
  it("adds finalized months of the same year up to the payslip's month", () => {
    const later = month(4);
    const months = [month(12, { year: 2025 }), month(1), month(2), month(3)];
    const current = months[3].payslip;
    const all = [...months, later];
    const result = yearToDate(current, all.map((m) => m.payslip), all.map((m) => m.run))!;
    expect(result.lines.find((line) => line.label === "Basic salary")?.amount).toBe(9000.3);
    expect(result.lines.find((line) => line.label === "EPF employer")?.amount).toBe(1170);
    expect(result.complete).toBe(true);
  });

  it("leaves out draft months and other employees, and says the total is not complete", () => {
    expect(total([month(1, { status: "DRAFT" }), month(2)])).toEqual({ amount: 3000.1, complete: false });
    expect(total([month(1, { employeeId: "emp-2" }), month(2)])).toEqual({ amount: 3000.1, complete: false });
  });

  it("is complete from the month the employee joined", () => {
    expect(total([month(5, { dateJoined: "2026-05-10" }), month(6, { dateJoined: "2026-05-10" })])).toEqual({ amount: 6000.2, complete: true });
  });

  it("includes the payslip itself while its run is still a draft", () => {
    expect(total([month(1, { status: "DRAFT" })])).toEqual({ amount: 3000.1, complete: true });
  });
});

it("adds employer contributions to gross pay", () => {
  expect(totalEmployerCost(createPayslip({ grossPay: 3000, employerContributions: contributions }))).toBe(3447.55);
});
