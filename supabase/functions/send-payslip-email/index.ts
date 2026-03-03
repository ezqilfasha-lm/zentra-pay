import { corsHeaders } from "../_shared/cors.ts";

const RESEND_API_URL = "https://api.resend.com/emails";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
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
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate QR code as inline SVG using a simple QR generation approach
    // We'll include the PDF link directly instead of embedding a QR image
    const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const periodLabel = `${monthNames[payslipMonth] || ""} ${payslipYear || ""}`.trim();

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
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">${companyName}</h1>
              <p style="margin:8px 0 0;color:rgba(255,255,255,0.7);font-size:13px;">Payslip Notification</p>
            </td>
          </tr>
          
          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              <p style="margin:0 0 20px;color:#333;font-size:15px;line-height:1.6;">
                Dear <strong>${employeeName || "Employee"}</strong>,
              </p>
              <p style="margin:0 0 20px;color:#555;font-size:14px;line-height:1.6;">
                Your payslip for <strong>${periodLabel}</strong> is now available. Please find the details below.
              </p>

              ${netPay ? `
              <!-- Net Pay Highlight -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td style="background-color:#f0f4f8;border-radius:8px;padding:20px;text-align:center;border:1px solid #d0d9e6;">
                    <p style="margin:0;color:#888;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;">Net Salary Payable</p>
                    <p style="margin:8px 0 0;color:#1a3a6b;font-size:28px;font-weight:800;font-family:'Courier New',monospace;">RM ${Number(netPay).toLocaleString("en-MY", { minimumFractionDigits: 2 })}</p>
                  </td>
                </tr>
              </table>
              ` : ""}

              <!-- Download Button -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr>
                  <td align="center">
                    <a href="${pdfUrl}" target="_blank" style="display:inline-block;background-color:#1a3a6b;color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:8px;font-size:15px;font-weight:600;letter-spacing:0.5px;">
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
                <strong>${companyName} HR Team</strong>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="background-color:#f8f9fb;padding:20px 40px;text-align:center;border-top:1px solid #eee;">
              <p style="margin:0;color:#aaa;font-size:11px;">
                This is an automated payslip notification from ${companyName}. Please do not reply to this email.
              </p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const resendRes = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${companyName} <onboarding@resend.dev>`,
        to: [employeeEmail],
        subject: `Your Payslip for ${periodLabel} — ${companyName}`,
        html: emailHtml,
      }),
    });

    const resendData = await resendRes.json();

    if (!resendRes.ok) {
      console.error("Resend API error:", resendData);
      throw new Error(`Resend API error [${resendRes.status}]: ${JSON.stringify(resendData)}`);
    }

    return new Response(
      JSON.stringify({ success: true, messageId: resendData.id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error sending payslip email:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
