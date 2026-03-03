import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

const Settings = () => {
  const { statutoryConfig, companyName } = usePayrollStore();

  return (
    <AppLayout title="Settings">
      <div className="max-w-2xl space-y-8 animate-fade-in">
        <div className="bg-card border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4">Company Information</h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Company Name</Label>
              <Input value={companyName} readOnly className="bg-muted" />
            </div>
          </div>
        </div>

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
      </div>
    </AppLayout>
  );
};

export default Settings;
