export interface CompanyBackup {
  exported_at: string;
  company_id: string;
  company_name: string;
  employees: Record<string, unknown>[];
  payroll_runs: Record<string, unknown>[];
  payslips: Record<string, unknown>[];
}

export function backupFileName(companyName: string, exportedAt: string, format: string): string {
  const slug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `backup-${slug || "company"}-${exportedAt.replace(/[^0-9a-z]+/gi, "-")}.${format}`;
}

export function backupProblem(backup: unknown, companyId: string | null): string | null {
  const data = backup as Partial<CompanyBackup> | null;
  if (!Array.isArray(data?.employees) || !Array.isArray(data.payroll_runs) || !Array.isArray(data.payslips)) {
    return "Invalid backup file format";
  }
  if (!companyId) return "Select a company first";
  if (!data.company_id) {
    return "This backup is too old to restore. It does not say which company it belongs to and may be incomplete.";
  }
  if (data.company_id !== companyId) {
    return `This backup belongs to ${data.company_name || "another company"}, not the company you have open.`;
  }
  return null;
}
