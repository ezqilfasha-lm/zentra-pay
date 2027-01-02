import { useState, useEffect } from "react";
import type { PayrollRun } from "@/domain/types";
import { sortRunsNewestFirst } from "@/domain/payrollRunOrder";
import { payslipEmployeePosition } from "@/domain/payslipEmployee";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AppLayout } from "@/components/AppLayout";
import { StatCard } from "@/components/StatCard";
import { useAuth } from "@/contexts/AuthContext";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Plus, Lock, Eye, Loader2, Clock } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const amount = (n: number) => n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (n: number) => `RM ${amount(n)}`;
const runLabel = (run: PayrollRun) => `${monthNames[run.month]} ${run.year}`;

const Payroll = () => {
  const { payrollRuns, payslips, createPayrollRun, finalizePayrollRun, fetchAll, initialized, loading, statutoryConfig } = usePayrollStore();
  const { activeCompanyId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [month, setMonth] = useState("3");
  const [year, setYear] = useState("2026");
  const [saving, setSaving] = useState(false);
  const [pickedRunId, setPickedRunId] = useState<string | null>(null);
  const navigate = useNavigate();

  const overtimeEnabled = statutoryConfig.attendanceOvertimeEnabled || false;

  useEffect(() => {
    fetchAll(activeCompanyId);
    setPickedRunId(null);
  }, [activeCompanyId, fetchAll]);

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
      setPickedRunId(id);
    } else {
      toast.error("Failed to create payroll run");
    }
  };

  const handleFinalize = async (id: string) => {
    if (await finalizePayrollRun(id)) toast.success("Payroll run finalized. Payslips are now locked.");
    else toast.error("Failed to finalize payroll run");
  };

  const sortedRuns = sortRunsNewestFirst(payrollRuns);
  const draftRuns = sortedRuns.filter((r) => r.status !== "FINALIZED");
  const finalizedRuns = sortedRuns.filter((r) => r.status === "FINALIZED");
  const selectedRun = sortedRuns.find((r) => r.id === pickedRunId) ?? draftRuns[0] ?? sortedRuns[0];
  const isDraft = selectedRun?.status === "DRAFT";

  const runPayslips = selectedRun ? payslips.filter((p) => p.payrollRunId === selectedRun.id) : [];
  const total = (pick: (p: (typeof runPayslips)[number]) => number) => runPayslips.reduce((s, p) => s + pick(p), 0);

  const renderRunGroup = (heading: string, runs: PayrollRun[]) => {
    if (runs.length === 0) return null;
    return (
      <div className="space-y-2">
        <h2 className="px-1.5 text-xs font-semibold text-muted-foreground">{heading}</h2>
        {runs.map((run) => {
          const selected = run.id === selectedRun?.id;
          const count = payslips.filter((p) => p.payrollRunId === run.id).length;
          return (
            <button
              key={run.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setPickedRunId(run.id)}
              className={cn("block w-full rounded-[18px] px-4 py-3 text-left transition-colors", selected ? "glass-dark" : "glass hover:bg-surface/80")}
            >
              <span className="block text-sm font-semibold">{runLabel(run)}</span>
              <span className={cn("block text-xs", selected ? "glass-dark-muted" : "text-muted-foreground")}>
                {count} employees{run.status === "DRAFT" ? " · Draft" : ""}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const newRunDialog = (
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="h-4 w-4" />New Payroll Run</Button>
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
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Run
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (loading && !initialized) {
    return (
      <AppLayout eyebrow="Payroll" title="Payroll Runs">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      eyebrow="Payroll"
      title={selectedRun ? runLabel(selectedRun) : "Payroll Runs"}
      badge={selectedRun && <Badge variant={isDraft ? "warning" : "success"}>{isDraft ? "Draft" : "Finalized"}</Badge>}
      actions={
        <>
          {overtimeEnabled && (
            <Badge variant="outline" className="gap-1.5">
              <Clock className="h-3 w-3" />
              Overtime: Auto
            </Badge>
          )}
          {newRunDialog}
        </>
      }
    >
      {!selectedRun ? (
        <div className="glass rounded-3xl py-16 text-center text-muted-foreground animate-fade-in">
          <p>No payroll runs yet. Create your first payroll run.</p>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-5 animate-fade-in">
          <nav aria-label="Payroll runs" className="flex-[1_1_200px] space-y-5 lg:max-w-[220px]">
            {renderRunGroup("Not Finalized", draftRuns)}
            {renderRunGroup("Finalized", finalizedRuns)}
          </nav>

          <div className="min-w-0 flex-[5_1_560px] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard title="Gross pay" value={fmt(total((p) => p.grossPay))} />
              <StatCard title="Deductions" value={fmt(total((p) => p.totalDeductions))} />
              <StatCard title="Net payable" value={fmt(total((p) => p.netPay))} />
            </div>

            <section className="glass overflow-hidden rounded-3xl">
              <div className="px-6 pt-5 pb-2">
                <h2 className="text-lg font-semibold tracking-[-0.02em]">Pay by employee</h2>
                <p className="text-[13px] text-muted-foreground">All amounts in RM. Deductions are the employee share.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="table-header">
                      <th scope="col" className="py-3 pl-6 pr-2.5 text-left">Employee</th>
                      <th scope="col" className="py-3 px-2.5 text-right">Gross</th>
                      <th scope="col" className="py-3 px-2.5 text-right">EPF</th>
                      <th scope="col" className="py-3 px-2.5 text-right">SOCSO</th>
                      <th scope="col" className="py-3 px-2.5 text-right">EIS</th>
                      <th scope="col" className="py-3 px-2.5 text-right">Lindung 24 Jam</th>
                      <th scope="col" className="py-3 px-2.5 text-right">PCB (est.)</th>
                      <th scope="col" className="py-3 pl-2.5 pr-6 text-right">Net pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runPayslips.map((ps) => (
                      <tr key={ps.id} className="border-b border-foreground/10">
                        <th scope="row" className="py-3 pl-6 pr-2.5 text-left font-normal">
                          <span className="block font-semibold">{ps.employee?.name}</span>
                          <span className="block text-xs text-muted-foreground">{payslipEmployeePosition(ps)}</span>
                        </th>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.grossPay)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.deductions.epfEmployee)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.deductions.socsoEmployee)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.deductions.eisEmployee)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.deductions.skbbkEmployee ?? 0)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(ps.deductions.pcb)}</td>
                        <td className="py-3 pl-2.5 pr-6 text-right font-semibold tabular-nums">{amount(ps.netPay)}</td>
                      </tr>
                    ))}
                    {runPayslips.length === 0 && (
                      <tr><td colSpan={8} className="py-10 text-center text-muted-foreground">This run has no payslips.</td></tr>
                    )}
                  </tbody>
                  {runPayslips.length > 0 && (
                    <tfoot>
                      <tr className="bg-foreground/[0.04] font-semibold">
                        <th scope="row" className="py-3 pl-6 pr-2.5 text-left">Total</th>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.grossPay))}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.deductions.epfEmployee))}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.deductions.socsoEmployee))}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.deductions.eisEmployee))}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.deductions.skbbkEmployee ?? 0))}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums">{amount(total((p) => p.deductions.pcb))}</td>
                        <td className="py-3 pl-2.5 pr-6 text-right tabular-nums">{amount(total((p) => p.netPay))}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>

            <section className="glass-dark rounded-3xl px-6 py-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex-[1_1_320px] space-y-1">
                <p className="text-base font-semibold tracking-[-0.01em]">{isDraft ? "Figures look right?" : "This run is finalized"}</p>
                <p className="text-[13px] leading-normal glass-dark-muted">
                  {isDraft
                    ? "Finalizing locks this run. After that its payslips are ready to share with employees."
                    : "Its payslips are locked and ready to share with employees."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="outline" className="border-white/20 bg-white/10 text-white shadow-none hover:bg-white/20" onClick={() => navigate(`/payslips?run=${selectedRun.id}`)}>
                  <Eye className="h-4 w-4" />View Payslips
                </Button>
                {isDraft && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="mint">
                        <Lock className="h-4 w-4" />Finalize {runLabel(selectedRun)}
                      </Button>
                    }
                    title="Finalize payroll?"
                    description={`Are you sure you want to finalize the payroll for ${runLabel(selectedRun)}? Payslips will be locked and cannot be edited.`}
                    confirmLabel="Finalize"
                    onConfirm={() => handleFinalize(selectedRun.id)}
                  />
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default Payroll;
