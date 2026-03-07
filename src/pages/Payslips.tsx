import { useState, useRef, useCallback, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Eye, ArrowLeft, Share2, Copy, Check, Mail, Send, Loader2 } from "lucide-react";
import { PayslipDocument } from "@/components/PayslipDocument";
import type { Payslip } from "@/domain/types";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { db } from "@/integrations/supabase/client";
import { getDoc, doc } from "firebase/firestore";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Firebase Storage URL structure for public access
// Update this based on your Firebase Storage bucket name
const FIREBASE_STORAGE_BUCKET = "zentrapay-danial-acc.firebasestorage.app";

function getPublicPdfUrl(payslipId: string) {
  return `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o/payslips%2F${payslipId}.pdf?alt=media`;
}

const Payslips = () => {
  const { payrollRuns, payslips, fetchAll, initialized, loading } = usePayrollStore();
  const [searchParams] = useSearchParams();
  const [selectedRun, setSelectedRun] = useState("");
  const [selectedPayslip, setSelectedPayslip] = useState<Payslip | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pdfUploaded, setPdfUploaded] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailAddress, setEmailAddress] = useState("");
  const [isSendingEmail, setIsSendingEmail] = useState(false);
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

  // Fetch company details from companies collection, tenant-aware
  useEffect(() => {
    let cancelled = false;
    if (!activeCompanyId) { 
      setCompanyName(""); 
      setCompanyRegistration(""); 
      setCompanyAddress(""); 
      return; 
    }

    const fetchCompany = async () => {
      try {
        const companyDoc = await getDoc(doc(db, "companies", activeCompanyId));
        if (!cancelled && companyDoc.exists()) {
          const data = companyDoc.data();
          setCompanyName(data.name || "");
          setCompanyRegistration(data.registration_number || "");
          setCompanyAddress(data.address || "");
        }
      } catch (error) {
        console.error("Error fetching company:", error);
      }
    };

    fetchCompany();
    return () => { cancelled = true; };
  }, [activeCompanyId]);

  useEffect(() => {
    if (initialized && payrollRuns.length > 0 && !selectedRun) {
      const defaultRun = searchParams.get("run") || payrollRuns[payrollRuns.length - 1]?.id || "";
      setSelectedRun(defaultRun);
    }
  }, [initialized, payrollRuns, searchParams, selectedRun]);

  const runPayslips = payslips.filter((p) => p.payrollRunId === selectedRun);
  const run = payrollRuns.find((r) => r.id === selectedRun);
  const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;

  const shareUrl = (selectedPayslip && pdfUploaded) ? getPublicPdfUrl(selectedPayslip.id) : undefined;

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

  const uploadPdf = useCallback(async (blob: Blob, payslipId: string) => {
    const filePath = `${payslipId}.pdf`;
    const { error } = await supabase.storage
      .from("payslips")
      .upload(filePath, blob, { contentType: "application/pdf", upsert: true });
    if (error) throw error;
    return getPublicPdfUrl(payslipId);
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
      setPdfUploaded(true);
      await new Promise((r) => setTimeout(r, 1500));
      const blob = await generatePdfBlob();
      if (!blob) throw new Error("Failed to generate");
      const url = await uploadPdf(blob, selectedPayslip.id);
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
      toast.dismiss();
      toast.success("PDF uploaded! Link copied to clipboard.");
    } catch (err) {
      toast.dismiss();
      toast.error("Failed to upload PDF");
      console.error(err);
      setPdfUploaded(false);
    } finally {
      setIsUploading(false);
    }
  }, [selectedPayslip, generatePdfBlob, uploadPdf]);

  const copyShareLink = useCallback(async () => {
    if (!selectedPayslip) return;
    const url = getPublicPdfUrl(selectedPayslip.id);
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
    toast.success("Link copied!");
  }, [selectedPayslip]);

  const ensurePdfUploaded = useCallback(async () => {
    if (pdfUploaded || !selectedPayslip || !payslipRef.current) return;
    setPdfUploaded(true);
    await new Promise((r) => setTimeout(r, 1500));
    const blob = await generatePdfBlob();
    if (!blob) throw new Error("Failed to generate PDF");
    await uploadPdf(blob, selectedPayslip.id);
  }, [pdfUploaded, selectedPayslip, generatePdfBlob, uploadPdf]);

  const openEmailDialog = useCallback(() => {
    setEmailAddress(selectedPayslip?.employee?.email || "");
    setEmailDialogOpen(true);
  }, [selectedPayslip]);

  const sendPayslipEmail = useCallback(async () => {
    if (!selectedPayslip || !emailAddress) return;
    setIsSendingEmail(true);
    toast.loading("Sending payslip email...");
    try {
      await ensurePdfUploaded();
      const pdfUrl = getPublicPdfUrl(selectedPayslip.id);
      
      // NOTE: Update this to your Firebase Cloud Function URL
      const cloudFunctionURL = `${import.meta.env.VITE_FIREBASE_FUNCTIONS_URL || "https://us-central1-zentrapay-danial-acc.cloudfunctions.net"}/send-payslip-email`;
      const { auth } = await import("@/integrations/supabase/client");
      const token = await auth.currentUser?.getIdToken();
      
      const response = await fetch(cloudFunctionURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          employeeName: selectedPayslip.employee?.name,
          employeeEmail: emailAddress,
          companyName,
          payslipMonth: run?.month,
          payslipYear: run?.year,
          pdfUrl,
          netPay: selectedPayslip.netPay,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to send email");
      }
      if (data?.error) throw new Error(data.error);
      toast.dismiss();
      toast.success(`Payslip emailed to ${emailAddress}`);
      setEmailDialogOpen(false);
    } catch (err) {
      toast.dismiss();
      toast.error("Failed to send email. Check your Resend API key.");
      console.error(err);
    } finally {
      setIsSendingEmail(false);
    }
  }, [selectedPayslip, emailAddress, companyName, run, ensurePdfUploaded]);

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
            <Button variant="ghost" onClick={() => { setSelectedPayslip(null); setCopiedLink(false); setPdfUploaded(false); }}>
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
              ✅ QR code now links to the downloadable PDF. Employees can scan to view/download.
            </div>
          )}
          <div className="flex justify-center">
            <div ref={payslipRef}>
              <PayslipDocument payslip={selectedPayslip} month={run?.month || 0} year={run?.year || 0} shareUrl={shareUrl} companyName={companyName} companyRegistration={companyRegistration} companyAddress={companyAddress} />
            </div>
          </div>
        </div>

        {/* Email Dialog */}
        <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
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
              <Button variant="ghost" onClick={() => setEmailDialogOpen(false)}>Cancel</Button>
              <Button onClick={sendPayslipEmail} disabled={!emailAddress || isSendingEmail}>
                <Send className="h-4 w-4 mr-2" />
                {isSendingEmail ? "Sending..." : "Send Email"}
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
        <div className="flex items-center justify-between">
          <div className="w-64">
            <Select value={selectedRun} onValueChange={setSelectedRun}>
              <SelectTrigger><SelectValue placeholder="Select payroll run" /></SelectTrigger>
              <SelectContent>
                {payrollRuns.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{monthNames[r.month]} {r.year}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
                  <td className="py-3 px-4 text-muted-foreground">{ps.employee?.position}</td>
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
