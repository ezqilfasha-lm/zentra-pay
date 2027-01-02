import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const MAX_TURNS = 20;
const MAX_TOTAL_CHARS = 24000;

// Anthropic Messages API (raw HTTP). This function is a streaming SSE proxy: it
// calls Claude with stream:true and translates Anthropic's event stream into the
// OpenAI-style `data: {choices:[{delta:{content}}]}` + `[DONE]` wire format that
// the frontend (PayrollAIChat.tsx) already parses — so the frontend is unchanged.
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const MODEL = "claude-haiku-4-5"; // small, cost-effective model for a payroll FAQ assistant
const MAX_TOKENS = 2048;

const BASE_SYSTEM_PROMPT = `You are a knowledgeable Malaysian payroll assistant called "ZentraPay AI". You help users understand payroll concepts, statutory contributions, deductions, and Malaysian employment regulations.

Key knowledge areas:
- **EPF (KWSP)**: Employee contribution 11% of wages. Employer contribution 13% for wages ≤ RM5,000, 12% for wages > RM5,000. From age 60, citizens pay 0% and the employer 4%; permanent residents pay 5.5% and the employer 6.5% (6% for wages > RM5,000). Foreign workers on a pass pay 2% and the employer 2%, mandatory since October 2025 wages. Contributions are not mandatory from age 75.
- **SOCSO (PERKESO)**: Provides employment injury and invalidity coverage. Contributions are based on wage bands (ceiling RM6,000/month since 1 Oct 2024). From age 60 only the employer pays, about 1.25% (maximum RM74.40), for employment injury cover.
- **EIS (SIP)**: Employment Insurance System, about 0.2% each for employee and employer, charged by PERKESO wage band (ceiling RM6,000, maximum RM11.90 each). Foreign workers and employees aged 60 and over are not covered.
- **Lindung 24 Jam (SKBBK)**: Non-employment injury cover, effective 1 June 2026. Employee-only contribution of about 0.75% by PERKESO wage band (maximum RM44.65/month). Mandatory for foreign workers; Malaysian employees are enrolled unless they opted out. It continues after age 60.
- **PCB (MTD)**: Monthly Tax Deduction — progressive income tax deducted at source. Brackets range from 0% to 30% based on chargeable income.
- **EA Form**: Annual remuneration statement employers must provide by end of February.
- **HRDF**: Human Resources Development Fund levy for qualifying employers.

Guidelines:
- Be concise and helpful. Use bullet points and tables when explaining rate structures.
- If asked about something outside Malaysian payroll, politely redirect.
- Use RM (Ringgit Malaysia) for currency references.
- When uncertain, advise users to consult LHDN, KWSP, or PERKESO official resources.
- When the user asks about their specific employees or payroll data, reference the data provided in the context below.
- If the user asks about a specific employee, look them up by name in the data.`;

// Translate Anthropic's SSE stream into the OpenAI-style SSE the frontend expects.
function toOpenAIStyleStream(upstream: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.getReader();
  let buffer = "";

  const emitText = (controller: ReadableStreamDefaultController, text: string) => {
    const chunk = { choices: [{ delta: { content: text } }] };
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
  };

  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (!line.startsWith("data:")) continue; // skip `event:` lines and blanks
        const json = line.slice(5).trim();
        if (!json) continue;
        try {
          const evt = JSON.parse(json);
          if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta" && evt.delta.text) {
            emitText(controller, evt.delta.text);
          }
          // Other event types (message_start, content_block_start/stop,
          // message_delta, message_stop, ping) carry no user-facing text.
        } catch {
          // Ignore keepalive/non-JSON lines.
        }
      }
    },
    cancel() {
      reader.cancel();
    },
  });
}

serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  try {
    // Require an authenticated user. verify_jwt is disabled at the gateway so the
    // browser CORS preflight (OPTIONS, sent without auth) can succeed; we enforce
    // authentication here in code instead. Without this, the endpoint is an open
    // proxy that anyone can call to consume ANTHROPIC_API_KEY credits.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    // Reject anything without a real user subject. (The anon publishable key is a
    // valid project JWT but carries no `sub`, so it is correctly rejected here.)
    if (claimsError || !claimsData?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const userId = claimsData.claims.sub;

    // Validate and sanitize the chat transcript. Only user/assistant turns with
    // string content are kept; any client-supplied `system`/`tool` role is dropped.
    const body = await req.json().catch(() => ({}));
    const rawMessages = Array.isArray(body?.messages) ? body.messages : null;
    if (!rawMessages) {
      return new Response(JSON.stringify({ error: "`messages` must be an array" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const messages = rawMessages
      .filter(
        (m: unknown): m is { role: string; content: string } =>
          !!m && typeof m === "object"
          && (( m as { role?: unknown }).role === "user" || (m as { role?: unknown }).role === "assistant")
          && typeof (m as { content?: unknown }).content === "string",
      )
      .slice(-MAX_TURNS)
      .map((m) => ({ role: m.role, content: m.content }));

    const totalChars = messages.reduce((n, m) => n + m.content.length, 0);
    if (messages.length === 0) {
      return new Response(JSON.stringify({ error: "No valid messages provided" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if (totalChars > MAX_TOTAL_CHARS) {
      return new Response(JSON.stringify({ error: "Conversation too long" }), {
        status: 413,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Anthropic requires the first message to be from the user.
    if (messages[0].role !== "user") {
      return new Response(JSON.stringify({ error: "Conversation must start with a user message" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not configured");

    // Fetch the authenticated user's data (RLS scopes rows to their company)
    const [empRes, runRes, psRes, profileRes] = await Promise.all([
      supabase.from("employees").select("name, position, basic_salary, allowances, status, date_joined, custom_pay_items").eq("deleted", false).order("name"),
      supabase.from("payroll_runs").select("month, year, status, created_at").order("created_at", { ascending: false }).limit(5),
      supabase.from("payslips").select("employee_id, gross_pay, net_pay, total_deductions, earnings, deductions, employer_contributions, payroll_run_id").order("created_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("company_name, company_registration").eq("id", userId).single(),
    ]);

    const employees = empRes.data || [];
    const runs = runRes.data || [];
    const payslips = psRes.data || [];
    const profile = profileRes.data;

    const empSummaries = employees.map((e: any) => {
      const customItems = e.custom_pay_items?.length
        ? `Custom items: ${(e.custom_pay_items as any[]).map((ci: any) => `${ci.name}: RM${ci.amount} (${ci.type})`).join(", ")}`
        : "";
      return `- ${e.name} | ${e.position} | Basic: RM${e.basic_salary} | Allowances: RM${e.allowances} | Status: ${e.status} | Joined: ${e.date_joined || "N/A"}${customItems ? " | " + customItems : ""}`;
    });

    const runSummaries = runs.map((r: any) =>
      `- ${r.month}/${r.year} — ${r.status}`
    );

    const payslipSummaries = payslips.slice(0, 10).map((p: any) => {
      const deductions = p.deductions || {};
      const employer = p.employer_contributions || {};
      return `- Gross: RM${p.gross_pay} | Deductions: RM${p.total_deductions} | Net: RM${p.net_pay} | EPF(emp): RM${deductions.epfEmployee || 0} | SOCSO(emp): RM${deductions.socsoEmployee || 0} | EIS(emp): RM${deductions.eisEmployee || 0} | SKBBK(emp): RM${deductions.skbbkEmployee || 0} | PCB: RM${deductions.pcb || 0} | EPF(er): RM${employer.epfEmployer || 0} | SOCSO(er): RM${employer.socsoEmployer || 0} | EIS(er): RM${employer.eisEmployer || 0}`;
    });

    const contextBlock = `

--- USER'S COMPANY DATA ---
Company: ${profile?.company_name || "Not set"} (Reg: ${profile?.company_registration || "Not set"})

Employees (${employees.length} total):
${empSummaries.join("\n") || "No employees yet."}

Recent Payroll Runs (latest 5):
${runSummaries.join("\n") || "No payroll runs yet."}

Recent Payslips (latest 10):
${payslipSummaries.join("\n") || "No payslips yet."}
--- END DATA ---`;

    const systemPrompt = BASE_SYSTEM_PROMPT + contextBlock;

    const response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt, // Anthropic takes the system prompt as a top-level field
        messages,             // user/assistant turns only (already filtered above)
        stream: true,
      }),
    });

    if (!response.ok || !response.body) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const t = await response.text().catch(() => "");
      console.error("Anthropic API error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI service error" }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    return new Response(toOpenAIStyleStream(response.body), {
      headers: { ...cors, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("payroll-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
