import { describe, it, expect, beforeEach } from "vitest";
import {
  createEmployee,
  createMinWageEmployee,
  createHighSalaryEmployee,
  createInactiveEmployee,
  createCustomPayItem,
  createEmployeeWithCustomItems,
  createCompany,
  createUser,
  createPayrollRun,
  createPayslip,
  createStatutoryConfig,
  createModulePermissions,
  createDbEmployeeRow,
  createDbPayrollRunRow,
  createDbPayslipRow,
  resetIdCounter,
} from "@/test-utils";

beforeEach(() => resetIdCounter());

describe("testFactories", () => {
  describe("createEmployee", () => {
    it("creates a valid employee with defaults", () => {
      const emp = createEmployee();
      expect(emp.name).toBe("Test Employee");
      expect(emp.basicSalary).toBe(3000);
      expect(emp.status).toBe("ACTIVE");
    });

    it("accepts overrides", () => {
      const emp = createEmployee({ name: "Custom", basicSalary: 9000 });
      expect(emp.name).toBe("Custom");
      expect(emp.basicSalary).toBe(9000);
    });

    it("generates unique IDs", () => {
      const emp1 = createEmployee();
      const emp2 = createEmployee();
      expect(emp1.id).not.toBe(emp2.id);
    });
  });

  describe("specialized employee factories", () => {
    it("createMinWageEmployee has low salary", () => {
      const emp = createMinWageEmployee();
      expect(emp.basicSalary).toBe(1500);
      expect(emp.allowances).toBe(0);
    });

    it("createHighSalaryEmployee has high salary", () => {
      const emp = createHighSalaryEmployee();
      expect(emp.basicSalary).toBe(15000);
    });

    it("createInactiveEmployee has INACTIVE status", () => {
      const emp = createInactiveEmployee();
      expect(emp.status).toBe("INACTIVE");
    });
  });

  describe("createCustomPayItem", () => {
    it("creates with defaults", () => {
      const item = createCustomPayItem();
      expect(item.type).toBe("earning");
      expect(item.frequency).toBe("fixed");
      expect(item.active).toBe(true);
    });

    it("accepts overrides", () => {
      const item = createCustomPayItem({ type: "deduction", amount: 500 });
      expect(item.type).toBe("deduction");
      expect(item.amount).toBe(500);
    });
  });

  describe("createEmployeeWithCustomItems", () => {
    it("attaches custom items to employee", () => {
      const items = [createCustomPayItem({ name: "Bonus" })];
      const emp = createEmployeeWithCustomItems(items);
      expect(emp.customPayItems).toHaveLength(1);
      expect(emp.customPayItems![0].name).toBe("Bonus");
    });
  });

  describe("other factories", () => {
    it("createCompany creates valid company", () => {
      const c = createCompany();
      expect(c.name).toBeDefined();
      expect(c.registrationNumber).toBeDefined();
    });

    it("createUser creates valid user", () => {
      const u = createUser();
      expect(u.email).toContain("@");
      expect(u.role).toBe("ADMIN");
    });

    it("createPayrollRun creates DRAFT run", () => {
      const r = createPayrollRun();
      expect(r.status).toBe("DRAFT");
      expect(r.month).toBe(3);
    });

    it("createPayslip creates valid payslip", () => {
      const p = createPayslip();
      expect(p.grossPay).toBeGreaterThan(0);
      expect(p.netPay).toBeGreaterThan(0);
    });

    it("createStatutoryConfig has valid rates", () => {
      const c = createStatutoryConfig();
      expect(c.epfEmployeeRate).toBe(0.11);
    });

    it("createModulePermissions defaults all to true", () => {
      const p = createModulePermissions();
      expect(p.employees).toBe(true);
      expect(p.payroll).toBe(true);
    });

    it("createModulePermissions accepts overrides", () => {
      const p = createModulePermissions({ payroll: false });
      expect(p.payroll).toBe(false);
      expect(p.employees).toBe(true);
    });
  });

  describe("DB row factories", () => {
    it("createDbEmployeeRow produces snake_case fields", () => {
      const row = createDbEmployeeRow();
      expect(row.company_id).toBeDefined();
      expect(row.basic_salary).toBe(3000);
      expect(row.ic_number).toBeDefined();
    });

    it("createDbPayrollRunRow produces snake_case fields", () => {
      const row = createDbPayrollRunRow();
      expect(row.company_id).toBeDefined();
      expect(row.status).toBe("DRAFT");
    });

    it("createDbPayslipRow produces snake_case fields", () => {
      const row = createDbPayslipRow();
      expect(row.payroll_run_id).toBeDefined();
      expect(row.gross_pay).toBe(3500);
    });
  });
});
