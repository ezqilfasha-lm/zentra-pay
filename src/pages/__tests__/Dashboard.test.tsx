import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "@/pages/Dashboard";
import type { PayrollStatus } from "@/domain/types";
import { createPayrollRun, createPayslip } from "@/test-utils";

const mocks = vi.hoisted(() => ({ store: {} as Record<string, unknown> }));

vi.mock("@/components/AppLayout", () => ({
  AppLayout: ({ title, children }: { title: string; children: React.ReactNode }) => <div><h1>{title}</h1>{children}</div>,
}));
vi.mock("@/contexts/AuthContext", () => {
  const auth = { activeCompanyId: null, role: "admin", isSuperAdmin: false, user: null, modulePermissions: {} };
  return { useAuth: () => auth };
});
vi.mock("@/stores/payrollStore", () => ({ usePayrollStore: () => mocks.store }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const renderDashboard = (today: Date, months: { month: number; year: number; grossPay: number; status?: PayrollStatus }[]) => {
  vi.setSystemTime(today);
  const runs = months.map(({ month, year, status = "DRAFT" }) => createPayrollRun({ id: `${year}-${month}`, month, year, status }));
  Object.assign(mocks.store, {
    employees: [],
    payrollRuns: runs,
    payslips: months.map(({ grossPay }, i) => createPayslip({ id: `p${i}`, payrollRunId: runs[i].id, grossPay })),
    fetchAll: vi.fn(),
    initialized: true,
    loading: false,
  });
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
};

it("compares the month shown with the month before it", () => {
  renderDashboard(new Date(2027, 0, 2), [
    { month: 10, year: 2026, grossPay: 24000 },
    { month: 11, year: 2026, grossPay: 26700 },
    { month: 12, year: 2026, grossPay: 27000 },
  ]);

  expect(screen.getByRole("heading", { name: "December 2026 payroll" })).toBeInTheDocument();
  expect(screen.getByText("1.1% more than November")).toBeInTheDocument();
});

it("compares January with December of the year before", () => {
  renderDashboard(new Date(2027, 1, 10), [
    { month: 12, year: 2026, grossPay: 27000 },
    { month: 12, year: 2027, grossPay: 99999 },
    { month: 1, year: 2027, grossPay: 24300 },
  ]);

  expect(screen.getByRole("heading", { name: "January 2027 payroll" })).toBeInTheDocument();
  expect(screen.getByText("10.0% less than December")).toBeInTheDocument();
});

it.each([
  ["the month before has no payroll", [{ month: 10, year: 2026, grossPay: 24000 }, { month: 12, year: 2026, grossPay: 27000 }]],
  ["the month shown has no payroll", [{ month: 11, year: 2026, grossPay: 26700 }]],
])("shows no comparison when %s", (_, months) => {
  renderDashboard(new Date(2027, 0, 2), months);

  expect(screen.getByText("Salary and allowances")).toBeInTheDocument();
  expect(screen.queryByText(/than|same as/)).not.toBeInTheDocument();
});

it.each([
  ["false", "FINALIZED", "View payslips", ["Share payslips", "Ready to share", "Locked. Payslips are ready to share."]],
  ["false", "DRAFT", "Review and finalize", ["Share payslips", "After finalizing", "Not finalized yet. The figures can still change."]],
  ["true", "FINALIZED", "Send payslips", ["Ready to send", "Locked. Payslips can be emailed."]],
  ["true", "DRAFT", "Review and finalize", ["Send payslips", "Not finalized yet. Payslips cannot be sent until it is."]],
] as const)("with payslip email %s and a %s run, offers %s", (emailEnabled, status, button, texts) => {
  vi.stubEnv("VITE_PAYSLIP_EMAIL_ENABLED", emailEnabled);
  renderDashboard(new Date(2027, 0, 2), [{ month: 12, year: 2026, grossPay: 27000, status }]);

  expect(screen.getByRole("link", { name: button })).toBeInTheDocument();
  texts.forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
  if (emailEnabled === "false") expect(screen.queryByText(/send|email/i)).not.toBeInTheDocument();
});

it("mentions sharing rather than sending before the first payroll while email is off", () => {
  vi.stubEnv("VITE_PAYSLIP_EMAIL_ENABLED", "false");
  renderDashboard(new Date(2027, 0, 2), []);

  expect(screen.getByText("Share payslips")).toBeInTheDocument();
  expect(screen.queryByText(/send|email/i)).not.toBeInTheDocument();
});
