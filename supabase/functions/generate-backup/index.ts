import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

// Escape a single CSV cell. Neutralizes spreadsheet formula injection: a cell
// whose text begins with = + - @ (or a leading tab/CR) is executed as a formula
// by Excel/Sheets, so we prefix it with a single quote. Also doubles quotes.
function csvCell(value: unknown): string {
  let str = typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function jsonToCsv(data: Record<string, unknown>[]): string {
  if (!data.length) return "";
  // Union of keys across all rows (not just the first), so rows with extra
  // columns are not silently truncated.
  const headers = Array.from(
    data.reduce<Set<string>>((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set<string>()),
  );
  const rows = data.map((row) => headers.map((h) => csvCell(row[h])).join(","));
  return [headers.map(csvCell).join(","), ...rows].join("\n");
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Auth client to identify the caller.
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Service client for data access, explicitly scoped to this user's rows.
    const adminClient = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const format: string = body.format === "csv" ? "csv" : "json";

    const [employeesRes, payrollRunsRes, payslipsRes, profileRes] = await Promise.all([
      adminClient.from("employees").select("*").eq("user_id", user.id),
      adminClient.from("payroll_runs").select("*").eq("user_id", user.id),
      adminClient.from("payslips").select("*").eq("user_id", user.id),
      adminClient.from("profiles").select("*").eq("id", user.id).single(),
    ]);

    const firstError = employeesRes.error || payrollRunsRes.error || payslipsRes.error || profileRes.error;
    if (firstError) {
      throw new Error(`Failed to read data: ${firstError.message}`);
    }

    const backupData = {
      exported_at: new Date().toISOString(),
      profile: profileRes.data,
      employees: employeesRes.data || [],
      payroll_runs: payrollRunsRes.data || [],
      payslips: payslipsRes.data || [],
    };

    let fileContent: string;
    let fileName: string;
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

    if (format === "csv") {
      const sections = [
        `# ZENTRAPAY BACKUP - ${backupData.exported_at}\n`,
        `\n## EMPLOYEES\n${jsonToCsv(backupData.employees)}`,
        `\n\n## PAYROLL RUNS\n${jsonToCsv(backupData.payroll_runs)}`,
        `\n\n## PAYSLIPS\n${jsonToCsv(backupData.payslips)}`,
      ];
      fileContent = sections.join("");
      fileName = `backup-${timestamp}.csv`;
    } else {
      fileContent = JSON.stringify(backupData, null, 2);
      fileName = `backup-${timestamp}.json`;
    }

    const filePath = `${user.id}/${fileName}`;
    const bytes = new TextEncoder().encode(fileContent);
    const fileBlob = new Blob([bytes], { type: format === "csv" ? "text/csv" : "application/json" });

    const { error: uploadError } = await adminClient.storage
      .from("backups")
      .upload(filePath, fileBlob, { contentType: format === "csv" ? "text/csv" : "application/json" });

    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`);
    }

    const { error: insertError } = await adminClient.from("backups").insert({
      user_id: user.id,
      file_name: fileName,
      format,
      file_size: bytes.length,
      storage_path: filePath,
      status: "completed",
    });

    if (insertError) {
      throw new Error(`Insert failed: ${insertError.message}`);
    }

    return new Response(
      JSON.stringify({ success: true, file_name: fileName, format }),
      { headers: { ...cors, "Content-Type": "application/json" } },
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...cors, "Content-Type": "application/json" } },
    );
  }
});
