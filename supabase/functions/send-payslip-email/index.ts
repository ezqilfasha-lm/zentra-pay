import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const RESEND_API_URL = "https://api.resend.com/emails";

// Escape text for safe interpolation into HTML (prevents markup/script injection
// via caller-controlled companyName / employeeName / pdfUrl).
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Strip characters that could break out of the From display name.
function sanitizeHeaderText(value: unknown, max = 120): string {
  return String(value ?? "")
    .replace(/[\r\n<>"]/g, " ")
    .trim()
    .slice(0, max);
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    // Verified sender address. Set RESEND_FROM_EMAIL to an address on the client's
    // verified Resend domain. Falls back to Resend's sandbox address, which only
    // delivers to the Resend account owner.
    const FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

    // --- Auth: require a real authenticated user (not the public anon key) ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    // Require a real user subject. The anon publishable key is a valid project JWT
    // but carries no `sub`; without this check the endpoint was an open email relay.
    if (claimsError || !claimsData?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const {
      employeeName,
      employeeEmail,
      companyName,
      payslipMonth,
      payslipYear,
      pdfUrl,
      netPay,
    } = await req.json();

    if (!employeeEmail || !pdfUrl || !companyName) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: employeeEmail, pdfUrl, companyName" }),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }

    // Basic recipient sanity check.
    if (typeof employeeEmail !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(employeeEmail)) {
      return new Response(JSON.stringify({ error: "Invalid recipient email" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // The payslip link must point at THIS project's Supabase storage over https,
    // so the branded email cannot be turned into a link to an arbitrary domain.
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(String(pdfUrl));
    } catch {
      return new Response(JSON.stringify({ error: "Invalid pdfUrl" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const expectedHost = new URL(SUPABASE_URL).host;
    if (parsedUrl.protocol !== "https:" || parsedUrl.host !== expectedHost) {
      return new Response(JSON.stringify({ error: "pdfUrl must be a Supabase storage URL for this project" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const monthIdx = Number(payslipMonth);
    const periodLabel = `${monthNames[monthIdx] || ""} ${payslipYear ? escapeHtml(payslipYear) : ""}`.trim();

    const safeCompany = escapeHtml(companyName);
    const safeEmployee = escapeHtml(employeeName || "Employee");
    const safePdfUrl = escapeHtml(parsedUrl.toString());
    const netPayNum = Number(netPay);
    const netPayBlock = Number.isFinite(netPayNum) && netPayNum > 0
      ? `RM ${netPayNum.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`
      : "";

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f9;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background-color:#1a3a6b;padding:32px 40px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">${safeCompany}</h1>
              <p style="margin:8px 0 0;color:rgba(255,255,255,0.7);font-size:13px;">Payslip Notification</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              <p style="margin:0 0 20px;color:#333;font-size:15px;line-height:1.6;">
                Dear <strong>${safeEmployee}</strong>,
              </p>
              <p style="margin:0 0 20px;color:#555;font-size:14px;line-height:1.6;">
                Your payslip for <strong>${periodLabel}</strong> is now available. Please find the details below.
              </p>

              ${netPayBlock ? `
              <!-- Net Pay Highlight -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td style="background-color:#f0f4f8;border-radius:8px;padding:20px;text-align:center;border:1px solid #d0d9e6;">
                    <p style="margin:0;color:#888;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;">Net Salary Payable</p>
                    <p style="margin:8px 0 0;color:#1a3a6b;font-size:28px;font-weight:800;font-family:'Courier New',monospace;">${netPayBlock}</p>
                  </td>
                </tr>
              </table>
              ` : ""}

              <!-- Download Button -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr>
                  <td align="center">
                    <a href="${safePdfUrl}" target="_blank" style="display:inline-block;background-color:#1a3a6b;color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:8px;font-size:15px;font-weight:600;letter-spacing:0.5px;">
                      📄 View &amp; Download Payslip
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;color:#888;font-size:12px;line-height:1.5;text-align:center;">
                You can also scan the QR code on your payslip to download the PDF directly on your mobile device.
              </p>

              <!-- Divider -->
              <hr style="border:none;border-top:1px solid #eee;margin:28px 0;">

              <p style="margin:0;color:#555;font-size:14px;line-height:1.6;">
                If you have any questions regarding your payslip, please contact the HR department.
              </p>
              <p style="margin:16px 0 0;color:#555;font-size:14px;">
                Best regards,<br>
                <strong>${safeCompany} HR Team</strong>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8f9fb;padding:20px 40px;text-align:center;border-top:1px solid #eee;">
              <p style="margin:0;color:#aaa;font-size:11px;">
                This is an automated payslip notification from ${safeCompany}. Please do not reply to this email.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const fromName = sanitizeHeaderText(companyName) || "ZentraPay";

    const resendRes = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${fromName} <${FROM_EMAIL}>`,
        to: [employeeEmail],
        subject: `Your Payslip for ${periodLabel} — ${fromName}`,
        html: emailHtml,
      }),
    });

    const resendText = await resendRes.text();
    let resendData: any = {};
    try {
      resendData = resendText ? JSON.parse(resendText) : {};
    } catch {
      resendData = { raw: resendText };
    }

    if (!resendRes.ok) {
      console.error("Resend API error:", resendRes.status, resendData);
      throw new Error(`Resend API error [${resendRes.status}]`);
    }

    return new Response(
      JSON.stringify({ success: true, messageId: resendData.id }),
      { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
    );
  } catch (error: unknown) {
    console.error("Error sending payslip email:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { status: 500, headers: { ...cors, "Content-Type": "application/json" } },
    );
  }
});
