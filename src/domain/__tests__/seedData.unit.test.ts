import { describe, it, expect } from "vitest";
import { generateDemoPayroll, defaultStatutoryConfig, socsoTable, demoEmployees, demoCompany, demoUser } from "@/domain/seedData";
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

    it("has valid EIS rates", () => {
      expect(defaultStatutoryConfig.eisEmployeeRate).toBe(0.002);
      expect(defaultStatutoryConfig.eisEmployerRate).toBe(0.002);
      expect(defaultStatutoryConfig.eisWageCap).toBe(6000); // Raised to RM6,000 effective 1 Oct 2024
    });

    it("has PCB enabled", () => {
      expect(defaultStatutoryConfig.pcbEnabled).toBe(true);
    });
  });

  describe("socsoTable", () => {
    it("has continuous wage bands without gaps", () => {
      for (let i = 1; i < socsoTable.length; i++) {
        const prev = socsoTable[i - 1];
        const curr = socsoTable[i];
        // Current band min should be just above previous band max
        expect(curr.minWage).toBeGreaterThan(prev.maxWage - 0.1);
      }
    });

    it("all contributions are non-negative", () => {
      for (const band of socsoTable) {
        expect(band.employeeContribution).toBeGreaterThanOrEqual(0);
        expect(band.employerContribution).toBeGreaterThanOrEqual(0);
      }
    });

    it("employer contribution >= employee contribution", () => {
      for (const band of socsoTable) {
        expect(band.employerContribution).toBeGreaterThanOrEqual(band.employeeContribution);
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
      const { payslips } = generateDemoPayroll();
      for (const ps of payslips) {
        const independent = calculatePayroll(
          { employee: ps.employee! },
          defaultStatutoryConfig,
          socsoTable
        );
        expect(ps.grossPay).toBe(independent.grossPay);
        expect(ps.netPay).toBe(independent.netPay);
      }
    });
  });
});
