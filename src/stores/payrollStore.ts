import { create } from "zustand";
import type { Employee, PayrollRun, Payslip, StatutoryConfig, CustomPayItem } from "@/domain/types";
import { defaultStatutoryConfig, socsoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";
import { auth, db } from "@/integrations/supabase/client";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
} from "firebase/firestore";

// DB doc <-> domain mappers
function dbToEmployee(id: string, data: any): Employee {
  return {
    id,
    companyId: data.company_id || data.user_id,
    name: data.name,
    email: data.email || undefined,
    icNumber: data.ic_number,
    position: data.position,
    taxNumber: data.tax_number,
    epfNumber: data.epf_number,
    socsoNumber: data.socso_number,
    eisNumber: data.eis_number,
    basicSalary: Number(data.basic_salary),
    allowances: Number(data.allowances),
    dateJoined: data.date_joined || "",
    status: data.status,
    customPayItems: data.custom_pay_items as CustomPayItem[] | undefined,
    createdAt: data.created_at,
  };
}

function dbToPayrollRun(id: string, data: any): PayrollRun {
  return {
    id,
    companyId: data.company_id || data.user_id,
    month: data.month,
    year: data.year,
    status: data.status,
    createdAt: data.created_at,
  };
}

function dbToPayslip(id: string, data: any, employee?: Employee): Payslip {
  return {
    id,
    payrollRunId: data.payroll_run_id,
    employeeId: data.employee_id,
    employee,
    earnings: data.earnings,
    deductions: data.deductions,
    employerContributions: data.employer_contributions,
    grossPay: Number(data.gross_pay),
    totalDeductions: Number(data.total_deductions),
    netPay: Number(data.net_pay),
    createdAt: data.created_at,
  };
}

