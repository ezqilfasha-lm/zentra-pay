import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Plus, Lock, Eye, Loader2, Clock } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const Payroll = () => {
  const { payrollRuns, payslips, createPayrollRun, finalizePayrollRun, fetchAll, initialized, loading, statutoryConfig } = usePayrollStore();
  const { activeCompanyId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [month, setMonth] = useState("3");
  const [year, setYear] = useState("2026");
  const [saving, setSaving] = useState(false);
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);
  const [runToFinalize, setRunToFinalize] = useState<{ id: string; month: number; year: number } | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const navigate = useNavigate();

  const overtimeEnabled = (statutoryConfig as any).attendanceOvertimeEnabled || false;

  useEffect(() => {
    fetchAll(activeCompanyId);
  }, [activeCompanyId, fetchAll]);

  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;

  const byPayrollDateDesc = (a: { year: number; month: number }, b: { year: number; month: number }) => {
    if (a.year !== b.year) return b.year - a.year;
    return b.month - a.month;
  };
  const finalizedRuns = payrollRuns.filter((r) => r.status === "FINALIZED").sort(byPayrollDateDesc);
  const notFinalizedRuns = payrollRuns.filter((r) => r.status !== "FINALIZED").sort(byPayrollDateDesc);

  const handleCreate = async () => {
    const m = parseInt(month);
    const y = parseInt(year);
    const exists = payrollRuns.find((r) => r.month === m && r.year === y);
    if (exists) { toast.error("Payroll run already exists for this period"); return; }
    setSaving(true);
    const id = await createPayrollRun(m, y, activeCompanyId!);
    setSaving(false);
    if (id) {
      toast.success(`Payroll run created for ${monthNames[m]} ${y}`);
      setDialogOpen(false);
    } else {
      toast.error("Failed to create payroll run");
    }
  };

  const handleFinalize = async (id: string) => {
    setFinalizing(true);
    try {
      await finalizePayrollRun(id);
      toast.success("Payroll run finalized. Payslips are now locked.");
      setFinalizeConfirmOpen(false);
      setRunToFinalize(null);
    } finally {
      setFinalizing(false);
    }
  };

  const openFinalizeConfirm = (run: { id: string; month: number; year: number }) => {
    setRunToFinalize(run);
    setFinalizeConfirmOpen(true);
  };

  const onFinalizeConfirm = () => {
    if (runToFinalize) handleFinalize(runToFinalize.id);
  };

  if (loading && !initialized) {
    return (
      <AppLayout title="Payroll Runs">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Payroll Runs">
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground">Manage monthly payroll processing</p>
            {overtimeEnabled && (
              <Badge variant="outline" className="gap-1.5">
                <Clock className="h-3 w-3" />
                Overtime: Auto
              </Badge>
            )}
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" />New Payroll Run</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Payroll Run</DialogTitle></DialogHeader>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="space-y-2">
                  <Label>Month</Label>
                  <Select value={month} onValueChange={setMonth}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {monthNames.slice(1).map((m, i) => (
                        <SelectItem key={i + 1} value={(i + 1).toString()}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Year</Label>
                  <Select value={year} onValueChange={setYear}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[2025, 2026, 2027].map((y) => (
                        <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleCreate} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Create Run
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="space-y-8">
          {payrollRuns.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <p>No payroll runs yet. Create your first payroll run.</p>
            </div>
          ) : (
            <>
              {notFinalizedRuns.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-base font-semibold text-foreground border-b pb-2">Not Finalized</h2>
                  <div className="space-y-4">
                    {notFinalizedRuns.map((run) => {
                      const runPayslips = payslips.filter((p) => p.payrollRunId === run.id);
                      const totalGross = runPayslips.reduce((s, p) => s + p.grossPay, 0);
                      const totalNet = runPayslips.reduce((s, p) => s + p.netPay, 0);
                      return (
                        <div key={run.id} className="bg-card border rounded-xl p-6">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-3">
                                <h3 className="text-lg font-semibold text-foreground">{monthNames[run.month]} {run.year}</h3>
                                <Badge variant="secondary">{run.status}</Badge>
                              </div>
                              <div className="flex gap-6 mt-2 text-sm">
                                <span className="text-muted-foreground">{runPayslips.length} employees</span>
                                <span className="text-muted-foreground">Gross: <span className="font-mono font-medium text-foreground">{fmt(totalGross)}</span></span>
                                <span className="text-muted-foreground">Net: <span className="font-mono font-medium text-foreground">{fmt(totalNet)}</span></span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button variant="outline" size="sm" onClick={() => navigate(`/payslips?run=${run.id}`)}>
                                <Eye className="h-3.5 w-3.5 mr-1" />View Payslips
                              </Button>
                              {run.status === "DRAFT" && (
                                <Button variant="default" size="sm" onClick={() => openFinalizeConfirm(run)}>
                                  <Lock className="h-3.5 w-3.5 mr-1" />Finalize
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              {finalizedRuns.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-base font-semibold text-foreground border-b pb-2">Finalized</h2>
                  <div className="space-y-4">
                    {finalizedRuns.map((run) => {
                      const runPayslips = payslips.filter((p) => p.payrollRunId === run.id);
                      const totalGross = runPayslips.reduce((s, p) => s + p.grossPay, 0);
                      const totalNet = runPayslips.reduce((s, p) => s + p.netPay, 0);
                      return (
                        <div key={run.id} className="bg-card border rounded-xl p-6">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-3">
                                <h3 className="text-lg font-semibold text-foreground">{monthNames[run.month]} {run.year}</h3>
                                <Badge variant="default">{run.status}</Badge>
                              </div>
                              <div className="flex gap-6 mt-2 text-sm">
                                <span className="text-muted-foreground">{runPayslips.length} employees</span>
                                <span className="text-muted-foreground">Gross: <span className="font-mono font-medium text-foreground">{fmt(totalGross)}</span></span>
                                <span className="text-muted-foreground">Net: <span className="font-mono font-medium text-foreground">{fmt(totalNet)}</span></span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button variant="outline" size="sm" onClick={() => navigate(`/payslips?run=${run.id}`)}>
                                <Eye className="h-3.5 w-3.5 mr-1" />View Payslips
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        <AlertDialog open={finalizeConfirmOpen} onOpenChange={(open) => { setFinalizeConfirmOpen(open); if (!open) setRunToFinalize(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Finalize payroll?</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to finalize the payroll for {runToFinalize ? `${monthNames[runToFinalize.month]} ${runToFinalize.year}` : "this month"}? Payslips will be locked and cannot be edited.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={finalizing}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={(e) => { e.preventDefault(); onFinalizeConfirm(); }} disabled={finalizing}>
                {finalizing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Lock className="h-4 w-4 mr-2" />}
                {finalizing ? "Finalizing..." : "Finalize"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
};

export default Payroll;
