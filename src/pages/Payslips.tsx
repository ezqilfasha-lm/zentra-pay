import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Eye, ArrowLeft, Share2, Copy, Check, Mail, Send, Loader2, Lock, Square } from "lucide-react";
import { PayslipDocument } from "@/components/PayslipDocument";
import type { Payslip } from "@/domain/types";
import { sortRunsNewestFirst } from "@/domain/payrollRunOrder";
import { payslipEmployeePosition } from "@/domain/payslipEmployee";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// The payslips bucket is private (migration 20260725100004). Objects live under a
// per-company folder and are shared via short-lived signed URLs, not public URLs.
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function storagePath(companyId: string, payslipId: string) {
  return `${companyId}/${payslipId}.pdf`;
}

const Payslips = () => {
  const { payrollRuns, payslips, fetchAll, finalizePayrollRun, initialized, loading } = usePayrollStore();
  const [searchParams] = useSearchParams();
  const [selectedRun, setSelectedRun] = useState("");
  const [selectedPayslip, setSelectedPayslip] = useState<Payslip | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pdfUploaded, setPdfUploaded] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | undefined>(undefined);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailAddress, setEmailAddress] = useState("");
  const [emailStage, setEmailStage] = useState<"idle" | "preparing" | "stopping" | "sending">("idle");
  const emailStopRequested = useRef(false);
  const emailRequestStarted = useRef(false);
  const [companyName, setCompanyName] = useState("");
  const [companyRegistration, setCompanyRegistration] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const payslipRef = useRef<HTMLDivElement>(null);

  const { activeCompanyId } = useAuth();

  useEffect(() => {
    fetchAll(activeCompanyId);
    setSelectedRun("");
    setSelectedPayslip(null);
  }, [activeCompanyId, fetchAll]);

  const sortedPayrollRuns = useMemo(() => sortRunsNewestFirst(payrollRuns), [payrollRuns]);

  // Fetch company details from companies table, tenant-aware
  useEffect(() => {
    let cancelled = false;
    if (!activeCompanyId) { setCompanyName(""); setCompanyRegistration(""); setCompanyAddress(""); return; }
    supabase
      .from("companies")
      .select("name, registration_number, address")
      .eq("id", activeCompanyId)
      .single()
      .then(({ data }) => {
        if (!cancelled) {
          setCompanyName(data?.name || "");
          setCompanyRegistration(data?.registration_number || "");
          setCompanyAddress(data?.address || "");
        }
      });
    return () => { cancelled = true; };
  }, [activeCompanyId]);
  useEffect(() => {
    if (initialized && sortedPayrollRuns.length > 0 && !selectedRun) {
      const defaultRun = searchParams.get("run") || sortedPayrollRuns[0]?.id || "";
      setSelectedRun(defaultRun);
    }
  }, [initialized, sortedPayrollRuns, searchParams, selectedRun]);

  const runPayslips = payslips.filter((p) => p.payrollRunId === selectedRun);
  const run = payrollRuns.find((r) => r.id === selectedRun);
  const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;

  // Each payslip starts with a fresh share state.
  useEffect(() => {
    setPdfUploaded(false);
    setShareUrl(undefined);
    setCopiedLink(false);
  }, [selectedPayslip?.id]);

  const generatePdfBlob = useCallback(async (): Promise<Blob | null> => {
    if (!payslipRef.current) return null;
    const canvas = await html2canvas(payslipRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
    return pdf.output("blob");
  }, []);

  const uploadPdf = useCallback(async (blob: Blob): Promise<string> => {
    if (!activeCompanyId || !selectedPayslip) throw new Error("No active company selected");
    const path = storagePath(activeCompanyId, selectedPayslip.id);
    const { error } = await supabase.storage
      .from("payslips")
      .upload(path, blob, { contentType: "application/pdf", upsert: true });
    if (error) throw error;
    return path;
  }, [activeCompanyId, selectedPayslip]);

  const createSignedLink = useCallback(async (path: string): Promise<string> => {
    const { data, error } = await supabase.storage
      .from("payslips")
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) throw error ?? new Error("Failed to create signed link");
    return data.signedUrl;
  }, []);

  const downloadPDF = useCallback(async () => {
    if (!payslipRef.current || !selectedPayslip) return;
    toast.loading("Generating PDF...");
    try {
      const blob = await generatePdfBlob();
      if (!blob) throw new Error("Failed to generate");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payslip-${selectedPayslip.employee?.name?.replace(/\s+/g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.dismiss();
      toast.success("PDF downloaded");
    } catch {
      toast.dismiss();
      toast.error("Failed to generate PDF");
    }
  }, [selectedPayslip, generatePdfBlob]);

  const sharePDF = useCallback(async () => {
    if (!payslipRef.current || !selectedPayslip) return;
    setIsUploading(true);
    toast.loading("Generating shareable PDF...");
    try {
      // Upload first, then mint the signed link — no pre-flagging or fixed delay.
      const blob = await generatePdfBlob();
      if (!blob) throw new Error("Failed to generate");
      const path = await uploadPdf(blob);
      const signed = await createSignedLink(path);
      setShareUrl(signed);
      setPdfUploaded(true);
      await navigator.clipboard.writeText(signed);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
      toast.dismiss();
      toast.success("Secure link copied to clipboard (valid 7 days).");
    } catch (err) {
      toast.dismiss();
      toast.error("Failed to upload PDF");
      console.error(err);
    } finally {
      setIsUploading(false);
    }
  }, [selectedPayslip, generatePdfBlob, uploadPdf, createSignedLink]);

  const copyShareLink = useCallback(async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
    toast.success("Link copied!");
  }, [shareUrl]);

  // Ensure the PDF is uploaded (once) and return a fresh signed URL for it.
  const ensureSignedUrl = useCallback(async (): Promise<string> => {
    if (!selectedPayslip || !payslipRef.current || !activeCompanyId) {
      throw new Error("Payslip not ready");
    }
    const path = storagePath(activeCompanyId, selectedPayslip.id);
    if (!pdfUploaded) {
      const blob = await generatePdfBlob();
      if (!blob) throw new Error("Failed to generate PDF");
      await uploadPdf(blob);
      setPdfUploaded(true);
    }
    return createSignedLink(path);
  }, [pdfUploaded, selectedPayslip, activeCompanyId, generatePdfBlob, uploadPdf, createSignedLink]);

  const openEmailDialog = useCallback(() => {
    setEmailAddress(selectedPayslip?.employee?.email || "");
    setEmailDialogOpen(true);
  }, [selectedPayslip]);

  const sendPayslipEmail = useCallback(async () => {
    if (!selectedPayslip || !emailAddress) return;
    emailStopRequested.current = false;
    emailRequestStarted.current = false;
    setEmailStage("preparing");
    toast.loading("Sending payslip email...");
    try {
      const pdfUrl = await ensureSignedUrl();
      if (emailStopRequested.current) {
        toast.dismiss();
        toast.info("Email stopped. Nothing was sent.");
        return;
      }
      emailRequestStarted.current = true;
      setEmailStage("sending");
      const { data, error } = await supabase.functions.invoke("send-payslip-email", {
        body: {
          employeeName: selectedPayslip.employee?.name,
          employeeEmail: emailAddress,
          companyName,
          payslipMonth: run?.month,
          payslipYear: run?.year,
          pdfUrl,
          netPay: selectedPayslip.netPay,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.dismiss();
      toast.success(`Payslip emailed to ${emailAddress}`);
      setEmailDialogOpen(false);
    } catch (err) {
      toast.dismiss();
      if (emailStopRequested.current && !emailRequestStarted.current) {
        toast.info("Email stopped. Nothing was sent.");
        return;
      }
      toast.error("Failed to send email. Check your Resend API key.");
      console.error(err);
    } finally {
      setEmailStage("idle");
    }
  }, [selectedPayslip, emailAddress, companyName, run, ensureSignedUrl]);

  const stopPayslipEmail = () => {
    if (emailRequestStarted.current) return;
    emailStopRequested.current = true;
    setEmailStage("stopping");
  };

  const handleFinalize = async () => {
    if (await finalizePayrollRun(selectedRun)) toast.success("Payroll finalized. Payslips are now locked.");
    else toast.error("Failed to finalize payroll");
  };

  if (loading && !initialized) {
    return (
      <AppLayout title="Payslips">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (selectedPayslip) {
    return (
      <AppLayout title="Payslip">
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <Button variant="ghost" onClick={() => { setSelectedPayslip(null); setCopiedLink(false); setPdfUploaded(false); setShareUrl(undefined); }}>
              <ArrowLeft className="h-4 w-4 mr-2" />Back to list
            </Button>
            <div className="flex gap-2">
              {pdfUploaded && (
                <Button variant="outline" onClick={copyShareLink}>
                  {copiedLink ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                  {copiedLink ? "Copied!" : "Copy Link"}
                </Button>
              )}
              <Button variant="outline" onClick={openEmailDialog}>
                <Mail className="h-4 w-4 mr-2" />Email Payslip
              </Button>
              <Button variant="secondary" onClick={sharePDF} disabled={isUploading}>
                <Share2 className="h-4 w-4 mr-2" />
                {isUploading ? "Uploading..." : pdfUploaded ? "Re-share PDF" : "Share PDF"}
              </Button>
              <Button onClick={downloadPDF}>
                <Download className="h-4 w-4 mr-2" />Download PDF
              </Button>
            </div>
          </div>
          {pdfUploaded && (
            <div className="bg-muted/50 border rounded-lg px-4 py-2 text-sm text-muted-foreground text-center">
              ✅ Secure share link created (valid 7 days). Use "Copy Link" or "Email Payslip" to send it.
            </div>
          )}
          <div className="flex justify-center">
            <div ref={payslipRef}>
              <PayslipDocument payslip={selectedPayslip} month={run?.month || 0} year={run?.year || 0} shareUrl={shareUrl} companyName={companyName} companyRegistration={companyRegistration} companyAddress={companyAddress} />
            </div>
          </div>
        </div>

        {/* Email Dialog */}
        <Dialog open={emailDialogOpen} onOpenChange={(open) => { if (emailStage === "idle") setEmailDialogOpen(open); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Email Payslip to Employee
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Employee</Label>
                <p className="text-sm font-medium">{selectedPayslip.employee?.name}</p>
              </div>
              <div className="space-y-2">
                <Label>Period</Label>
                <p className="text-sm text-muted-foreground">{monthNames[run?.month || 0]} {run?.year}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Employee Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="employee@email.com"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                />
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-xs text-muted-foreground space-y-1">
                <p>📧 The email will include:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>A professional message from {companyName}</li>
                  <li>Net salary amount highlighted</li>
                  <li>A button to view & download the PDF payslip</li>
                </ul>
              </div>
            </div>
            <DialogFooter>
              {emailStage === "idle" ? (
                <Button variant="ghost" onClick={() => setEmailDialogOpen(false)}>Cancel</Button>
              ) : (
                <Button variant="destructive" onClick={stopPayslipEmail} disabled={emailStage !== "preparing"}>
                  <Square className="h-4 w-4 mr-2" />
                  {emailStage === "stopping" ? "Stopping..." : "Stop"}
                </Button>
              )}
              <Button onClick={sendPayslipEmail} disabled={!emailAddress || emailStage !== "idle"}>
                <Send className="h-4 w-4 mr-2" />
                {emailStage === "idle" ? "Send Email" : emailStage === "sending" ? "Sending..." : "Preparing..."}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Payslips">
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="w-64">
            <Select value={selectedRun} onValueChange={setSelectedRun}>
              <SelectTrigger><SelectValue placeholder="Select payroll run" /></SelectTrigger>
              <SelectContent>
                {sortedPayrollRuns.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{monthNames[r.month]} {r.year}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {run?.status === "FINALIZED" && (
            <Button variant="default" disabled>
              <Lock className="h-4 w-4 mr-2" />Finalized
            </Button>
          )}
          {run?.status === "DRAFT" && (
            <ConfirmDialog
              trigger={
                <Button variant="default">
                  <Lock className="h-4 w-4 mr-2" />Finalize Payroll
                </Button>
              }
              title="Finalize payroll?"
              description={`Are you sure you want to finalize the payroll for ${monthNames[run.month]} ${run.year}? Payslips will be locked and cannot be edited.`}
              confirmLabel="Finalize"
              onConfirm={handleFinalize}
            />
          )}
        </div>

        <div className="bg-card border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="text-left py-3 px-4">Employee</th>
                <th className="text-left py-3 px-4">Position</th>
                <th className="text-right py-3 px-4">Gross Pay</th>
                <th className="text-right py-3 px-4">Deductions</th>
                <th className="text-right py-3 px-4">Net Pay</th>
                <th className="text-center py-3 px-4">View</th>
              </tr>
            </thead>
            <tbody>
              {runPayslips.map((ps) => (
                <tr key={ps.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="py-3 px-4 font-medium text-foreground">{ps.employee?.name}</td>
                  <td className="py-3 px-4 text-muted-foreground">{payslipEmployeePosition(ps)}</td>
                  <td className="py-3 px-4 text-right font-mono">{fmt(ps.grossPay)}</td>
                  <td className="py-3 px-4 text-right font-mono text-destructive">{fmt(ps.totalDeductions)}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold">{fmt(ps.netPay)}</td>
                  <td className="py-3 px-4 text-center">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedPayslip(ps)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
              {runPayslips.length === 0 && (
                <tr><td colSpan={6} className="py-12 text-center text-muted-foreground">Select a payroll run to view payslips</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
};

export default Payslips;