interface PayrollStore {
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  employees: Employee[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  statutoryConfig: StatutoryConfig;
  loading: boolean;
  initialized: boolean;

  updateCompany: (data: { name?: string; registrationNumber?: string; address?: string }) => Promise<void>;
  updateStatutoryConfig: (customRates: Partial<StatutoryConfig> | null) => Promise<void>;

  fetchAll: (companyId?: string | null) => Promise<void>;
  addEmployee: (emp: Omit<Employee, "id" | "companyId" | "createdAt">, companyId: string) => Promise<void>;
  updateEmployee: (id: string, emp: Partial<Employee>) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  resetEmployees: (companyId: string) => Promise<void>;

  createPayrollRun: (month: number, year: number, companyId: string) => Promise<string | null>;
  finalizePayrollRun: (id: string) => Promise<void>;
  getPayslipsForRun: (runId: string) => Payslip[];
  generatePayslipForEmployee: (employeeId: string, month: number, year: number, companyId: string) => Promise<Payslip | null>;
}

export const usePayrollStore = create<PayrollStore>((set, get) => ({
  companyName: "My Company",
  companyRegistration: "",
  companyAddress: "",
  employees: [],
  payrollRuns: [],
  payslips: [],
  statutoryConfig: defaultStatutoryConfig,
  loading: false,
  initialized: false,

  updateCompany: async (data) => {
    const user = auth.currentUser;
    if (!user) return;

    const updates: any = {};
    if (data.name !== undefined) updates.company_name = data.name;
    if (data.registrationNumber !== undefined) updates.company_registration = data.registrationNumber;
    if (data.address !== undefined) updates.company_address = data.address;

    try {
      await updateDoc(doc(db, "profiles", user.uid), updates);
      set((s) => ({
        companyName: data.name ?? s.companyName,
        companyRegistration: data.registrationNumber ?? s.companyRegistration,
        companyAddress: data.address ?? s.companyAddress,
      }));
    } catch (error) {
      console.error("Error updating company:", error);
    }
  },

  updateStatutoryConfig: async (customRates) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      await updateDoc(doc(db, "profiles", user.uid), {
        custom_statutory_rates: customRates || null,
      });

      if (customRates) {
        set({ statutoryConfig: { ...defaultStatutoryConfig, ...customRates } });
      } else {
        set({ statutoryConfig: defaultStatutoryConfig });
      }
    } catch (error) {
      console.error("Error updating statutory config:", error);
    }
  },

  fetchAll: async (companyId?: string | null) => {
    const user = auth.currentUser;
    if (!user) return;

    set({ loading: true });

    try {
      // Build queries with optional company filter
      let empQuery = query(collection(db, "employees"), orderBy("created_at"));
      let runQuery = query(collection(db, "payroll_runs"), orderBy("created_at"));
      let psQuery = query(collection(db, "payslips"), orderBy("created_at"));

      if (companyId) {
        empQuery = query(collection(db, "employees"), where("company_id", "==", companyId), orderBy("created_at"));
        runQuery = query(collection(db, "payroll_runs"), where("company_id", "==", companyId), orderBy("created_at"));
        psQuery = query(collection(db, "payslips"), where("company_id", "==", companyId), orderBy("created_at"));
      }

      const [empSnap, runSnap, psSnap, profileSnap] = await Promise.all([
        getDocs(empQuery),
        getDocs(runQuery),
        getDocs(psQuery),
        getDoc(doc(db, "profiles", user.uid)),
      ]);

      const employees = empSnap.docs.map((d) => dbToEmployee(d.id, d.data()));
      const payrollRuns = runSnap.docs.map((d) => dbToPayrollRun(d.id, d.data()));

      const empMap = new Map(employees.map((e) => [e.id, e]));
      const payslips = psSnap.docs.map((d) => dbToPayslip(d.id, d.data(), empMap.get(d.data().employee_id)));

      const profile = profileSnap.data() as any;
      const customRates = profile?.custom_statutory_rates;
      const statutoryConfig = customRates
        ? { ...defaultStatutoryConfig, ...customRates }
        : defaultStatutoryConfig;

      set({
        employees,
        payrollRuns,
        payslips,
        companyName: profile?.company_name || "My Company",
        companyRegistration: profile?.company_registration || "",
        companyAddress: profile?.company_address || "",
        statutoryConfig,
        loading: false,
        initialized: true,
      });
    } catch (error) {
      console.error("Error fetching data:", error);
      set({ loading: false, initialized: true });
    }
  },

  addEmployee: async (emp, companyId) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      const employeeRef = await addDoc(collection(db, "employees"), {
        user_id: user.uid,
        company_id: companyId,
        name: emp.name,
        email: emp.email || null,
        ic_number: emp.icNumber,
        position: emp.position,
        tax_number: emp.taxNumber,
        epf_number: emp.epfNumber,
        socso_number: emp.socsoNumber,
        eis_number: emp.eisNumber,
        basic_salary: emp.basicSalary,
        allowances: emp.allowances,
        date_joined: emp.dateJoined || null,
        status: emp.status,
        custom_pay_items: emp.customPayItems || [],
        created_at: new Date().toISOString(),
      });

      const docSnap = await getDoc(employeeRef);
      if (docSnap.exists()) {
        const newEmp = dbToEmployee(docSnap.id, docSnap.data());
        set((s) => ({ employees: [...s.employees, newEmp] }));
      }
    } catch (error) {
      console.error("Error adding employee:", error);
    }
  },

  updateEmployee: async (id, updates) => {
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.email !== undefined) dbUpdates.email = updates.email || null;
    if (updates.icNumber !== undefined) dbUpdates.ic_number = updates.icNumber;
    if (updates.position !== undefined) dbUpdates.position = updates.position;
    if (updates.taxNumber !== undefined) dbUpdates.tax_number = updates.taxNumber;
    if (updates.epfNumber !== undefined) dbUpdates.epf_number = updates.epfNumber;
    if (updates.socsoNumber !== undefined) dbUpdates.socso_number = updates.socsoNumber;
    if (updates.eisNumber !== undefined) dbUpdates.eis_number = updates.eisNumber;
    if (updates.basicSalary !== undefined) dbUpdates.basic_salary = updates.basicSalary;
    if (updates.allowances !== undefined) dbUpdates.allowances = updates.allowances;
    if (updates.dateJoined !== undefined) dbUpdates.date_joined = updates.dateJoined || null;
    if (updates.status !== undefined) dbUpdates.status = updates.status;
    if (updates.customPayItems !== undefined) dbUpdates.custom_pay_items = updates.customPayItems;

    try {
      await updateDoc(doc(db, "employees", id), dbUpdates);

      const docSnap = await getDoc(doc(db, "employees", id));
      if (docSnap.exists()) {
        const updated = dbToEmployee(docSnap.id, docSnap.data());
        set((s) => ({
          employees: s.employees.map((e) => (e.id === id ? updated : e)),
        }));
      }
    } catch (error) {
      console.error("Error updating employee:", error);
    }
  },

  deleteEmployee: async (id) => {
    try {
      await deleteDoc(doc(db, "employees", id));
      set((s) => ({ employees: s.employees.filter((e) => e.id !== id) }));
    } catch (error) {
      console.error("Error deleting employee:", error);
    }
  },

  resetEmployees: async (companyId) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      const batch = writeBatch(db);

      // Delete payslips
      const psQuery = query(collection(db, "payslips"), where("company_id", "==", companyId));
      const psSnap = await getDocs(psQuery);
      psSnap.docs.forEach((d) => batch.delete(d.ref));

      // Delete payroll runs
      const runQuery = query(collection(db, "payroll_runs"), where("company_id", "==", companyId));
      const runSnap = await getDocs(runQuery);
      runSnap.docs.forEach((d) => batch.delete(d.ref));

      // Delete employees
      const empQuery = query(collection(db, "employees"), where("company_id", "==", companyId));
      const empSnap = await getDocs(empQuery);
      empSnap.docs.forEach((d) => batch.delete(d.ref));

      await batch.commit();
      set({ employees: [], payslips: [], payrollRuns: [] });
    } catch (error) {
      console.error("Error resetting employees:", error);
    }
  },

  createPayrollRun: async (month, year, companyId) => {
    const user = auth.currentUser;
    if (!user) return null;

    try {
      const { employees, statutoryConfig } = get();
      const activeEmployees = employees.filter((e) => e.status === "ACTIVE");

      const runRef = await addDoc(collection(db, "payroll_runs"), {
        user_id: user.uid,
        company_id: companyId,
        month,
        year,
        status: "DRAFT",
        created_at: new Date().toISOString(),
      });

      const runSnap = await getDoc(runRef);
      if (!runSnap.exists()) return null;

      const newRun = dbToPayrollRun(runSnap.id, runSnap.data());

      const payslipInserts = activeEmployees.map((emp) => {
        const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
        return {
          user_id: user.uid,
          company_id: companyId,
          payroll_run_id: newRun.id,
          employee_id: emp.id,
          earnings: result.earnings,
          deductions: result.deductions,
          employer_contributions: result.employerContributions,
          gross_pay: result.grossPay,
          total_deductions: result.totalDeductions,
          net_pay: result.netPay,
          created_at: new Date().toISOString(),
        };
      });

      const batch = writeBatch(db);
      const psCollection = collection(db, "payslips");
      payslipInserts.forEach((psData) => {
        batch.set(doc(psCollection), psData);
      });
      await batch.commit();

      const psQuery = query(collection(db, "payslips"), where("payroll_run_id", "==", newRun.id));
      const psSnap = await getDocs(psQuery);
      const empMap = new Map(activeEmployees.map((e) => [e.id, e]));
      const newPayslips = psSnap.docs.map((d) => dbToPayslip(d.id, d.data(), empMap.get(d.data().employee_id)));

      set((s) => ({
        payrollRuns: [...s.payrollRuns, newRun],
        payslips: [...s.payslips, ...newPayslips],
      }));

      return newRun.id;
    } catch (error) {
      console.error("Error creating payroll run:", error);
      return null;
    }
  },

  finalizePayrollRun: async (id) => {
    try {
      await updateDoc(doc(db, "payroll_runs", id), { status: "FINALIZED" });
      set((s) => ({
        payrollRuns: s.payrollRuns.map((r) =>
          r.id === id ? { ...r, status: "FINALIZED" as const } : r
        ),
      }));
    } catch (error) {
      console.error("Error finalizing payroll run:", error);
    }
  },

  getPayslipsForRun: (runId) => {
    return get().payslips.filter((p) => p.payrollRunId === runId);
  },

  generatePayslipForEmployee: async (employeeId, month, year, companyId) => {
    const user = auth.currentUser;
    if (!user) return null;

    try {
      const { employees, statutoryConfig, payrollRuns, payslips } = get();
      const emp = employees.find((e) => e.id === employeeId);
      if (!emp) return null;

      let run = payrollRuns.find((r) => r.month === month && r.year === year && r.companyId === companyId);
      if (!run) {
        const runRef = await addDoc(collection(db, "payroll_runs"), {
          user_id: user.uid,
          company_id: companyId,
          month,
          year,
          status: "DRAFT",
          created_at: new Date().toISOString(),
        });
        const runSnap = await getDoc(runRef);
        if (!runSnap.exists()) return null;
        run = dbToPayrollRun(runSnap.id, runSnap.data());
        set((s) => ({ payrollRuns: [...s.payrollRuns, run!] }));
      }

      const existing = payslips.find((p) => p.payrollRunId === run!.id && p.employeeId === employeeId);
      if (existing) return existing;

      const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
      const psRef = await addDoc(collection(db, "payslips"), {
        user_id: user.uid,
        company_id: companyId,
        payroll_run_id: run.id,
        employee_id: emp.id,
        earnings: result.earnings,
        deductions: result.deductions,
        employer_contributions: result.employerContributions,
        gross_pay: result.grossPay,
        total_deductions: result.totalDeductions,
        net_pay: result.netPay,
        created_at: new Date().toISOString(),
      });

      const psSnap = await getDoc(psRef);
      if (!psSnap.exists()) return null;

      const newPayslip = dbToPayslip(psSnap.id, psSnap.data(), emp);
      set((s) => ({ payslips: [...s.payslips, newPayslip] }));
      return newPayslip;
    } catch (error) {
      console.error("Error generating payslip:", error);
      return null;
    }
  },
}));
