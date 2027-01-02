import { describe, it, expect, beforeEach } from "vitest";
import { calculatePayroll } from "@/domain/payrollEngine";
import { defaultStatutoryConfig, perkesoTable } from "@/domain/seedData";
import { createEmployee, resetIdCounter, SKBBK_PERIOD, PRE_SKBBK_PERIOD } from "@/test-utils";
import type { Employee, PayrollPeriod } from "@/domain/types";

beforeEach(() => resetIdCounter());

// Checkpoints taken from official schedules: SOCSO, EIS and Lindung 24 Jam from the PERKESO
// publications cited in seedData.ts; EPF from the KWSP Third Schedule rates.
describe("statutory reference values", () => {
  const run = (wage: number, employee: Partial<Employee> = {}, period: PayrollPeriod = SKBBK_PERIOD) =>
    calculatePayroll({ period, employee: createEmployee({ basicSalary: wage, allowances: 0, ...employee }) }, defaultStatutoryConfig, perkesoTable);

  describe("SOCSO Category 1 (official PERKESO schedule, RM6,000 ceiling)", () => {
    it("RM3,000 → employee 14.75, employer 51.65", () => {
      const r = run(3000);
      expect(r.deductions.socsoEmployee).toBe(14.75);
      expect(r.employerContributions.socsoEmployer).toBe(51.65);
    });
    it("RM4,000 → employee 19.75, employer 69.15", () => {
      const r = run(4000);
      expect(r.deductions.socsoEmployee).toBe(19.75);
      expect(r.employerContributions.socsoEmployer).toBe(69.15);
    });
    it("RM6,000 (ceiling) → employee 29.75, employer 104.15", () => {
      const r = run(6000);
      expect(r.deductions.socsoEmployee).toBe(29.75);
      expect(r.employerContributions.socsoEmployer).toBe(104.15);
    });
    it("RM8,000 (above ceiling) is capped at the RM6,000 band", () => {
      const r = run(8000);
      expect(r.deductions.socsoEmployee).toBe(29.75);
      expect(r.employerContributions.socsoEmployer).toBe(104.15);
    });
  });

  describe("EPF (Third Schedule, whole-ringgit rounding)", () => {
    it("RM3,000 → employee 330 (11%), employer 390 (13%)", () => {
      const r = run(3000);
      expect(r.deductions.epfEmployee).toBe(330);
      expect(r.employerContributions.epfEmployer).toBe(390);
    });
    it("RM6,000 → employee 660 (11%), employer 720 (12% above RM5,000)", () => {
      const r = run(6000);
      expect(r.deductions.epfEmployee).toBe(660);
      expect(r.employerContributions.epfEmployer).toBe(720);
    });
    it.each([
      [10.01, 3, 3],
      [2980.01, 330, 390],
      [3000.01, 333, 393],
      [4980.01, 550, 650],
      [5000.01, 561, 612],
      [6250, 693, 756],
      [6300, 693, 756],
      [6300.01, 704, 768],
      [6350, 704, 768],
      [6400, 704, 768],
      [9900.01, 1100, 1200],
      [20000, 2200, 2400],
      [20000.01, 2201, 2401],
      [20050, 2206, 2406],
    ])("RM%s → employee %s, employer %s", (wage, employee, employer) => {
      const r = run(wage);
      expect(r.deductions.epfEmployee).toBe(employee);
      expect(r.employerContributions.epfEmployer).toBe(employer);
    });
    it("matches a real January 2026 payslip on RM6,350", () => {
      const r = run(5850, { allowances: 500 }, PRE_SKBBK_PERIOD);
      expect(r.deductions).toMatchObject({ epfEmployee: 704, socsoEmployee: 29.75, eisEmployee: 11.9, skbbkEmployee: 0, pcb: 246 });
      expect(r.employerContributions).toEqual({ epfEmployer: 768, socsoEmployer: 104.15, eisEmployer: 11.9 });
      expect(r.totalDeductions).toBe(991.65);
      expect(r.netPay).toBe(5358.35);
    });
  });

  describe("EIS (PERKESO Act 800 schedule, RM6,000 ceiling)", () => {
    it.each([
      [30, 0.05],
      [200, 0.35],
      [300, 0.5],
      [1200, 2.3],
      [3000, 5.9],
      [3000.01, 6.1],
      [4900, 9.7],
      [6000, 11.9],
      [8000, 11.9],
    ])("RM%s → %s each for employee and employer", (wage, amount) => {
      const r = run(wage);
      expect(r.deductions.eisEmployee).toBe(amount);
      expect(r.employerContributions.eisEmployer).toBe(amount);
    });

    it("is not charged for foreign workers", () => {
      const r = run(3000, { isForeignWorker: true });
      expect(r.deductions.eisEmployee).toBe(0);
      expect(r.employerContributions.eisEmployer).toBe(0);
    });
  });

  describe("SOCSO and EIS from age 60 (official PERKESO second category)", () => {
    const aged60 = { icNumber: "650310-10-1234" };

    it.each([
      [30, 0.3, 0.2],
      [50, 0.5, 0.3],
      [1000, 11.9, 7.15],
      [1700, 20.6, 12.35],
      [3000, 36.9, 22.15],
      [3000.01, 38.1, 22.85],
      [5000, 61.9, 37.15],
      [6000, 74.4, 44.65],
      [8000, 74.4, 44.65],
    ])("RM%s → employer %s, employee pays only Lindung 24 Jam %s", (wage, employer, skbbk) => {
      const r = run(wage, aged60);
      expect(r.deductions).toMatchObject({ socsoEmployee: 0, eisEmployee: 0, skbbkEmployee: skbbk });
      expect(r.employerContributions).toMatchObject({ socsoEmployer: employer, eisEmployer: 0 });
    });

    it("has nothing to pay on a zero wage", () => {
      expect(run(0, aged60).employerContributions).toEqual({ epfEmployer: 0, socsoEmployer: 0, eisEmployer: 0 });
    });

    it("starts the month after the 60th birthday", () => {
      const turns60InJuly = { icNumber: "660702-10-1234" };
      expect(run(3000, turns60InJuly, { month: 7, year: 2026 }).deductions).toMatchObject({ socsoEmployee: 14.75, eisEmployee: 5.9 });
      expect(run(3000, turns60InJuly, { month: 8, year: 2026 }).deductions).toMatchObject({ socsoEmployee: 0, eisEmployee: 0 });
    });

    it("gives the whole payslip for a citizen aged 60+ on RM3,000", () => {
      const r = run(3000, aged60);
      expect(r.deductions).toMatchObject({ epfEmployee: 0, socsoEmployee: 0, eisEmployee: 0, skbbkEmployee: 22.15 });
      expect(r.employerContributions).toEqual({ epfEmployer: 120, socsoEmployer: 36.9, eisEmployer: 0 });
      expect(r.netPay).toBeCloseTo(3000 - 22.15 - r.deductions.pcb, 2);
    });

    it("continues SOCSO and Lindung 24 Jam after 75", () => {
      const r = run(3000, { icNumber: "500310-10-1234" });
      expect(r.employerContributions).toEqual({ epfEmployer: 0, socsoEmployer: 36.9, eisEmployer: 0 });
      expect(r.deductions.skbbkEmployee).toBe(22.15);
    });

    it("uses the date of birth for a foreign worker and ignores the document number", () => {
      const foreign = { isForeignWorker: true, icNumber: "650310-10-1234" };
      expect(run(3000, { ...foreign, dateOfBirth: "1965-03-10" })).toMatchObject({
        deductions: { epfEmployee: 60, socsoEmployee: 0, eisEmployee: 0, skbbkEmployee: 22.15 },
        employerContributions: { epfEmployer: 60, socsoEmployer: 36.9, eisEmployer: 0 },
      });
      expect(run(3000, { ...foreign, dateOfBirth: "1990-03-10" }).deductions.socsoEmployee).toBe(14.75);
      expect(run(3000, foreign).deductions.socsoEmployee).toBe(14.75);
    });
  });

  describe("Lindung 24 Jam / SKBBK (employee only, from June 2026)", () => {
    it.each([
      [30, 0.2],
      [1200, 8.65],
      [1900, 13.85],
      [1900.01, 14.65],
      [3000, 22.15],
      [4200, 31.15],
      [6000, 44.65],
      [8000, 44.65],
    ])("RM%s → employee %s", (wage, amount) => {
      expect(run(wage).deductions.skbbkEmployee).toBe(amount);
    });

    it("is deducted from net pay and adds nothing to the employer's SOCSO share", () => {
      const before = run(3000, {}, PRE_SKBBK_PERIOD);
      const after = run(3000);
      expect(after.totalDeductions).toBeCloseTo(before.totalDeductions + 22.15, 2);
      expect(after.netPay).toBeCloseTo(before.netPay - 22.15, 2);
      expect(after.employerContributions).toEqual(before.employerContributions);
    });

    it("does not apply to payroll periods before June 2026", () => {
      expect(run(3000, {}, PRE_SKBBK_PERIOD).deductions.skbbkEmployee).toBe(0);
      expect(run(3000, {}, { month: 12, year: 2025 }).deductions.skbbkEmployee).toBe(0);
      expect(run(3000, {}, { month: 6, year: 2026 }).deductions.skbbkEmployee).toBe(22.15);
      expect(run(3000, {}, { month: 1, year: 2027 }).deductions.skbbkEmployee).toBe(22.15);
    });

    it("is skipped for a Malaysian employee who opted out", () => {
      expect(run(3000, { skbbkOptedOut: true }).deductions.skbbkEmployee).toBe(0);
    });

    it("stays mandatory for a foreign worker even if flagged as opted out", () => {
      expect(run(3000, { isForeignWorker: true, skbbkOptedOut: true }).deductions.skbbkEmployee).toBe(22.15);
    });
  });
});
