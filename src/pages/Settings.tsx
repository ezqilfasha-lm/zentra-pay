import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertTriangle, Save, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

const Settings = () => {
  const { statutoryConfig, companyName, companyRegistration, companyAddress, updateCompany, resetEmployees, fetchAll, initialized } = usePayrollStore();
  const { user } = useAuth();

  useEffect(() => {
    if (!initialized) fetchAll();
  }, [initialized, fetchAll]);

  const [company, setCompany] = useState({ name: companyName, registrationNumber: companyRegistration, address: companyAddress });
  const [profileName, setProfileName] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Sync local state when store loads from DB
  useEffect(() => {
    setCompany({ name: companyName, registrationNumber: companyRegistration, address: companyAddress });
  }, [companyName, companyRegistration, companyAddress]);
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

  const [companySaving, setCompanySaving] = useState(false);

  const saveCompany = async () => {
    setCompanySaving(true);
    await updateCompany(company);
    setCompanySaving(false);
    toast.success("Company info updated");
  };

  const saveProfile = async () => {
    if (!user) return;
    setProfileSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ name: profileName })
      .eq("id", user.id);
    setProfileSaving(false);
    if (error) {
      toast.error("Failed to update profile");
    } else {
      toast.success("Profile name updated");
    }
  };

  const handleReset = async () => {
    setResetting(true);
    await resetEmployees();
    setResetting(false);
    setResetDialogOpen(false);
    toast.success("All employee data has been cleared");
  };

  return (
    <AppLayout title="Settings">
      <div className="max-w-2xl space-y-8 animate-fade-in">
        {/* Company Information */}
        <div className="bg-card border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4">Company Information</h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Company Name</Label>
              <Input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Registration Number</Label>
              <Input value={company.registrationNumber} onChange={(e) => setCompany({ ...company, registrationNumber: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Address</Label>
              <Input value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })} />
            </div>
            <Button onClick={saveCompany} size="sm" disabled={companySaving}>
              {companySaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save Company Info
            </Button>
          </div>
        </div>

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

        {/* Statutory Rates */}
        <div className="bg-card border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4">Statutory Rates</h3>
          <p className="text-xs text-muted-foreground mb-4">These rates are used for payroll calculations. Contact support to modify.</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>EPF Employee Rate</Label>
              <Input value={`${(statutoryConfig.epfEmployeeRate * 100).toFixed(0)}%`} readOnly className="bg-muted font-mono" />
            </div>
            <div className="space-y-2">
              <Label>EPF Employer Rate (≤ RM5,000)</Label>
              <Input value={`${(statutoryConfig.epfEmployerRate * 100).toFixed(0)}%`} readOnly className="bg-muted font-mono" />
            </div>
            <div className="space-y-2">
              <Label>EPF Employer Rate (&gt; RM5,000)</Label>
              <Input value={`${(statutoryConfig.epfEmployerRateAbove5k * 100).toFixed(0)}%`} readOnly className="bg-muted font-mono" />
            </div>
            <div className="space-y-2">
              <Label>EIS Rate</Label>
              <Input value={`${(statutoryConfig.eisEmployeeRate * 100).toFixed(1)}%`} readOnly className="bg-muted font-mono" />
            </div>
            <div className="space-y-2">
              <Label>EIS Wage Cap</Label>
              <Input value={`RM ${statutoryConfig.eisWageCap.toLocaleString()}`} readOnly className="bg-muted font-mono" />
            </div>
          </div>
          <Separator className="my-4" />
          <div className="flex items-center justify-between">
            <div>
              <Label>PCB (Monthly Tax Deduction)</Label>
              <p className="text-xs text-muted-foreground mt-0.5">Enable progressive tax calculation</p>
            </div>
            <Switch checked={statutoryConfig.pcbEnabled} disabled />
          </div>
        </div>

        {/* Data Management */}
        <div className="bg-card border border-destructive/30 rounded-xl p-6">
          <h3 className="font-semibold text-destructive mb-2">Data Management</h3>
          <p className="text-xs text-muted-foreground mb-4">Clear all employee records, payroll runs, and payslips to start fresh.</p>
          <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" size="sm"><Trash2 className="h-4 w-4 mr-2" />Reset All Data</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-destructive" />Confirm Data Reset</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">This will permanently delete all employees, payroll runs, and payslips. This action cannot be undone.</p>
              <div className="flex justify-end gap-3 mt-4">
                <Button variant="outline" onClick={() => setResetDialogOpen(false)}>Cancel</Button>
                <Button variant="destructive" onClick={handleReset} disabled={resetting}>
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
