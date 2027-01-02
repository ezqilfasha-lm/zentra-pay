import { describe, it, expect, beforeEach, vi } from "vitest";
import { createDbEmployeeRow, createDbPayrollRunRow, createDbPayslipRow } from "@/test-utils/testFactories";
import { defaultStatutoryConfig } from "@/domain/seedData";
import { defaultPayslipDesign } from "@/domain/payslipDesign";
import type { Employee } from "@/domain/types";

type Op = "select" | "insert" | "update" | "delete";
interface Call { table: string; op: Op; payload?: any }
interface Result { data?: any; error?: { message: string } | null }

const db = vi.hoisted(() => ({
  calls: [] as Call[],
  respond: (_call: Call): Result => ({ data: null, error: null }),
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const call: Call = { table, op: "select" };
    let written = false;
    const write = (op: Op) => (payload?: any) => {
      call.op = op;
      call.payload = payload;
      written = true;
      return builder;
    };
    const run = () => {
      db.calls.push(call);
      return { data: null, error: null, ...db.respond(call) };
    };
    const builder: any = {
      insert: write("insert"),
      update: write("update"),
      delete: write("delete"),
      select: () => {
        if (!written) call.op = "select";
        return builder;
      },
      eq: () => builder,
      gte: () => builder,
      lte: () => builder,
      order: () => builder,
      single: () => Promise.resolve(run()),
      maybeSingle: () => Promise.resolve(run()),
      then: (resolve: any, reject: any) => Promise.resolve(run()).then(resolve, reject),
    };
    return builder;
  };
  return { supabase: { from, auth: { getUser: async () => ({ data: { user: { id: "user-test" } } }) } } };
});

import { usePayrollStore } from "@/stores/payrollStore";

const failure = { error: { message: "denied" } };
const callsTo = (table: string, op: Op) => db.calls.filter((c) => c.table === table && c.op === op);

beforeEach(() => {
  db.calls.length = 0;
  db.respond = () => ({ data: null, error: null });
  usePayrollStore.setState({
    employees: [], payrollRuns: [], payslips: [],
    statutoryConfig: defaultStatutoryConfig, loading: false, initialized: false,
  });
});

describe("fetchAll", () => {
  it("hides removed employees from the list but keeps them on their payslips", async () => {
    const current = createDbEmployeeRow({ id: "emp-current" });
    const removed = createDbEmployeeRow({ id: "emp-removed", name: "Gone Person", deleted: true, status: "TERMINATED" });
    db.respond = ({ table }) => {
      if (table === "employees") return { data: [current, removed] };
      if (table === "payslips") return { data: [createDbPayslipRow({ employee_id: "emp-removed" })] };
      return { data: [] };
    };

    await usePayrollStore.getState().fetchAll("comp-test");

    const { employees, payslips } = usePayrollStore.getState();
    expect(employees.map((e) => e.id)).toEqual(["emp-current"]);
    expect(payslips[0].employee).toMatchObject({ name: "Gone Person", deleted: true });
  });

  it("shows finalized payslips with the details saved at the time and drafts with the current ones", async () => {
    const employee = createDbEmployeeRow({ id: "emp-1", position: "Matron", bank_name: "New Bank", bank_account: "2222", email: "now@example.com" });
    db.respond = ({ table }) => {
      if (table === "employees") return { data: [employee] };
      if (table === "payslips") {
        return {
          data: [
            createDbPayslipRow({ employee_id: "emp-1", employee_details: { ...employee, position: "Nurse", bank_name: "Old Bank", bank_account: "1111" } }),
            createDbPayslipRow({ employee_id: "emp-1", employee_details: null }),
          ],
        };
      }
      return { data: [] };
    };

    await usePayrollStore.getState().fetchAll("comp-test");

    const [finalized, draft] = usePayrollStore.getState().payslips;
    expect(finalized.employee).toMatchObject({ position: "Nurse", bankName: "Old Bank", bankAccount: "1111", email: "now@example.com" });
    expect(draft.employee).toMatchObject({ position: "Matron", bankName: "New Bank", bankAccount: "2222" });

    db.respond = () => ({ data: { ...employee, deleted: true, status: "TERMINATED" } });
    await usePayrollStore.getState().deleteEmployee("emp-1");
    expect(usePayrollStore.getState().payslips[0].employee).toMatchObject({ position: "Nurse", bankAccount: "1111", deleted: true });
  });
});

