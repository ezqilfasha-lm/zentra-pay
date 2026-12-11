import { describe, it, expect, beforeEach, vi } from "vitest";
import { createDbEmployeeRow, createDbPayrollRunRow, createDbPayslipRow } from "@/test-utils/testFactories";
import { defaultStatutoryConfig } from "@/domain/seedData";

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
});

describe("company settings", () => {
  it("saves overtime settings without dropping the stored statutory rates", async () => {
    db.respond = ({ op }) => (op === "select" ? { data: { settings: { statutory: { eisWageCap: 7000 } } } } : {});

    const saved = await usePayrollStore.getState().updateOvertimeSettings(
      { attendanceOvertimeEnabled: true, overtimeHoursThreshold: 9, overtimeRateMultiplier: 2 },
      "comp-test",
    );

    expect(saved).toBe(true);
    expect(callsTo("companies", "update")[0].payload.settings).toEqual({
      statutory: { eisWageCap: 7000 },
      overtime: { attendanceOvertimeEnabled: true, overtimeHoursThreshold: 9, overtimeRateMultiplier: 2 },
    });
    expect(usePayrollStore.getState().statutoryConfig).toMatchObject({ eisWageCap: 7000, overtimeHoursThreshold: 9 });
  });

  it("writes nothing when the current settings cannot be read", async () => {
    db.respond = ({ op }) => (op === "select" ? failure : {});

    const saved = await usePayrollStore.getState().updateStatutoryConfig({ eisWageCap: 1 }, "comp-test");

    expect(saved).toBe(false);
    expect(callsTo("companies", "update")).toHaveLength(0);
    expect(usePayrollStore.getState().statutoryConfig).toEqual(defaultStatutoryConfig);
  });
});

function activeEmployee() {
  return {
    id: "emp-1", companyId: "comp-test", name: "Test Employee", icNumber: "900101-10-1234", position: "Staff",
    taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: 3000, allowances: 0,
    dateJoined: "2024-01-01", status: "ACTIVE" as const, createdAt: "2024-01-01",
  };
}
