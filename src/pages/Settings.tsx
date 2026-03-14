import { useState, useEffect, useRef, useCallback } from "react";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
// import { supabase } from "@/integrations/supabase/client";
import { getOne, getMany, updateOne, deleteOne } from "@/firebase/firestore";
import { downloadFile, removeFile } from "@/firebase/storage";
import { callFunction } from "@/firebase/functions";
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
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Save, Trash2, Loader2, Download, Database, RefreshCw, Upload, Clock } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { RolesPermissions } from "@/components/RolesPermissions";

interface Backup {
  id: string;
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
  const { statutoryConfig, resetEmployees, fetchAll, initialized, updateStatutoryConfig } = usePayrollStore();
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
  const [resetPin, setResetPin] = useState("");
  const [pinError, setPinError] = useState("");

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
    eisEmployeeRate: (statutoryConfig.eisEmployeeRate * 100).toString(),
    eisWageCap: statutoryConfig.eisWageCap.toString(),
    pcbEnabled: statutoryConfig.pcbEnabled,
  });

  // Overtime settings state
  const [overtimeEnabled, setOvertimeEnabled] = useState(
    (statutoryConfig as any).attendanceOvertimeEnabled || false
  );
  const [overtimeThreshold, setOvertimeThreshold] = useState(
    ((statutoryConfig as any).overtimeHoursThreshold || 8).toString()
  );
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(
    ((statutoryConfig as any).overtimeRateMultiplier || 1.5).toString()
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

    getOne<{ name: string; registration_number: string; address: string }>("companies", activeCompanyId).then(({ data, error }) => {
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
      eisEmployeeRate: (statutoryConfig.eisEmployeeRate * 100).toString(),
      eisWageCap: statutoryConfig.eisWageCap.toString(),
      pcbEnabled: statutoryConfig.pcbEnabled,
    });
    setOvertimeEnabled((statutoryConfig as any).attendanceOvertimeEnabled || false);
    setOvertimeThreshold(((statutoryConfig as any).overtimeHoursThreshold || 8).toString());
    setOvertimeMultiplier(((statutoryConfig as any).overtimeRateMultiplier || 1.5).toString());
  }, [statutoryConfig]);

  useEffect(() => {
    if (user) {
      getOne<{ name: string }>("profiles", user.id).then(({ data }) => {
        setProfileName(data?.name || "");
        setProfileLoading(false);
      });
      fetchBackups();
    }
  }, [user]);

  const fetchBackups = async () => {
    setBackupsLoading(true);
    const { data, error } = await getMany("backups", { orderByField: "created_at", orderAsc: false, limitCount: 20 });
    if (!error && data) {
      setBackups(data as Backup[]);
    }
    setBackupsLoading(false);
  };

  const generateBackup = async () => {
    setGeneratingBackup(true);
    try {
      const { data, error } = await callFunction<{ format: string }, { file_name?: string }>("generateBackup", { format: backupFormat });
      if (error) throw error;
      toast.success(`Backup created: ${(data as any)?.file_name ?? "backup"}`);
      await fetchBackups();
    } catch (err: any) {
      toast.error(err?.message || "Failed to generate backup");
    }
    setGeneratingBackup(false);
  };

  const downloadBackup = async (backup: Backup) => {
    try {
      const data = await downloadFile("backups", backup.storage_path);
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = backup.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download backup");
    }
  };

  const deleteBackup = async (backup: Backup) => {
    await removeFile("backups", backup.storage_path);
    await deleteOne("backups", backup.id);
    toast.success("Backup deleted");
    await fetchBackups();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".json")) {
      toast.error("Only JSON backup files are supported for restore");
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.employees || !parsed.payroll_runs || !parsed.payslips) {
        toast.error("Invalid backup file format");
        return;
      }
      setRestoreFile(file);
      setRestorePreview(parsed);
      setRestoreDialogOpen(true);
    } catch {
      toast.error("Failed to parse backup file");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRestore = async () => {
    if (!restorePreview) return;
    setRestoring(true);
    try {
      const { data, error } = await callFunction<{ backup: any }, { restored?: { employees: number; payroll_runs: number; payslips: number } }>("restoreBackup", { backup: restorePreview });
      if (error) throw error;
      const restored = (data as any)?.restored;
      toast.success(
        restored
          ? `Restored ${restored.employees} employees, ${restored.payroll_runs} payroll runs, ${restored.payslips} payslips`
          : "Restore completed",
      );
      setRestoreDialogOpen(false);
      setRestoreFile(null);
      setRestorePreview(null);
      fetchAll(activeCompanyId);
    } catch (err: any) {
      toast.error(err?.message || "Failed to restore backup");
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
    setRatesSaving(true);
    const customRates = {
      epfEmployeeRate: parseFloat(editRates.epfEmployeeRate) / 100,
      epfEmployerRate: parseFloat(editRates.epfEmployerRate) / 100,
      epfEmployerRateAbove5k: parseFloat(editRates.epfEmployerRateAbove5k) / 100,
      eisEmployeeRate: parseFloat(editRates.eisEmployeeRate) / 100,
      eisEmployerRate: parseFloat(editRates.eisEmployeeRate) / 100,
      eisWageCap: parseFloat(editRates.eisWageCap),
      pcbEnabled: editRates.pcbEnabled,
    };
    await updateStatutoryConfig(customRates);
    setRatesSaving(false);
    toast.success("Statutory rates updated");
  };

  const resetStatutoryRates = async () => {
    await updateStatutoryConfig(null);
    setRatesUnlocked(false);
    toast.success("Statutory rates reset to defaults");
  };

  const saveOvertimeSettings = async () => {
    setOvertimeSaving(true);
    const currentConfig = { ...(statutoryConfig as any) };
    const updatedConfig = {
      ...currentConfig,
      attendanceOvertimeEnabled: overtimeEnabled,
      overtimeHoursThreshold: parseFloat(overtimeThreshold) || 8,
      overtimeRateMultiplier: parseFloat(overtimeMultiplier) || 1.5,
    };
    await updateStatutoryConfig(updatedConfig);
    setOvertimeSaving(false);
    toast.success("Overtime settings saved");
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const [companySaving, setCompanySaving] = useState(false);

  const saveCompany = async () => {
    if (!activeCompanyId) return;
    setCompanySaving(true);
    const { error } = await updateOne("companies", activeCompanyId, {
      name: company.name,
      registration_number: company.registrationNumber,
      address: company.address,
    });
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
    const { error } = await updateOne("profiles", user.id, { name: profileName });
    setProfileSaving(false);
    if (error) {
      toast.error("Failed to update profile");
    } else {
      toast.success("Profile name updated");
    }
  };

  const handleReset = async () => {
    setResetting(true);
    await resetEmployees(activeCompanyId || "");
    setResetting(false);
    setResetDialogOpen(false);
    setResetPin("");
    setPinError("");
    toast.success("All employee data has been cleared");
  };

  return (
    <AppLayout title="Settings">
      <div className="max-w-2xl space-y-8 animate-fade-in">
        {/* Admin Profile */}
        <div className="bg-card border rounded-xl p-6">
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
        <div className="bg-card border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
            <Database className="h-5 w-5" />
            Database Backups
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Generate and download backups of your data. Automatic backups run daily.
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
            <Button onClick={generateBackup} size="sm" disabled={generatingBackup}>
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
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => downloadBackup(backup)}>
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => deleteBackup(backup)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
              Upload a previously downloaded JSON backup file to restore your data. This will replace all current data.
            </p>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />
            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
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
                    This will <span className="font-semibold text-destructive">replace all current data</span> with the
                    backup contents:
                  </p>
                  <div className="bg-muted rounded-lg p-3 text-sm space-y-1">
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
                    <Button onClick={handleRestore} disabled={restoring} className="bg-orange-600 hover:bg-orange-700">
                      {restoring && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Yes, Restore Data
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>

        {/* Roles & Permissions */}
        <RolesPermissions />

        {/* Attendance & Overtime Integration */}
        <div className="bg-card border rounded-xl p-6">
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
                    className="font-mono"
                  />
                  <p className="text-xs text-muted-foreground">Hours worked beyond this are overtime</p>
                </div>
                <div className="space-y-2">
                  <Label>Overtime Rate Multiplier</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={overtimeMultiplier}
                    onChange={(e) => setOvertimeMultiplier(e.target.value)}
                    placeholder="1.5"
                    className="font-mono"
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
        <div className="bg-card border rounded-xl p-6">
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
                className={ratesUnlocked ? "font-mono" : "bg-muted font-mono"}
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
                className={ratesUnlocked ? "font-mono" : "bg-muted font-mono"}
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
                className={ratesUnlocked ? "font-mono" : "bg-muted font-mono"}
              />
            </div>
            <div className="space-y-2">
              <Label>EIS Rate (%)</Label>
              <Input
                value={
                  ratesUnlocked ? editRates.eisEmployeeRate : `${(statutoryConfig.eisEmployeeRate * 100).toFixed(1)}%`
                }
                onChange={(e) => setEditRates({ ...editRates, eisEmployeeRate: e.target.value })}
                readOnly={!ratesUnlocked}
                className={ratesUnlocked ? "font-mono" : "bg-muted font-mono"}
              />
            </div>
            <div className="space-y-2">
              <Label>EIS Wage Cap (RM)</Label>
              <Input
                value={ratesUnlocked ? editRates.eisWageCap : `RM ${statutoryConfig.eisWageCap.toLocaleString()}`}
                onChange={(e) => setEditRates({ ...editRates, eisWageCap: e.target.value })}
                readOnly={!ratesUnlocked}
                className={ratesUnlocked ? "font-mono" : "bg-muted font-mono"}
              />
            </div>
          </div>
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
        <div className="bg-card border border-destructive/30 rounded-xl p-6">
          <h3 className="font-semibold text-destructive mb-2">Data Management</h3>
          <p className="text-xs text-muted-foreground mb-4">
            Clear all employee records, payroll runs, and payslips to start fresh.
          </p>
          <Dialog
            open={resetDialogOpen}
            onOpenChange={(open) => {
              setResetDialogOpen(open);
              if (!open) setResetPin("");
              setPinError("");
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
                <p className="text-sm text-muted-foreground">Enter the 4-digit security PIN to proceed:</p>
                <div className="flex justify-center">
                  <InputOTP
                    maxLength={4}
                    value={resetPin}
                    onChange={(val) => {
                      setResetPin(val);
                      setPinError("");
                    }}
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                {pinError && <p className="text-sm text-destructive text-center">{pinError}</p>}
              </div>
              <div className="flex justify-end gap-3 mt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setResetDialogOpen(false);
                    setResetPin("");
                    setPinError("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (resetPin !== "4473") {
                      setPinError("Incorrect PIN. Please try again.");
                      setResetPin("");
                      return;
                    }
                    handleReset();
                  }}
                  disabled={resetting || resetPin.length !== 4}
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
