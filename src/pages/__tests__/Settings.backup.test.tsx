import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Settings from "@/pages/Settings";
import { defaultStatutoryConfig } from "@/domain/seedData";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), or: vi.fn(), error: vi.fn(), success: vi.fn(), fetchAll: vi.fn() }));

vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success, info: vi.fn() } }));
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/RolesPermissions", () => ({ RolesPermissions: () => null }));
vi.mock("@/components/PayslipDesignSettings", () => ({ PayslipDesignSettings: () => null }));
vi.mock("@/contexts/AuthContext", () => {
  const auth = { user: { id: "u1", email: "admin@example.com" }, activeCompanyId: "a", isSuperAdmin: true };
  return { useAuth: () => auth };
});
vi.mock("@/stores/payrollStore", () => ({
  usePayrollStore: () => ({ statutoryConfig: defaultStatutoryConfig, fetchAll: mocks.fetchAll }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const query = (table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      or: (filter: string) => {
        mocks.or(filter);
        return chain;
      },
      limit: () => Promise.resolve({ data: [], error: null }),
      single: () => Promise.resolve({ data: { name: table === "companies" ? "Clinic A" : "Admin" }, error: null }),
    };
    return chain;
  };
  return { supabase: { from: query, functions: { invoke: mocks.invoke } } };
});

const backup = { company_id: "a", company_name: "Clinic A", employees: [{}], payroll_runs: [], payslips: [] };

async function upload(content: unknown) {
  const { container } = render(<Settings />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Upload Backup File" })).toBeEnabled());
  const text = JSON.stringify(content);
  const file = new File([text], "backup.json");
  file.text = () => Promise.resolve(text);
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
}

describe("Settings backups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoke.mockResolvedValue({
      data: { file_name: "f", restored: { employees: 1, payroll_runs: 0, payslips: 0 } },
      error: null,
    });
  });

  it("backs up the open company and does not promise automatic backups", async () => {
    render(<Settings />);
    fireEvent.click(screen.getByRole("button", { name: "Generate Backup Now" }));
    await waitFor(() =>
      expect(mocks.invoke).toHaveBeenCalledWith("generate-backup", { body: { format: "json", company_id: "a" } }),
    );
    expect(mocks.or).toHaveBeenCalledWith("company_id.eq.a,company_id.is.null");
    expect(screen.queryByText(/backups run daily/i)).not.toBeInTheDocument();
  });

  it("names the company before restoring it", async () => {
    await upload(backup);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("replace all employees, payroll runs and payslips of Clinic A");
    expect(mocks.invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, Restore Clinic A" }));
    await waitFor(() =>
      expect(mocks.invoke).toHaveBeenCalledWith("restore-backup", { body: { backup, company_id: "a" } }),
    );
  });

  it("refuses a backup of another company", async () => {
    await upload({ ...backup, company_id: "b", company_name: "Clinic B" });
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("belongs to Clinic B")));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
