import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No authorization" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const body = await req.json();
    const backupData = body.backup;

    if (!backupData || !backupData.employees || !backupData.payroll_runs || !backupData.payslips) {
      return new Response(
        JSON.stringify({ error: "Invalid backup file format. Expected JSON with employees, payroll_runs, and payslips arrays." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Delete existing data in correct order (payslips first due to foreign keys)
    await adminClient.from("payslips").delete().eq("user_id", user.id);
    await adminClient.from("payroll_runs").delete().eq("user_id", user.id);
    await adminClient.from("employees").delete().eq("user_id", user.id);

    // Restore employees
    if (backupData.employees.length > 0) {
      const employees = backupData.employees.map((e: any) => ({
        ...e,
        user_id: user.id,
      }));
      const { error: empError } = await adminClient.from("employees").insert(employees);
      if (empError) throw new Error(`Failed to restore employees: ${empError.message}`);
    }

    // Restore payroll runs
    if (backupData.payroll_runs.length > 0) {
      const runs = backupData.payroll_runs.map((r: any) => ({
        ...r,
        user_id: user.id,
      }));
      const { error: runError } = await adminClient.from("payroll_runs").insert(runs);
      if (runError) throw new Error(`Failed to restore payroll runs: ${runError.message}`);
    }

    // Restore payslips
    if (backupData.payslips.length > 0) {
      const slips = backupData.payslips.map((s: any) => ({
        ...s,
        user_id: user.id,
      }));
      const { error: slipError } = await adminClient.from("payslips").insert(slips);
      if (slipError) throw new Error(`Failed to restore payslips: ${slipError.message}`);
    }

    // Restore profile if present
    if (backupData.profile) {
      const { exported_at, ...profileData } = backupData.profile;
      await adminClient
        .from("profiles")
        .update({
          company_name: profileData.company_name || "",
          company_registration: profileData.company_registration || "",
          company_address: profileData.company_address || "",
          name: profileData.name || "",
        })
        .eq("id", user.id);
    }

    return new Response(
      JSON.stringify({
        success: true,
        restored: {
          employees: backupData.employees.length,
          payroll_runs: backupData.payroll_runs.length,
          payslips: backupData.payslips.length,
        },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
