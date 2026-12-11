import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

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
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // User-context client: auth.uid() inside restore_user_backup() resolves to this
    // caller, so a user can only ever restore into their own rows.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const backupData = body?.backup;

    if (
      !backupData ||
      !Array.isArray(backupData.employees) ||
      !Array.isArray(backupData.payroll_runs) ||
      !Array.isArray(backupData.payslips)
    ) {
      return new Response(
        JSON.stringify({ error: "Invalid backup file format. Expected JSON with employees, payroll_runs and payslips arrays." }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }

    // Delegate the destructive wipe+restore to a SECURITY DEFINER function that runs
    // it as a single transaction with an explicit column whitelist (see migration
    // 20260725100007). On any error nothing is deleted — no partial-loss window.
    const { data, error } = await userClient.rpc("restore_user_backup", {
      _payload: backupData,
    });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ success: true, restored: data }),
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
