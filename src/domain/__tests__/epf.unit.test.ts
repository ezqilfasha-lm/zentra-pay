import { describe, it, expect } from "vitest";
import { ageOnFirstOfMonth } from "@/domain/age";
import { calculateEpf, epfCategory } from "@/domain/epf";
import { defaultStatutoryConfig, perkesoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";
import { createEmployee } from "@/test-utils";
import type { Employee } from "@/domain/types";

const JAN_2027 = { month: 1, year: 2027 };
const aged60 = { icNumber: "650310-10-1234" };
const epf = (wage: number, employee: Partial<Employee>, period = JAN_2027, config = defaultStatutoryConfig) => {
  const { epfEmployee, epfEmployer } = calculateEpf(wage, createEmployee(employee), period, config);
  return [epfEmployee, epfEmployer];
};

describe("EPF by employee group", () => {
  it.each([
    [0, 0, 0],
    [3000, 0, 120],
    [3250, 0, 131],
    [5000, 0, 200],
    [5000.01, 0, 204],
    [6000, 0, 240],
    [20000, 0, 800],
    [21250, 0, 850],
  ])("citizen aged 60+ on RM%s → employee %s, employer %s", (wage, employee, employer) => {
    expect(epf(wage, aged60)).toEqual([employee, employer]);
  });

  it.each([
    [3000, 165, 195],
    [3500, 193, 228],
    [5000, 275, 325],
    [5000.01, 281, 306],
    [5500, 303, 330],
    [21000, 1155, 1260],
  ])("permanent resident aged 60+ on RM%s → employee %s, employer %s", (wage, employee, employer) => {
    expect(epf(wage, { ...aged60, isPermanentResident: true })).toEqual([employee, employer]);
  });

  it("a permanent resident under 60 pays the standard rates", () => {
    expect(epf(3000, { isPermanentResident: true })).toEqual([330, 390]);
  });

  it.each([
    [0, 0, 0],
    [1750, 35, 35],
    [1751, 36, 36],
    [3250, 65, 65],
    [5500, 110, 110],
    [21000.01, 421, 421],
  ])("foreign worker on RM%s → employee %s, employer %s", (wage, employee, employer) => {
    expect(epf(wage, { isForeignWorker: true })).toEqual([employee, employer]);
  });

  it("a foreign worker keeps 2% whatever the document number looks like", () => {
    expect(epf(3000, { isForeignWorker: true, icNumber: "650310-10-1234" })).toEqual([60, 60]);
    expect(epf(3000, { isForeignWorker: true, icNumber: "A1234567" })).toEqual([60, 60]);
  });

  it("a foreign worker has no EPF before October 2025", () => {
    expect(epf(3000, { isForeignWorker: true }, { month: 9, year: 2025 })).toEqual([0, 0]);
    expect(epf(3000, { isForeignWorker: true }, { month: 10, year: 2025 })).toEqual([60, 60]);
  });

  it("stops at 75 for citizens and permanent residents", () => {
    expect(epf(3000, { icNumber: "511231-10-1234" })).toEqual([0, 0]);
    expect(epf(3000, { icNumber: "511231-10-1234", isPermanentResident: true })).toEqual([0, 0]);
    expect(epf(3000, { icNumber: "520102-10-1234" })).toEqual([0, 120]);
  });

  it("a foreign worker keeps 2% from 60 and stops at 75", () => {
    expect(epf(3000, { isForeignWorker: true, icNumber: "A1234567", dateOfBirth: "1965-03-10" })).toEqual([60, 60]);
    expect(epf(3000, { isForeignWorker: true, icNumber: "A1234567", dateOfBirth: "1951-12-31" })).toEqual([0, 0]);
  });

  it("custom company rates apply only to the standard group", () => {
    const custom = { ...defaultStatutoryConfig, epfEmployeeRate: 0.12, epfEmployerRate: 0.15 };
    expect(epf(3000, {}, JAN_2027, custom)).toEqual([360, 450]);
    expect(epf(3000, aged60, JAN_2027, custom)).toEqual([0, 120]);
    expect(epf(3000, { isForeignWorker: true }, JAN_2027, custom)).toEqual([60, 60]);
  });
});

describe("age from the IC number", () => {
  const category = (icNumber: string, month: number, year = 2027) =>
    epfCategory({ icNumber }, { month, year });

  it("keeps the old rate in the birthday month and changes it the month after", () => {
    expect(category("670602-10-1234", 6)).toBe("standard");
    expect(category("670602-10-1234", 7)).toBe("citizen60");
    expect(category("671231-10-1234", 12)).toBe("standard");
    expect(category("671231-10-1234", 1, 2028)).toBe("citizen60");
  });

  it("changes the rate at once for a birthday on the 1st", () => {
    expect(category("670601-10-1234", 5)).toBe("standard");
    expect(category("670601-10-1234", 6)).toBe("citizen60");
  });

  it("reads the century from the pay period and accepts an IC without dashes", () => {
    expect(ageOnFirstOfMonth({ icNumber: "050310101234" }, JAN_2027)).toBe(21);
    expect(ageOnFirstOfMonth({ icNumber: "650310101234" }, JAN_2027)).toBe(61);
  });

  it.each(["", "A1234567", "651310-10-1234", "650300-10-1234", "650310-10"])("does not guess an age from %j", (ic) => {
    expect(ageOnFirstOfMonth({ icNumber: ic }, JAN_2027)).toBeUndefined();
    expect(category(ic, 1)).toBe("standard");
  });
});

describe("full payslip", () => {
  const run = (employee: Partial<Employee>) =>
    calculatePayroll(
      { employee: createEmployee({ basicSalary: 3000, allowances: 0, ...employee }), period: JAN_2027 },
      defaultStatutoryConfig,
      perkesoTable,
    );

  it("a foreign worker's net pay uses 2% EPF, SOCSO and Lindung 24 Jam without EIS", () => {
    const r = run({ isForeignWorker: true });
    expect(r.deductions).toMatchObject({ epfEmployee: 60, socsoEmployee: 14.75, eisEmployee: 0, skbbkEmployee: 22.15 });
    expect(r.netPay).toBeCloseTo(3000 - 60 - 14.75 - 22.15 - r.deductions.pcb, 2);
  });

  it("a citizen aged 60+ has no employee EPF and the employer pays 4%", () => {
    const r = run(aged60);
    expect(r.deductions.epfEmployee).toBe(0);
    expect(r.employerContributions.epfEmployer).toBe(120);
  });

  it("overtime is left out of the 2% wage", () => {
    const employee = createEmployee({ basicSalary: 3000, allowances: 0, isForeignWorker: true });
    const r = calculatePayroll({ employee, period: JAN_2027, overtime: 500 }, defaultStatutoryConfig, perkesoTable);
    expect(r.deductions.epfEmployee).toBe(60);
  });
});
