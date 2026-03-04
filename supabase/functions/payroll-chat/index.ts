import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `You are a knowledgeable Malaysian payroll assistant called "PayrollPay AI". You help users understand payroll concepts, statutory contributions, deductions, and Malaysian employment regulations.

Key knowledge areas:
- **EPF (KWSP)**: Employee contribution 11% of wages. Employer contribution 13% for wages ≤ RM5,000, 12% for wages > RM5,000.
- **SOCSO (PERKESO)**: Provides employment injury and invalidity coverage. Contributions are based on wage bands (ceiling RM5,000/month for Employment Injury, RM5,000 for Invalidity).
- **EIS (SIP)**: Employment Insurance System at 0.2% each for employee and employer (wage ceiling RM5,000).
- **PCB (MTD)**: Monthly Tax Deduction — progressive income tax deducted at source. Brackets range from 0% to 30% based on chargeable income.
- **EA Form**: Annual remuneration statement employers must provide by end of February.
- **HRDF**: Human Resources Development Fund levy for qualifying employers.

Guidelines:
- Be concise and helpful. Use bullet points and tables when explaining rate structures.
- If asked about something outside Malaysian payroll, politely redirect.
- Use RM (Ringgit Malaysia) for currency references.
- When uncertain, advise users to consult LHDN, KWSP, or PERKESO official resources.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI usage limit reached. Please add credits to continue." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI service error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("payroll-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
