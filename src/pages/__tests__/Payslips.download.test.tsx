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

afterEach(() => vi.restoreAllMocks());

it("names the downloaded PDF after the employee and month", async () => {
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
  URL.createObjectURL = vi.fn(() => "blob:pdf");
  URL.revokeObjectURL = vi.fn();
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });

  render(<MemoryRouter><Payslips /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Download PDF" }));

  await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("PDF downloaded"));
  expect(downloads).toEqual(["payslip-Raj-Kumar-a-l-Subramaniam-2026-03.pdf"]);
});
