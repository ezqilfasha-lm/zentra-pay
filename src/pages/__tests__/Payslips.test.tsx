import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Payslips from "@/pages/Payslips";
import { defaultPayslipDesign } from "@/domain/payslipDesign";
import { createEmployee, createPayrollRun, createPayslip } from "@/test-utils";

const mocks = vi.hoisted(() => ({ store: {} as Record<string, unknown>, success: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: mocks.success, error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() } }));
vi.mock("html2canvas", () => ({ default: async () => ({ width: 794, height: 1123, toDataURL: () => "data:image/png;base64," }) }));
vi.mock("jspdf", () => ({
  default: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    addImage() {}
    output() {
      return new Blob(["pdf"]);
    }
  },
}));
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ activeCompanyId: "a", role: "admin" }) }));
vi.mock("@/stores/payrollStore", () => ({ usePayrollStore: () => mocks.store }));
vi.mock("@/integrations/supabase/client", () => {
  const query = { select: () => query, eq: () => query, single: async () => ({ data: { name: "Demo Clinic" } }) };
  return { supabase: { from: () => query } };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const renderFinalizedPayslip = () => {
  const run = createPayrollRun({ month: 3, year: 2026, status: "FINALIZED" });
  const employee = createEmployee({ name: "Raj Kumar a/l Subramaniam" });
  Object.assign(mocks.store, {
    payrollRuns: [run],
    payslips: [createPayslip({ payrollRunId: run.id, employeeId: employee.id, employee })],
    payslipDesign: defaultPayslipDesign,
    fetchAll: vi.fn(),
    finalizePayrollRun: vi.fn(),
    initialized: true,
    loading: false,
  });
  render(<MemoryRouter><Payslips /></MemoryRouter>);
};

it("names the downloaded PDF after the employee and month", async () => {
  URL.createObjectURL = vi.fn(() => "blob:pdf");
  URL.revokeObjectURL = vi.fn();
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });

  renderFinalizedPayslip();
  fireEvent.click(await screen.findByRole("button", { name: "Download PDF" }));

  await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("PDF downloaded"));
  expect(downloads).toEqual(["payslip-Raj-Kumar-a-l-Subramaniam-2026-03.pdf"]);
});

it("hides the email option but keeps sharing while payslip email is off", async () => {
  vi.stubEnv("VITE_PAYSLIP_EMAIL_ENABLED", "false");
  renderFinalizedPayslip();

  expect(await screen.findByRole("button", { name: "Share PDF" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Email Payslip" })).not.toBeInTheDocument();
});

it("offers the email option once payslip email is switched on", async () => {
  vi.stubEnv("VITE_PAYSLIP_EMAIL_ENABLED", "true");
  renderFinalizedPayslip();

  expect(await screen.findByRole("button", { name: "Email Payslip" })).toBeEnabled();
});
