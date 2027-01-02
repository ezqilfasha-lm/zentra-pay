import { useState, useEffect, useRef, useCallback } from "react";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Save, Trash2, Loader2, Download, Database, RefreshCw, Upload, Clock } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PayslipDesignSettings } from "@/components/PayslipDesignSettings";
import { RolesPermissions } from "@/components/RolesPermissions";
import { functionErrorMessage } from "@/lib/functionError";
import { backupProblem } from "../../supabase/functions/_shared/backup";

interface Backup {
  id: string;
  company_id: string | null;
  file_name: string;
  format: string;
  file_size: number;
  storage_path: string;
  status: string;
  created_at: string;
}

interface CompanyForm {
  name: string;
  registrationNumber: string;
  address: string;
}

const Settings = () => {
  const { statutoryConfig, resetEmployees, fetchAll, initialized, updateStatutoryConfig, updateOvertimeSettings } = usePayrollStore();
  const { user, activeCompanyId, isSuperAdmin } = useAuth();

  useEffect(() => {
    fetchAll(activeCompanyId);
  }, [activeCompanyId, fetchAll]);

  // --- Tenant-aware company state ---
  const [company, setCompany] = useState<CompanyForm>({ name: "", registrationNumber: "", address: "" });
  const [companyLoading, setCompanyLoading] = useState(true);
  const [profileName, setProfileName] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Type-to-confirm text ("DELETE"). This is a UI confirmation guard, not a
  // security control — the real protection is RLS + admin role on the server.
  const [resetConfirm, setResetConfirm] = useState("");
  const RESET_CONFIRM_WORD = "DELETE";

  // Backup state
  const [backups, setBackups] = useState<Backup[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(true);
  const [backupFormat, setBackupFormat] = useState<string>("json");
  const [generatingBackup, setGeneratingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePreview, setRestorePreview] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Statutory rates editing state
  const [ratesUnlocked, setRatesUnlocked] = useState(false);
  const [ratesSaving, setRatesSaving] = useState(false);
  const [editRates, setEditRates] = useState({
    epfEmployeeRate: (statutoryConfig.epfEmployeeRate * 100).toString(),
    epfEmployerRate: (statutoryConfig.epfEmployerRate * 100).toString(),
    epfEmployerRateAbove5k: (statutoryConfig.epfEmployerRateAbove5k * 100).toString(),
    pcbEnabled: statutoryConfig.pcbEnabled,
  });

  // Overtime settings state
  const [overtimeEnabled, setOvertimeEnabled] = useState(
    statutoryConfig.attendanceOvertimeEnabled || false
  );
  const [overtimeThreshold, setOvertimeThreshold] = useState(
    (statutoryConfig.overtimeHoursThreshold || 8).toString()
  );
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(
    (statutoryConfig.overtimeRateMultiplier || 1.5).toString()
  );
  const [overtimeSaving, setOvertimeSaving] = useState(false);

  // Fetch company data from companies table based on activeCompanyId
  useEffect(() => {
    let cancelled = false;
    setCompanyLoading(true);

    if (!activeCompanyId) {
      setCompany({ name: "", registrationNumber: "", address: "" });
      setCompanyLoading(false);
      return;
    }

    supabase
      .from("companies")
      .select("name, registration_number, address")
      .eq("id", activeCompanyId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (data && !error) {
          setCompany({
            name: data.name || "",
            registrationNumber: data.registration_number || "",
            address: data.address || "",
          });
        } else {
          setCompany({ name: "", registrationNumber: "", address: "" });
        }
        setCompanyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId]);

  useEffect(() => {
    setEditRates({
      epfEmployeeRate: (statutoryConfig.epfEmployeeRate * 100).toString(),
      epfEmployerRate: (statutoryConfig.epfEmployerRate * 100).toString(),
      epfEmployerRateAbove5k: (statutoryConfig.epfEmployerRateAbove5k * 100).toString(),
      pcbEnabled: statutoryConfig.pcbEnabled,
    });
    setOvertimeEnabled(statutoryConfig.attendanceOvertimeEnabled || false);
    setOvertimeThreshold((statutoryConfig.overtimeHoursThreshold || 8).toString());
    setOvertimeMultiplier((statutoryConfig.overtimeRateMultiplier || 1.5).toString());
  }, [statutoryConfig]);

  useEffect(() => {
    if (user) {
      supabase
        .from("profiles")
        .select("name")
        .eq("id", user.id)
        .single()
        .then(({ data }) => {
          setProfileName(data?.name || "");
          setProfileLoading(false);
        });
    }
  }, [user]);

  const latestBackupsRequest = useRef(0);
  const fetchBackups = useCallback(async () => {
    const request = ++latestBackupsRequest.current;
    setBackups([]);
    if (!activeCompanyId) {
      setBackupsLoading(false);
      return;
    }
    setBackupsLoading(true);
    const { data, error } = await supabase
      .from("backups")
      .select("*")
      .or(`company_id.eq.${activeCompanyId},company_id.is.null`)
      .order("created_at", { ascending: false })
      .limit(20);
    if (request !== latestBackupsRequest.current) return;
    if (error) toast.error("Failed to load backups");
    else setBackups(data);
    setBackupsLoading(false);
  }, [activeCompanyId]);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  const generateBackup = async () => {
    setGeneratingBackup(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-backup", {
        body: { format: backupFormat, company_id: activeCompanyId },
      });
      if (error) throw error;
      toast.success(`Backup created: ${data.file_name}`);
      await fetchBackups();
    } catch (err: any) {
      toast.error(await functionErrorMessage(err, "Failed to generate backup"));
    }
    setGeneratingBackup(false);
  };

  const downloadBackup = async (backup: Backup) => {
    const { data, error } = await supabase.storage.from("backups").download(backup.storage_path);
    if (error) {
      toast.error("Failed to download backup");
      return;
    }
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = backup.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteBackup = async (backup: Backup) => {
    await supabase.storage.from("backups").remove([backup.storage_path]);
    await supabase.from("backups").delete().eq("id", backup.id);
    toast.success("Backup deleted");
    await fetchBackups();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.name.endsWith(".json")) {
      toast.error("Only JSON backup files are supported for restore");
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const problem = backupProblem(parsed, activeCompanyId);
      if (problem) {
        toast.error(problem);
        return;
      }
      setRestoreFile(file);
      setRestorePreview(parsed);
      setRestoreDialogOpen(true);
    } catch {
      toast.error("Failed to parse backup file");
    }
  };

  const handleRestore = async () => {
    if (!restorePreview) return;
    setRestoring(true);
    try {
      const { data, error } = await supabase.functions.invoke("restore-backup", {
        body: { backup: restorePreview, company_id: activeCompanyId },
      });
      if (error) throw error;
      toast.success(
        `Restored ${data.restored.employees} employees, ${data.restored.payroll_runs} payroll runs, ${data.restored.payslips} payslips`,
      );
      setRestoreDialogOpen(false);
      setRestoreFile(null);
      setRestorePreview(null);
      fetchAll(activeCompanyId);
    } catch (err: any) {
      toast.error(await functionErrorMessage(err, "Failed to restore backup"));
    }
    setRestoring(false);
  };

  const toggleRatesUnlocked = () => {
    setRatesUnlocked((prev) => {
      const next = !prev;
      toast.info(next ? "Statutory rates unlocked for editing" : "Statutory rates locked");
      return next;
    });
  };

  const saveStatutoryRates = async () => {
    const customRates = {
      epfEmployeeRate: Number(editRates.epfEmployeeRate) / 100,
      epfEmployerRate: Number(editRates.epfEmployerRate) / 100,
      epfEmployerRateAbove5k: Number(editRates.epfEmployerRateAbove5k) / 100,
      pcbEnabled: editRates.pcbEnabled,
    };
    const { pcbEnabled, ...numericRates } = customRates;
    const blank = [editRates.epfEmployeeRate, editRates.epfEmployerRate, editRates.epfEmployerRateAbove5k].some((v) => v.trim() === "");
    if (blank || Object.values(numericRates).some((rate) => !Number.isFinite(rate) || rate < 0 || rate > 1)) {
      toast.error("Enter a percentage between 0 and 100 for every rate");
      return;
    }
    setRatesSaving(true);
    const saved = await updateStatutoryConfig(customRates, activeCompanyId);
    setRatesSaving(false);
    if (saved) toast.success("Statutory rates updated");
    else toast.error("Failed to update statutory rates");
  };

  const resetStatutoryRates = async () => {
    if (!(await updateStatutoryConfig(null, activeCompanyId))) {
      toast.error("Failed to reset statutory rates");
      return;
    }
    setRatesUnlocked(false);
    toast.success("Statutory rates reset to defaults");
  };

  const saveOvertimeSettings = async () => {
    setOvertimeSaving(true);
    const saved = await updateOvertimeSettings(
      {
        attendanceOvertimeEnabled: overtimeEnabled,
        overtimeHoursThreshold: parseFloat(overtimeThreshold) || 8,
        overtimeRateMultiplier: parseFloat(overtimeMultiplier) || 1.5,
      },
      activeCompanyId,
    );
    setOvertimeSaving(false);
    if (saved) toast.success("Overtime settings saved");
    else toast.error("Failed to save overtime settings");
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const [companySaving, setCompanySaving] = useState(false);

  const saveCompany = async () => {
    if (!activeCompanyId) return;
    setCompanySaving(true);
    const { error } = await supabase
      .from("companies")
      .update({
        name: company.name,
        registration_number: company.registrationNumber,
        address: company.address,
      })
      .eq("id", activeCompanyId);
    setCompanySaving(false);
    if (error) {
      toast.error("Failed to update company info");
    } else {
      toast.success("Company info updated");
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    setProfileSaving(true);
    const { error } = await supabase.from("profiles").update({ name: profileName }).eq("id", user.id);
    setProfileSaving(false);
    if (error) {
      toast.error("Failed to update profile");
    } else {
      toast.success("Profile name updated");
    }
  };

  const handleReset = async () => {
    setResetting(true);
    const cleared = await resetEmployees(activeCompanyId || "");
    setResetting(false);
    if (!cleared) {
      toast.error("Failed to clear employee data");
      return;
    }
    setResetDialogOpen(false);
    setResetConfirm("");
    toast.success("All employee data has been cleared");
  };

  return (
    <AppLayout title="Settings">
      <div className="animate-fade-in columns-1 gap-5 xl:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">
        {/* Admin Profile */}
        <div className="glass rounded-3xl p-6">
          <h3 className="font-semibold text-foreground mb-4">Your Profile</h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Display Name</Label>
              <Input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Enter your name"
                disabled={profileLoading}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input type="email" value={user?.email || ""} readOnly className="bg-muted" />
            </div>
            <Button onClick={saveProfile} size="sm" disabled={profileSaving}>
              {profileSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save Profile
            </Button>
          </div>
        </div>

        {/* Database Backups */}
        <div className="glass rounded-3xl p-6">
          <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
            <Database className="h-5 w-5" />
            Database Backups
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Generate and download backups of {company.name ? <strong>{company.name}</strong> : "the open company"}. Backups
            are not automatic, so create one before big changes and keep a copy.
          </p>

          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Select value={backupFormat} onValueChange={setBackupFormat}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="json">JSON</SelectItem>
                <SelectItem value="csv">CSV</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={generateBackup} size="sm" disabled={generatingBackup || !activeCompanyId}>
              {generatingBackup ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Database className="h-4 w-4 mr-2" />
              )}
              Generate Backup Now
            </Button>
            <Button onClick={fetchBackups} size="sm" variant="outline">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          <div className="space-y-2">
            {backupsLoading ? (
              <div className="flex items-center justify-center py-6 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Loading backups...
              </div>
            ) : backups.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No backups yet. Generate your first backup above.
              </p>
            ) : (
              backups.map((backup) => (
                <div key={backup.id} className="flex items-center justify-between border rounded-lg px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{backup.file_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(backup.created_at).toLocaleString()} · {formatBytes(backup.file_size)}
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {backup.format}
                    </Badge>
                    {!backup.company_id && (
                      <Badge variant="outline" className="text-[10px]">
                        Old, cannot be restored
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => downloadBackup(backup)}>
                      <Download className="h-4 w-4" />
                    </Button>
                    <ConfirmDialog
                      trigger={
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      }
                      title="Delete Backup"
                      description={<>Are you sure you want to delete <strong>{backup.file_name}</strong>? This action cannot be undone.</>}
                      confirmLabel="Delete"
                      destructive
                      onConfirm={() => deleteBackup(backup)}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Restore from Backup */}
          <Separator className="my-4" />
          <div>
            <h4 className="text-sm font-medium text-foreground mb-1">Restore from Backup</h4>
            <p className="text-xs text-muted-foreground mb-3">
              Upload a previously downloaded JSON backup file to restore {company.name ? <strong>{company.name}</strong> : "the open company"}. This replaces its current
              employees, payroll runs and payslips. Other companies are not affected.
            </p>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />
            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={companyLoading || !company.name}>
              <Upload className="h-4 w-4 mr-2" />
              Upload Backup File
            </Button>
          </div>

          {/* Restore Confirmation Dialog */}
          <Dialog
            open={restoreDialogOpen}
            onOpenChange={(open) => {
              setRestoreDialogOpen(open);
              if (!open) {
                setRestoreFile(null);
                setRestorePreview(null);
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-orange-500" />
                  Confirm Restore from Backup
                </DialogTitle>
              </DialogHeader>
              {restorePreview && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    This will{" "}
                    <span className="font-semibold text-destructive">
                      replace all employees, payroll runs and payslips of {company.name}
                    </span>{" "}
                    with the backup contents. Employees added after this backup are removed, together with their
                    attendance and leave records.
                  </p>
                  <div className="bg-muted rounded-lg p-3 text-sm space-y-1">
                    <p>
                      <span className="font-medium">Company:</span> {company.name}
                    </p>
                    <p>
                      <span className="font-medium">File:</span> {restoreFile?.name}
                    </p>
                    <p>
                      <span className="font-medium">Backup date:</span>{" "}
                      {restorePreview.exported_at ? new Date(restorePreview.exported_at).toLocaleString() : "Unknown"}
                    </p>
                    <p>
                      <span className="font-medium">Employees:</span> {restorePreview.employees.length}
                    </p>
                    <p>
                      <span className="font-medium">Payroll runs:</span> {restorePreview.payroll_runs.length}
                    </p>
                    <p>
                      <span className="font-medium">Payslips:</span> {restorePreview.payslips.length}
                    </p>
                  </div>
                  <div className="flex justify-end gap-3 mt-4">
                    <Button variant="outline" onClick={() => setRestoreDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={handleRestore} disabled={restoring} className="bg-orange-600 text-white hover:bg-orange-700">
                      {restoring && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Yes, Restore {company.name}
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>

        <PayslipDesignSettings companyId={activeCompanyId} />

        {/* Roles & Permissions */}
        <RolesPermissions />

        {/* Attendance & Overtime Integration */}
        <div className="glass rounded-3xl p-6">
          <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Attendance & Overtime
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Automatically calculate overtime pay from attendance records when generating payroll.
            This feature is optional and can be enabled per company.
          </p>
          
          <div className="flex items-center justify-between mb-4">
            <div>
              <Label>Enable Attendance-Based Overtime</Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                {overtimeEnabled 
                  ? "Overtime hours will be calculated from attendance logs during payroll runs"
                  : "Manual overtime entry only"}
              </p>
            </div>
            <Switch checked={overtimeEnabled} onCheckedChange={setOvertimeEnabled} />
          </div>

          {overtimeEnabled && (
            <>
              <Separator className="my-4" />
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Daily Hours Threshold</Label>
                  <Input
                    type="number"
                    value={overtimeThreshold}
                    onChange={(e) => setOvertimeThreshold(e.target.value)}
                    placeholder="8"
                    className="tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">Hours worked in a day beyond this are overtime. Staff should clock out for breaks, or the break counts as work.</p>
                </div>
                <div className="space-y-2">
                  <Label>Overtime Rate Multiplier</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={overtimeMultiplier}
                    onChange={(e) => setOvertimeMultiplier(e.target.value)}
                    placeholder="1.5"
                    className="tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">Hourly rate × multiplier (e.g., 1.5x)</p>
                </div>
              </div>
            </>
          )}

          <div className="mt-4">
            <Button onClick={saveOvertimeSettings} size="sm" disabled={overtimeSaving}>
              {overtimeSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save Overtime Settings
            </Button>
          </div>
        </div>

        {/* Statutory Rates */}
        <div className="glass rounded-3xl p-6">
          <h3 className="font-semibold text-foreground mb-2">Statutory Rates</h3>
          <p className="text-xs text-muted-foreground mb-4">
            {ratesUnlocked
              ? "Rates are unlocked. Edit values and save, or reset to defaults."
              : "Toggle 'Override Statutory Rates' below to manually edit rates."}
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>EPF Employee Rate (%)</Label>
              <Input
                value={
                  ratesUnlocked ? editRates.epfEmployeeRate : `${(statutoryConfig.epfEmployeeRate * 100).toFixed(0)}%`
                }
                onChange={(e) => setEditRates({ ...editRates, epfEmployeeRate: e.target.value })}
                readOnly={!ratesUnlocked}
                className={ratesUnlocked ? "tabular-nums" : "bg-muted tabular-nums"}
              />
            </div>
            <div className="space-y-2">
              <Label>EPF Employer Rate ≤ RM5,000 (%)</Label>
              <Input
                value={
                  ratesUnlocked ? editRates.epfEmployerRate : `${(statutoryConfig.epfEmployerRate * 100).toFixed(0)}%`
                }
                onChange={(e) => setEditRates({ ...editRates, epfEmployerRate: e.target.value })}
                readOnly={!ratesUnlocked}
                className={ratesUnlocked ? "tabular-nums" : "bg-muted tabular-nums"}
              />
            </div>
            <div className="space-y-2">
              <Label>EPF Employer Rate &gt; RM5,000 (%)</Label>
              <Input
                value={
                  ratesUnlocked
                    ? editRates.epfEmployerRateAbove5k
                    : `${(statutoryConfig.epfEmployerRateAbove5k * 100).toFixed(0)}%`
                }
                onChange={(e) => setEditRates({ ...editRates, epfEmployerRateAbove5k: e.target.value })}
                readOnly={!ratesUnlocked}
                className={ratesUnlocked ? "tabular-nums" : "bg-muted tabular-nums"}
              />
            </div>
            <div className="space-y-2">
              <Label>SOCSO, EIS and Lindung 24 Jam</Label>
              <Input value="PERKESO schedule (RM6,000 ceiling)" readOnly className="bg-muted tabular-nums" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            These EPF rates are for citizens and permanent residents under 60. Foreign workers and employees aged 60 and
            over use their own official rates, which can't be changed here.
          </p>
          <Separator className="my-4" />
          <div className="flex items-center justify-between">
            <div>
              <Label>Override Statutory Rates</Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                {ratesUnlocked
                  ? "Editing enabled — set custom rates below"
                  : "Toggle to manually edit all statutory rates"}
              </p>
            </div>
            <Switch checked={ratesUnlocked} onCheckedChange={toggleRatesUnlocked} />
          </div>
          {ratesUnlocked && (
            <>
              <Separator className="my-4" />
              <div className="flex items-center justify-between">
                <div>
                  <Label>PCB (Monthly Tax Deduction)</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">Enable or disable PCB calculation</p>
                </div>
                <Switch
                  checked={editRates.pcbEnabled}
                  onCheckedChange={(checked) => setEditRates({ ...editRates, pcbEnabled: checked })}
                />
              </div>
            </>
          )}
          {ratesUnlocked && (
            <div className="flex items-center gap-3 mt-4">
              <Button onClick={saveStatutoryRates} size="sm" disabled={ratesSaving}>
                {ratesSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                Save Rates
              </Button>
              <Button onClick={resetStatutoryRates} size="sm" variant="outline">
                Reset to Defaults
              </Button>
            </div>
          )}
        </div>

        {/* Data Management */}
        <div className="glass rounded-3xl !border-destructive/30 p-6">
          <h3 className="font-semibold text-destructive mb-2">Data Management</h3>
          <p className="text-xs text-muted-foreground mb-4">
            Clear all employee records, payroll runs, and payslips to start fresh.
          </p>
          <Dialog
            open={resetDialogOpen}
            onOpenChange={(open) => {
              setResetDialogOpen(open);
              if (!open) setResetConfirm("");
            }}
          >
            <DialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Trash2 className="h-4 w-4 mr-2" />
                Reset All Data
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  Confirm Data Reset
                </DialogTitle>
                <DialogDescription>
                  This will permanently delete all employees, payroll runs, and payslips. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Type <span className="tabular-nums font-semibold text-foreground">{RESET_CONFIRM_WORD}</span> to confirm:
                </p>
                <Input
                  value={resetConfirm}
                  onChange={(e) => setResetConfirm(e.target.value)}
                  placeholder={RESET_CONFIRM_WORD}
                  className="tabular-nums"
                  autoComplete="off"
                />
              </div>
              <div className="flex justify-end gap-3 mt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setResetDialogOpen(false);
                    setResetConfirm("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleReset}
                  disabled={resetting || resetConfirm !== RESET_CONFIRM_WORD}
                >
                  {resetting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Yes, Reset Everything
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </AppLayout>
  );
};

export default Settings;
