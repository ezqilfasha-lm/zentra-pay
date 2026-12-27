import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Share2, Copy, Check, Mail, Send, Loader2, Lock, QrCode, Square } from "lucide-react";
import { PayslipDocument } from "@/components/PayslipDocument";
import { PayslipQrDialog } from "@/components/PayslipQrDialog";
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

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
  const [shareLink, setShareLink] = useState<{ payslipId: string; url: string } | null>(null);
  const shareUrl = shareLink && shareLink.payslipId === selectedPayslip?.id ? shareLink.url : undefined;
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailAddress, setEmailAddress] = useState("");
  const [emailStage, setEmailStage] = useState<"idle" | "preparing" | "stopping" | "sending">("idle");
  const emailStopRequested = useRef(false);
  const emailRequestStarted = useRef(false);
  const [companyName, setCompanyName] = useState("");
  const [companyRegistration, setCompanyRegistration] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const payslipRef = useRef<HTMLDivElement>(null);

  const { activeCompanyId, role } = useAuth();
  const canShare = role === "admin" || role === "super_admin";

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

  useEffect(() => {
    setCopiedLink(false);
  }, [selectedPayslip?.id]);

  const generatePdfBlob = useCallback(async (): Promise<Blob | null> => {
    if (!payslipRef.current) return null;
    const canvas = await html2canvas(payslipRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight, undefined, "FAST");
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
      setShareLink({ payslipId: selectedPayslip.id, url: signed });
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

  const ensureSignedUrl = useCallback(async (): Promise<string> => {
    if (!selectedPayslip || !payslipRef.current || !activeCompanyId) {
      throw new Error("Payslip not ready");
    }
    if (shareUrl) return shareUrl;
    const blob = await generatePdfBlob();
    if (!blob) throw new Error("Failed to generate PDF");
    const signed = await createSignedLink(await uploadPdf(blob));
    setShareLink({ payslipId: selectedPayslip.id, url: signed });
    return signed;
  }, [shareUrl, selectedPayslip, activeCompanyId, generatePdfBlob, uploadPdf, createSignedLink]);

  const openQrDialog = useCallback(async () => {
    setQrDialogOpen(true);
    try {
      await ensureSignedUrl();
    } catch (err) {
      setQrDialogOpen(false);
      toast.error("Failed to create the QR code");
      console.error(err);
    }
  }, [ensureSignedUrl]);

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

  const firstRunPayslip = runPayslips[0];
  useEffect(() => {
    setSelectedPayslip((current) => (current && current.payrollRunId === selectedRun ? current : firstRunPayslip ?? null));
  }, [selectedRun, firstRunPayslip]);

  const runLabel = run ? `${monthNames[run.month]} ${run.year}` : "Payslips";

  if (loading && !initialized) {
    return (
      <AppLayout eyebrow="Payslips" title="Payslips">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      eyebrow="Payslips"
      title={runLabel}
      badge={run && <Badge variant={run.status === "FINALIZED" ? "success" : "warning"}>{run.status === "FINALIZED" ? "Finalized" : "Draft"}</Badge>}
      actions={
        <>
          <div className="w-56">
            <Select value={selectedRun} onValueChange={setSelectedRun}>
              <SelectTrigger aria-label="Payroll run"><SelectValue placeholder="Select payroll run" /></SelectTrigger>
              <SelectContent>
                {sortedPayrollRuns.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{monthNames[r.month]} {r.year}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {run?.status === "DRAFT" && (
            <ConfirmDialog
              trigger={
                <Button variant="default">
                  <Lock className="h-4 w-4" />Finalize Payroll
                </Button>
              }
              title="Finalize payroll?"
              description={`Are you sure you want to finalize the payroll for ${monthNames[run.month]} ${run.year}? Payslips will be locked and cannot be edited.`}
              confirmLabel="Finalize"
              onConfirm={handleFinalize}
            />
          )}
        </>
      }
    >
      {runPayslips.length === 0 ? (
        <div className="glass rounded-3xl py-16 text-center text-muted-foreground animate-fade-in">
          Select a payroll run to view payslips
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-5 animate-fade-in">
          <div className="flex-[1_1_260px] space-y-2 xl:max-w-[320px]">
            {runPayslips.map((ps) => {
              const selected = ps.id === selectedPayslip?.id;
              return (
                <button
                  key={ps.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedPayslip(ps)}
                  className={cn(
                    "flex min-h-[62px] w-full items-center justify-between gap-3 rounded-[18px] px-4 py-2.5 text-left transition-colors",
                    selected ? "glass-dark" : "glass hover:bg-white/80",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{ps.employee?.name}</span>
                    <span className={cn("block truncate text-xs", selected ? "glass-dark-muted" : "text-muted-foreground")}>{payslipEmployeePosition(ps)}</span>
                  </span>
                  <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{fmt(ps.netPay)}</span>
                </button>
              );
            })}
          </div>

          {selectedPayslip && (
            <div className="min-w-0 flex-[3_1_520px] space-y-3.5">
              <div className="flex flex-wrap justify-end gap-2.5">
                {shareUrl && (
                  <Button variant="outline" onClick={copyShareLink}>
                    {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedLink ? "Copied!" : "Copy Link"}
                  </Button>
                )}
                {canShare && (
                  <>
                    <Button variant="outline" onClick={openEmailDialog}>
                      <Mail className="h-4 w-4" />Email Payslip
                    </Button>
                    <Button variant="outline" onClick={openQrDialog} disabled={run?.status !== "FINALIZED"} title={run?.status !== "FINALIZED" ? "Finalize the payroll first" : undefined}>
                      <QrCode className="h-4 w-4" />QR Code
                    </Button>
                    <Button variant="outline" onClick={sharePDF} disabled={isUploading}>
                      <Share2 className="h-4 w-4" />
                      {isUploading ? "Uploading..." : shareUrl ? "Re-share PDF" : "Share PDF"}
                    </Button>
                  </>
                )}
                <Button onClick={downloadPDF}>
                  <Download className="h-4 w-4" />Download PDF
                </Button>
              </div>
              {shareUrl && (
                <div className="glass rounded-2xl px-4 py-2.5 text-center text-sm text-muted-foreground">
                  Secure share link created (valid 7 days). Use "Copy Link" or "Email Payslip" to send it.
                </div>
              )}
              <div className="glass overflow-x-auto rounded-[28px] p-3">
                <div className="mx-auto w-fit overflow-hidden rounded-[18px]">
                  <div ref={payslipRef}>
                  <PayslipDocument payslip={selectedPayslip} month={run?.month || 0} year={run?.year || 0} shareUrl={shareUrl} companyName={companyName} companyRegistration={companyRegistration} companyAddress={companyAddress} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedPayslip && (
        <PayslipQrDialog
          open={qrDialogOpen}
          onOpenChange={setQrDialogOpen}
          url={shareUrl}
          employeeName={selectedPayslip.employee?.name ?? "Employee"}
          period={runLabel}
        />
      )}

      {selectedPayslip && (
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
              <div className="bg-foreground/[0.04] rounded-2xl p-3.5 text-xs text-muted-foreground space-y-1">
                <p>The email will include:</p>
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
                  <Square className="h-4 w-4" />
                  {emailStage === "stopping" ? "Stopping..." : "Stop"}
                </Button>
              )}
              <Button onClick={sendPayslipEmail} disabled={!emailAddress || emailStage !== "idle"}>
                <Send className="h-4 w-4" />
                {emailStage === "idle" ? "Send Email" : emailStage === "sending" ? "Sending..." : "Preparing..."}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AppLayout>
  );
};


export default Payslips;
