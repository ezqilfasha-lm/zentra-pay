import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { describeSendFailure, EMAIL_NOT_SET_UP, isEmailAddress, parsePayslipLink } from "../_shared/payslipEmail.ts";

const RESEND_API_URL = "https://api.resend.com/emails";

// Escape text for safe interpolation into HTML (prevents markup/script injection
// via company names, employee names or pdfUrl).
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

  const reply = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return reply(401, { error: "Please sign in again." });

    const supabase = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user?.email) return reply(401, { error: "Please sign in again." });

    const { employeeEmail, pdfUrl } = await req.json();
    if (!isEmailAddress(employeeEmail)) return reply(400, { error: "Please enter a valid email address." });

    const link = parsePayslipLink(pdfUrl, SUPABASE_URL);
    if (!link) return reply(400, { error: "This payslip link is not valid. Please try again." });

    const { data: isAdmin, error: adminError } = await supabase.rpc("is_company_admin", { _company_id: link.companyId });
    if (adminError) throw adminError;
    if (!isAdmin) return reply(403, { error: "Only company admins can email payslips." });

    const { data: payslip, error: payslipError } = await supabase
      .from("payslips")
      .select("net_pay, employees(name), companies(name), payroll_runs(month, year, status)")
      .eq("id", link.payslipId)
      .eq("company_id", link.companyId)
      .maybeSingle();
    if (payslipError) throw payslipError;
    if (!payslip) return reply(404, { error: "This payslip no longer exists." });
    if (payslip.payroll_runs?.status !== "FINALIZED") {
      return reply(409, { error: "Finalize the payroll before emailing payslips." });
    }

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) return reply(503, { error: EMAIL_NOT_SET_UP });
    // Resend's sandbox address only delivers to the Resend account owner.
    const FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";

    const companyName = payslip.companies?.name;
    const employeeName = payslip.employees?.name;
    const { month: payslipMonth, year: payslipYear } = payslip.payroll_runs;
    const netPay = payslip.net_pay;

    const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const monthIdx = Number(payslipMonth);
    const periodLabel = `${monthNames[monthIdx] || ""} ${payslipYear ? escapeHtml(payslipYear) : ""}`.trim();

    const safeCompany = escapeHtml(companyName);
    const safeEmployee = escapeHtml(employeeName || "Employee");
    const safePdfUrl = escapeHtml(link.url);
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
                This link works for 7 days.
              </p>

              <!-- Divider -->
              <hr style="border:none;border-top:1px solid #eee;margin:28px 0;">

              <p style="margin:0;color:#555;font-size:14px;line-height:1.6;">
                If you have any questions regarding your payslip, reply to this email to reach the HR department.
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
                This payslip notification was sent by ${safeCompany}.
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
        reply_to: user.email,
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
      return reply(502, { error: describeSendFailure(resendRes.status, resendData.message) });
    }

    return reply(200, { success: true, messageId: resendData.id });
  } catch (error: unknown) {
    console.error("Error sending payslip email:", error);
    return reply(500, { error: "The email could not be sent. Please try again." });
  }
});
