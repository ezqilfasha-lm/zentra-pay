import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { PayslipDocument } from "@/components/PayslipDocument";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PAYSLIP_TEMPLATES } from "@/domain/payslipDesign";
import { yearToDate } from "@/domain/payslipLines";
import { generateDemoPayroll } from "@/domain/seedData";
import { LOGO_FILE_TYPES, readLogoFile } from "@/lib/logoImage";
import { cn } from "@/lib/utils";
import { usePayrollStore } from "@/stores/payrollStore";

const PREVIEW_SCALE = 0.25;
const demo = generateDemoPayroll();
const samplePayslip = demo.payslips[0];
const sampleYearToDate = yearToDate(samplePayslip, demo.payslips, [demo.run]);

export function PayslipDesignSettings({ companyId }: { companyId: string | null }) {
  const { payslipDesign, updatePayslipDesign, companyName, companyRegistration, companyAddress } = usePayrollStore();
  const [design, setDesign] = useState(payslipDesign);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => setDesign(payslipDesign), [payslipDesign]);

  const chooseLogo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const logo = await readLogoFile(file);
      setDesign((current) => ({ ...current, logo }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "This picture could not be opened");
    }
  };

  const save = async () => {
    setSaving(true);
    const saved = await updatePayslipDesign(design, companyId);
    setSaving(false);
    if (saved) toast.success("Payslip design saved");
    else toast.error("Failed to save the payslip design");
  };

  return (
    <div className="glass rounded-3xl p-6">
      <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
        <FileText className="h-5 w-5" />
        Payslip Design
      </h3>
      <p className="text-xs text-muted-foreground mb-4">
        Used for every payslip you view, download, email or share, including past months. Pay figures never change.
      </p>

      <div role="radiogroup" aria-label="Payslip template" className="flex flex-wrap items-start gap-4">
        {PAYSLIP_TEMPLATES.map((template) => {
          const selected = design.template === template.id;
          return (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={template.name}
              onClick={() => setDesign({ ...design, template: template.id })}
              className={cn("rounded-2xl border-2 p-3 text-left transition-colors", selected ? "border-foreground" : "border-transparent hover:border-foreground/20")}
            >
              <span aria-hidden="true" className="block overflow-hidden rounded-lg border bg-white" style={{ width: 794 * PREVIEW_SCALE, height: 1000 * PREVIEW_SCALE }}>
                <span className="block" style={{ width: 794, transform: `scale(${PREVIEW_SCALE})`, transformOrigin: "top left" }}>
                  <PayslipDocument
                    payslip={samplePayslip}
                    month={demo.run.month}
                    year={demo.run.year}
                    companyName={companyName}
                    companyRegistration={companyRegistration}
                    companyAddress={companyAddress}
                    design={{ ...design, template: template.id }}
                    yearToDate={sampleYearToDate}
                  />
                </span>
              </span>
              <span className="mt-2 block text-sm font-medium">{template.name}</span>
              <span className="block max-w-[190px] text-xs text-muted-foreground">{template.description}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="payslip-colour">Company colour</Label>
          <Input
            id="payslip-colour"
            type="color"
            className="h-10 w-20 cursor-pointer p-1"
            value={design.accentColor}
            onChange={(e) => setDesign({ ...design, accentColor: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">Used by Classic and Branded. Light colours are darkened so text stays readable.</p>
        </div>
        <div className="space-y-2">
          <Label>Logo</Label>
          <div className="flex flex-wrap items-center gap-3">
            {design.logo && <img src={design.logo} alt="Company logo" className="max-h-10 max-w-[120px] rounded bg-white p-1" />}
            <Button type="button" size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              <Upload className="h-4 w-4 mr-2" />
              {design.logo ? "Replace" : "Upload logo"}
            </Button>
            {design.logo && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setDesign({ ...design, logo: null })}>Remove</Button>
            )}
            <input ref={fileInput} type="file" accept={LOGO_FILE_TYPES.join(",")} onChange={chooseLogo} className="hidden" aria-label="Logo file" />
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG or WebP. Without one, Classic and Branded show your initials.</p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 rounded-lg border p-3">
        <div>
          <Label htmlFor="employer-cost">Show total employer cost</Label>
          <p className="text-xs text-muted-foreground mt-0.5">Employees will see their gross pay plus your EPF, SOCSO and EIS contributions</p>
        </div>
        <Switch id="employer-cost" checked={design.showEmployerCost} onCheckedChange={(showEmployerCost) => setDesign({ ...design, showEmployerCost })} />
      </div>

      <Button onClick={save} size="sm" className="mt-4" disabled={saving}>
        {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
        Save Payslip Design
      </Button>
    </div>
  );
}
