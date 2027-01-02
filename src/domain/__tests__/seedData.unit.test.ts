import { describe, it, expect } from "vitest";
import { generateDemoPayroll, defaultStatutoryConfig, perkesoTable, demoEmployees, demoCompany, demoUser } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";

describe("seedData", () => {
  describe("demoCompany", () => {
    it("has required fields", () => {
      expect(demoCompany.id).toBeDefined();
      expect(demoCompany.name).toBe("Poliklinik Perdana");
      expect(demoCompany.registrationNumber).toBeDefined();
      expect(demoCompany.address).toBeDefined();
    });
  });

  describe("demoUser", () => {
    it("has required fields and ADMIN role", () => {
      expect(demoUser.id).toBeDefined();
      expect(demoUser.email).toContain("@");
      expect(demoUser.role).toBe("ADMIN");
      expect(demoUser.companyId).toBe(demoCompany.id);
    });
  });

  describe("demoEmployees", () => {
    it("contains 5 employees", () => {
      expect(demoEmployees).toHaveLength(5);
    });

    it("all employees belong to the demo company", () => {
      for (const emp of demoEmployees) {
        expect(emp.companyId).toBe(demoCompany.id);
      }
    });

    it("all employees are ACTIVE", () => {
      for (const emp of demoEmployees) {
        expect(emp.status).toBe("ACTIVE");
      }
    });

    it("all employees have valid IC numbers", () => {
      for (const emp of demoEmployees) {
        expect(emp.icNumber).toMatch(/^\d{6}-\d{2}-\d{4}$/);
      }
    });

    it("all employees have positive salaries", () => {
      for (const emp of demoEmployees) {
        expect(emp.basicSalary).toBeGreaterThan(0);
      }
    });
  });

  describe("defaultStatutoryConfig", () => {
    it("has valid EPF rates", () => {
      expect(defaultStatutoryConfig.epfEmployeeRate).toBe(0.11);
      expect(defaultStatutoryConfig.epfEmployerRate).toBe(0.13);
      expect(defaultStatutoryConfig.epfEmployerRateAbove5k).toBe(0.12);
    });

    it("has PCB enabled", () => {
      expect(defaultStatutoryConfig.pcbEnabled).toBe(true);
    });
  });

  describe("perkesoTable", () => {
    it("has 64 bands ending at the RM6,000 ceiling", () => {
      expect(perkesoTable).toHaveLength(64);
      expect(perkesoTable[0].maxWage).toBe(30);
      expect(perkesoTable[63].maxWage).toBe(6000);
    });

    it("every contribution rises with the wage band", () => {
      for (let i = 1; i < perkesoTable.length; i++) {
        const prev = perkesoTable[i - 1];
        const curr = perkesoTable[i];
        expect(curr.maxWage).toBeGreaterThan(prev.maxWage);
        expect(curr.socsoEmployee).toBeGreaterThan(prev.socsoEmployee);
        expect(curr.socsoEmployer).toBeGreaterThan(prev.socsoEmployer);
        expect(curr.socsoEmployerFrom60).toBeGreaterThan(prev.socsoEmployerFrom60);
        expect(curr.skbbkEmployee).toBeGreaterThan(prev.skbbkEmployee);
        expect(curr.eisEachSide).toBeGreaterThan(prev.eisEachSide);
      }
    });

    it("the share from age 60 is 1.25% of the middle of each band, to the nearest 10 sen", () => {
      for (let i = 1; i < perkesoTable.length; i++) {
        const middle = (perkesoTable[i - 1].maxWage + perkesoTable[i].maxWage) / 2;
        expect(Math.abs(perkesoTable[i].socsoEmployerFrom60 - middle * 0.0125)).toBeLessThanOrEqual(0.0501);
      }
    });

    it("SOCSO employer share exceeds the employee share in every band", () => {
      for (const band of perkesoTable) {
        expect(band.socsoEmployer).toBeGreaterThan(band.socsoEmployee);
      }
    });
  });

  describe("generateDemoPayroll", () => {
    it("generates a payroll run and payslips for all demo employees", () => {
      const { run, payslips } = generateDemoPayroll();
      expect(run.status).toBe("DRAFT");
      expect(payslips).toHaveLength(demoEmployees.length);
    });

    it("each payslip references the run and an employee", () => {
      const { run, payslips } = generateDemoPayroll();
      for (const ps of payslips) {
        expect(ps.payrollRunId).toBe(run.id);
        expect(ps.employee).toBeDefined();
        expect(ps.grossPay).toBeGreaterThan(0);
        expect(ps.netPay).toBeGreaterThan(0);
      }
    });

    it("payslip calculations match independent calculation", () => {
      const { run, payslips } = generateDemoPayroll();
      for (const ps of payslips) {
        const independent = calculatePayroll(
          { period: { month: run.month, year: run.year }, employee: ps.employee! },
          defaultStatutoryConfig,
          perkesoTable
        );
        expect(ps.grossPay).toBe(independent.grossPay);
        expect(ps.netPay).toBe(independent.netPay);
      }
    });
  });
});
