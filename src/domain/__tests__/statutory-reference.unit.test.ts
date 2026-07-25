import { describe, it, expect, beforeEach } from "vitest";
import { calculatePayroll } from "@/domain/payrollEngine";
import { defaultStatutoryConfig, socsoTable } from "@/domain/seedData";
import { createEmployee, resetIdCounter } from "@/test-utils";

beforeEach(() => resetIdCounter());

// Reference-value checks against published official figures (issue #11). These pin the
// statutory engine to authoritative checkpoints so correctness is verifiable by
// inspection. Each SOCSO/EPF checkpoint is an OFFICIAL published value; EIS uses the
// flat 0.2% method (within ~5 sen of the banded PERKESO schedule).
//
// ⚠️ Sign-off required: confirm these against the official PERKESO / KWSP / LHDN
// schedules for your payroll before treating the calculations as production-ready.
describe("statutory reference values (verify against official schedules)", () => {
  const run = (wage: number) =>
    calculatePayroll({ employee: createEmployee({ basicSalary: wage, allowances: 0 }) }, defaultStatutoryConfig, socsoTable);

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
  });

  describe("EIS (0.2% each, RM6,000 ceiling)", () => {
    it("RM3,000 → employee 6.00, employer 6.00", () => {
      const r = run(3000);
      expect(r.deductions.eisEmployee).toBe(6);
      expect(r.employerContributions.eisEmployer).toBe(6);
    });
    it("RM8,000 → capped at RM6,000 → 12.00 each", () => {
      const r = run(8000);
      expect(r.deductions.eisEmployee).toBe(12);
      expect(r.employerContributions.eisEmployer).toBe(12);
    });
  });
});