describe("deleteEmployee", () => {
  const seedEmployeeWithPayslip = async () => {
    const row = createDbEmployeeRow({ id: "emp-1" });
    db.respond = ({ table }) => {
      if (table === "employees") return { data: [row] };
      if (table === "payslips") return { data: [createDbPayslipRow({ employee_id: "emp-1" })] };
      return { data: [] };
    };
    await usePayrollStore.getState().fetchAll("comp-test");
    db.calls.length = 0;
    return row;
  };

  it("flags the row instead of deleting it, so cascading payslips survive", async () => {
    const row = await seedEmployeeWithPayslip();
    db.respond = () => ({ data: { ...row, deleted: true, status: "TERMINATED" } });

    const removed = await usePayrollStore.getState().deleteEmployee("emp-1");

    expect(removed).toBe(true);
    expect(callsTo("employees", "delete")).toHaveLength(0);
    expect(callsTo("employees", "update")[0].payload).toEqual({ deleted: true, status: "TERMINATED" });
    const { employees, payslips } = usePayrollStore.getState();
    expect(employees).toHaveLength(0);
    expect(payslips[0].employee).toMatchObject({ name: row.name, deleted: true });
  });

  it("reports failure and leaves state untouched when the update is rejected", async () => {
    await seedEmployeeWithPayslip();
    db.respond = () => failure;

    const removed = await usePayrollStore.getState().deleteEmployee("emp-1");

    expect(removed).toBe(false);
    expect(usePayrollStore.getState().employees).toHaveLength(1);
  });
});

describe("createPayrollRun", () => {
  it("removes the run again when its payslips cannot be saved", async () => {
    usePayrollStore.setState({ employees: [activeEmployee()] });
    db.respond = ({ table, op }) => {
      if (table === "payroll_runs" && op === "insert") return { data: createDbPayrollRunRow({ id: "run-1" }) };
      if (table === "payslips" && op === "insert") return failure;
      return {};
    };

    const runId = await usePayrollStore.getState().createPayrollRun(3, 2026, "comp-test");

    expect(runId).toBeNull();
    expect(callsTo("payroll_runs", "delete")).toHaveLength(1);
    expect(usePayrollStore.getState().payrollRuns).toHaveLength(0);
  });

  it("keeps showing the empty run when it could not be removed", async () => {
    usePayrollStore.setState({ employees: [activeEmployee()] });
    db.respond = ({ table, op }) => {
      if (table === "payroll_runs" && op === "insert") return { data: createDbPayrollRunRow({ id: "run-1" }) };
      return failure;
    };

    const runId = await usePayrollStore.getState().createPayrollRun(3, 2026, "comp-test");

    expect(runId).toBeNull();
    expect(usePayrollStore.getState().payrollRuns.map((r) => r.id)).toEqual(["run-1"]);
  });
});

describe("attendance overtime", () => {
  it("pays overtime for a day split by a break, without EPF on it", async () => {
    const employee = { ...activeEmployee(), basicSalary: 5200 };
    const attendance = [
      { employee_id: employee.id, clock_in: "2026-11-02T08:30:00", total_hours: 4.5 },
      { employee_id: employee.id, clock_in: "2026-11-02T14:15:00", total_hours: 7.75 },
    ];
    usePayrollStore.setState({
      employees: [employee],
      statutoryConfig: { ...defaultStatutoryConfig, attendanceOvertimeEnabled: true, overtimeHoursThreshold: 8, overtimeRateMultiplier: 1.5 },
    });
    db.respond = ({ table, op }) => {
      if (table === "attendance_logs") return { data: attendance };
      return table === "payroll_runs" && op === "insert" ? { data: createDbPayrollRunRow({ id: "run-1", month: 11 }) } : { data: [] };
    };

    await usePayrollStore.getState().createPayrollRun(11, 2026, "comp-test");

    const [payslip] = callsTo("payslips", "insert")[0].payload;
    expect(payslip.earnings.overtime).toBe(159.38);
    expect(payslip.deductions.epfEmployee).toBe(572);
  });
});

