import { create } from "zustand";
import type { Employee, PayrollRun, Payslip, StatutoryConfig, User } from "@/domain/types";
import { demoCompany, demoEmployees, demoUser, defaultStatutoryConfig, generateDemoPayroll, socsoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";

interface PayrollStore {
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  adminUser: User;
  employees: Employee[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  statutoryConfig: StatutoryConfig;
  
  updateCompany: (data: { name?: string; registrationNumber?: string; address?: string }) => void;
  updateAdminUser: (data: Partial<Pick<User, "name" | "email">>) => void;
  
  addEmployee: (emp: Omit<Employee, "id" | "companyId" | "createdAt">) => void;
  updateEmployee: (id: string, emp: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  resetEmployees: () => void;
  
  createPayrollRun: (month: number, year: number) => string;
  finalizePayrollRun: (id: string) => void;
  getPayslipsForRun: (runId: string) => Payslip[];
  generatePayslipForEmployee: (employeeId: string, month: number, year: number) => Payslip | null;
}

const { run: demoRun, payslips: demoPayslips } = generateDemoPayroll();

export const usePayrollStore = create<PayrollStore>((set, get) => ({
  companyName: demoCompany.name,
  companyRegistration: demoCompany.registrationNumber,
  companyAddress: demoCompany.address,
  adminUser: { ...demoUser },
  employees: [...demoEmployees],
  payrollRuns: [demoRun],
  payslips: [...demoPayslips],
  statutoryConfig: defaultStatutoryConfig,

  updateCompany: (data) => {
    set((s) => ({
      companyName: data.name ?? s.companyName,
      companyRegistration: data.registrationNumber ?? s.companyRegistration,
      companyAddress: data.address ?? s.companyAddress,
    }));
  },

  updateAdminUser: (data) => {
    set((s) => ({
      adminUser: { ...s.adminUser, ...data },
    }));
  },

  addEmployee: (emp) => {
    const newEmp: Employee = {
      ...emp,
      id: `emp-${Date.now()}`,
      companyId: demoCompany.id,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({ employees: [...s.employees, newEmp] }));
  },

  updateEmployee: (id, updates) => {
    set((s) => ({
      employees: s.employees.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    }));
  },

  deleteEmployee: (id) => {
    set((s) => ({ employees: s.employees.filter((e) => e.id !== id) }));
  },

  resetEmployees: () => {
    set({ employees: [], payslips: [], payrollRuns: [] });
  },

  createPayrollRun: (month, year) => {
    const id = `pr-${Date.now()}`;
    const { employees, statutoryConfig } = get();
    const activeEmployees = employees.filter((e) => e.status === "ACTIVE");

    const newRun: PayrollRun = {
      id,
      companyId: demoCompany.id,
      month,
      year,
      status: "DRAFT",
      createdAt: new Date().toISOString(),
    };

    const newPayslips: Payslip[] = activeEmployees.map((emp, i) => {
      const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
      return {
        id: `ps-${Date.now()}-${i}`,
        payrollRunId: id,
        employeeId: emp.id,
        employee: emp,
        ...result,
        createdAt: newRun.createdAt,
      };
    });

    set((s) => ({
      payrollRuns: [...s.payrollRuns, newRun],
      payslips: [...s.payslips, ...newPayslips],
    }));
    return id;
  },

  finalizePayrollRun: (id) => {
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) =>
        r.id === id ? { ...r, status: "FINALIZED" as const } : r
      ),
    }));
  },

  getPayslipsForRun: (runId) => {
    return get().payslips.filter((p) => p.payrollRunId === runId);
  },

  generatePayslipForEmployee: (employeeId, month, year) => {
    const { employees, statutoryConfig, payrollRuns, payslips } = get();
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return null;

    // Find or create a run for this month/year
    let run = payrollRuns.find((r) => r.month === month && r.year === year);
    if (!run) {
      run = {
        id: `pr-${Date.now()}`,
        companyId: demoCompany.id,
        month,
        year,
        status: "DRAFT",
        createdAt: new Date().toISOString(),
      };
      set((s) => ({ payrollRuns: [...s.payrollRuns, run!] }));
    }

    // Check if payslip already exists
    const existing = payslips.find((p) => p.payrollRunId === run!.id && p.employeeId === employeeId);
    if (existing) return existing;

    const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
    const newPayslip: Payslip = {
      id: `ps-${Date.now()}`,
      payrollRunId: run.id,
      employeeId: emp.id,
      employee: emp,
      ...result,
      createdAt: new Date().toISOString(),
    };

    set((s) => ({ payslips: [...s.payslips, newPayslip] }));
    return newPayslip;
  },
}));