describe("Lindung 24 Jam", () => {
  const skbbkOnSavedPayslip = async (month: number, employee = activeEmployee()) => {
    usePayrollStore.setState({ employees: [employee] });
    db.respond = ({ table, op }) =>
      table === "payroll_runs" && op === "insert" ? { data: createDbPayrollRunRow({ id: "run-1", month }) } : { data: [] };

    await usePayrollStore.getState().createPayrollRun(month, 2026, "comp-test");

    return callsTo("payslips", "insert")[0].payload[0].deductions.skbbkEmployee;
  };

  it("is deducted on a run for June 2026 or later", async () => {
    expect(await skbbkOnSavedPayslip(6)).toBe(22.15);
  });

  it("is not deducted on a run for an earlier month", async () => {
    expect(await skbbkOnSavedPayslip(5)).toBe(0);
  });

  it("is not deducted for an employee who opted out", async () => {
    expect(await skbbkOnSavedPayslip(6, { ...activeEmployee(), skbbkOptedOut: true })).toBe(0);
  });

  it("saves the employee's payslip details", async () => {
    db.respond = ({ payload }) => ({ data: createDbEmployeeRow(payload) });
    const { id, companyId, createdAt, ...newEmployee } = activeEmployee();
    const details = { employeeNo: "0002", department: "Clinic", bankName: "Maybank", bankAccount: "112233445566" };

    await usePayrollStore.getState().addEmployee({ ...newEmployee, ...details }, "comp-test");

    expect(callsTo("employees", "insert")[0].payload).toMatchObject({ employee_no: "0002", department: "Clinic", bank_name: "Maybank", bank_account: "112233445566" });
    expect(usePayrollStore.getState().employees[0]).toMatchObject(details);
  });

  it("saves and updates the permanent-resident status", async () => {
    db.respond = ({ payload }) => ({ data: createDbEmployeeRow(payload) });
    const { id, companyId, createdAt, ...newEmployee } = activeEmployee();

    await usePayrollStore.getState().addEmployee({ ...newEmployee, isPermanentResident: true }, "comp-test");
    expect(callsTo("employees", "insert")[0].payload).toMatchObject({ is_permanent_resident: true });
    const saved = usePayrollStore.getState().employees[0];
    expect(saved.isPermanentResident).toBe(true);

    await usePayrollStore.getState().updateEmployee(saved.id, { isPermanentResident: false });
    expect(callsTo("employees", "update")[0].payload).toEqual({ is_permanent_resident: false });
  });

  it("saves, updates and clears the date of birth", async () => {
    db.respond = ({ payload }) => ({ data: createDbEmployeeRow(payload) });
    const { id, companyId, createdAt, ...newEmployee } = activeEmployee();

    await usePayrollStore.getState().addEmployee({ ...newEmployee, dateOfBirth: "" }, "comp-test");
    expect(callsTo("employees", "insert")[0].payload).toMatchObject({ date_of_birth: null });

    const saved = usePayrollStore.getState().employees[0];
    await usePayrollStore.getState().updateEmployee(saved.id, { dateOfBirth: "1965-03-10" });
    expect(callsTo("employees", "update")[0].payload).toEqual({ date_of_birth: "1965-03-10" });
    expect(usePayrollStore.getState().employees[0].dateOfBirth).toBe("1965-03-10");

    await usePayrollStore.getState().updateEmployee(saved.id, { dateOfBirth: "" });
    expect(callsTo("employees", "update")[1].payload).toEqual({ date_of_birth: null });
  });

  it("saves the employee's foreign-worker and opt-out status", async () => {
    db.respond = ({ payload }) => ({ data: createDbEmployeeRow(payload) });
    const { id, companyId, createdAt, ...newEmployee } = activeEmployee();

    await usePayrollStore.getState().addEmployee({ ...newEmployee, isForeignWorker: true }, "comp-test");

    expect(callsTo("employees", "insert")[0].payload).toMatchObject({ is_foreign_worker: true, skbbk_opted_out: false });
    expect(usePayrollStore.getState().employees[0].isForeignWorker).toBe(true);
  });
});

describe("finalizePayrollRun", () => {
  it("does not mark the run finalized when the update is rejected", async () => {
    usePayrollStore.setState({
      payrollRuns: [{ id: "run-1", companyId: "comp-test", month: 3, year: 2026, status: "DRAFT", createdAt: "2026-03-01" }],
    });
    db.respond = () => failure;

    const finalized = await usePayrollStore.getState().finalizePayrollRun("run-1");

    expect(finalized).toBe(false);
    expect(usePayrollStore.getState().payrollRuns[0].status).toBe("DRAFT");
  });

  it("shows the saved employee details straight after finalizing", async () => {
    const employee = createDbEmployeeRow({ id: "emp-1", bank_account: "1111" });
    const slip = createDbPayslipRow({ id: "ps-1", employee_id: "emp-1", payroll_run_id: "run-1" });
    db.respond = ({ table }) => ({
      data: { employees: [employee], payslips: [slip], payroll_runs: [createDbPayrollRunRow({ id: "run-1", status: "DRAFT" })] }[table],
    });
    await usePayrollStore.getState().fetchAll("comp-test");
    db.respond = ({ table }) =>
      table === "payslips" ? { data: [{ ...slip, employee_details: { ...employee, bank_account: "2222" } }] } : { data: { id: "run-1" } };

    expect(await usePayrollStore.getState().finalizePayrollRun("run-1")).toBe(true);

    const { payrollRuns, payslips } = usePayrollStore.getState();
    expect(payrollRuns[0].status).toBe("FINALIZED");
    expect(payslips[0].employee?.bankAccount).toBe("2222");
  });
});

describe("company settings", () => {
  it("saves the payslip design without dropping other settings", async () => {
    const design = { ...defaultPayslipDesign, template: "simple" as const };
    db.respond = ({ op }) => ({ data: op === "select" ? { settings: { overtime: { overtimeHoursThreshold: 9 } } } : { id: "comp-test" } });

    expect(await usePayrollStore.getState().updatePayslipDesign(design, "comp-test")).toBe(true);
    expect(callsTo("companies", "update")[0].payload.settings).toEqual({ overtime: { overtimeHoursThreshold: 9 }, payslip: design });
    expect(usePayrollStore.getState().payslipDesign).toEqual(design);
  });

  it("saves overtime settings without dropping the stored statutory rates", async () => {
    db.respond = ({ op }) => ({ data: op === "select" ? { settings: { statutory: { epfEmployeeRate: 0.09 } } } : { id: "comp-test" } });

    const saved = await usePayrollStore.getState().updateOvertimeSettings(
      { attendanceOvertimeEnabled: true, overtimeHoursThreshold: 9, overtimeRateMultiplier: 2 },
      "comp-test",
    );

    expect(saved).toBe(true);
    expect(callsTo("companies", "update")[0].payload.settings).toEqual({
      statutory: { epfEmployeeRate: 0.09 },
      overtime: { attendanceOvertimeEnabled: true, overtimeHoursThreshold: 9, overtimeRateMultiplier: 2 },
    });
    expect(usePayrollStore.getState().statutoryConfig).toMatchObject({ epfEmployeeRate: 0.09, overtimeHoursThreshold: 9 });
  });

  it("writes nothing when the current settings cannot be read", async () => {
    db.respond = ({ op }) => (op === "select" ? failure : {});

    const saved = await usePayrollStore.getState().updateStatutoryConfig({ epfEmployeeRate: 0.09 }, "comp-test");

    expect(saved).toBe(false);
    expect(callsTo("companies", "update")).toHaveLength(0);
    expect(usePayrollStore.getState().statutoryConfig).toEqual(defaultStatutoryConfig);
  });

  it("reports failure when row-level security silently updates no row", async () => {
    db.respond = ({ op }) => (op === "select" ? { data: { settings: {} } } : { data: null });

    const saved = await usePayrollStore.getState().updateStatutoryConfig({ epfEmployeeRate: 0.09 }, "comp-test");

    expect(saved).toBe(false);
    expect(usePayrollStore.getState().statutoryConfig).toEqual(defaultStatutoryConfig);
  });

  it("ignores stored rates that are blank, out of range or no longer used", async () => {
    db.respond = ({ table }) =>
      table === "companies"
        ? { data: { settings: { statutory: { epfEmployeeRate: null, epfEmployerRate: 1.3, epfEmployerRateAbove5k: 0.1, eisWageCap: 5000 } } } }
        : { data: [] };

    await usePayrollStore.getState().fetchAll("comp-test");

    expect(usePayrollStore.getState().statutoryConfig).toEqual({ ...defaultStatutoryConfig, epfEmployerRateAbove5k: 0.1 });
  });
});

function activeEmployee(): Employee {
  return {
    id: "emp-1", companyId: "comp-test", name: "Test Employee", icNumber: "900101-10-1234", position: "Staff",
    taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: 3000, allowances: 0,
    dateJoined: "2024-01-01", status: "ACTIVE", createdAt: "2024-01-01",
  };
}
