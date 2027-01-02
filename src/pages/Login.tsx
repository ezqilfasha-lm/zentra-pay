import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { darkFieldClass } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import zentraPayLogo from "@/assets/zentrapay-logo.png";
import { Building2 } from "lucide-react";

interface Company {
  id: string;
  name: string;
}

const monthlySteps = ["Run payroll", "Review", "Finalize", "Send payslips"];

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Pre-auth: read only (id, name) via a SECURITY DEFINER RPC. The companies
    // table is no longer world-readable (migration 20260725100003).
    supabase.rpc("list_login_companies").then(({ data }) => {
      setCompanies((data as Company[]) || []);
      setLoadingCompanies(false);
    });
  }, []);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!selectedCompanyId) {
      toast({ title: "Select a company", description: "Please select a company before signing in.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setLoading(false);
      toast({ title: "Login failed", description: error.message, variant: "destructive" });
      return;
    }

    // Verify user belongs to the selected company (super_admins bypass)
    const userId = authData.user.id;
    const [{ data: roleData }, { data: profileData }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId).single(),
      supabase.from("profiles").select("company_id").eq("id", userId).single(),
    ]);

    const userRole = roleData?.role;
    const userCompanyId = (profileData as any)?.company_id;

    if (userRole === "super_admin") {
      // Super admin can log into any company — store the selected one
      localStorage.setItem("zentrapay_active_company", selectedCompanyId);
      setLoading(false);
      navigate("/");
      return;
    }

    if (userCompanyId !== selectedCompanyId) {
      await supabase.auth.signOut();
      setLoading(false);
      toast({
        title: "Access denied",
        description: "Your account is not associated with the selected company.",
        variant: "destructive",
      });
      return;
    }

    localStorage.setItem("zentrapay_active_company", selectedCompanyId);
    setLoading(false);
    navigate("/");
  };

  return (
    <div className="login-backdrop min-h-screen text-white flex flex-wrap items-stretch gap-12 px-6 py-10 md:px-16 md:py-12">
      <div className="flex min-w-0 flex-[1_1_520px] flex-col justify-between gap-12">
        <div className="flex items-center gap-3">
          <img src={zentraPayLogo} alt="" className="h-11 w-11 rounded-xl object-cover" />
          <span className="text-xl font-bold tracking-[-0.02em]">ZentraPay</span>
        </div>
        <div className="max-w-[620px] space-y-5">
          <h1 className="text-5xl md:text-[64px] font-bold leading-[1.04] tracking-[-0.04em] [text-wrap:balance]">
            The infrastructure behind every payday.
          </h1>
          <p className="max-w-[540px] text-lg leading-normal text-[#C5CEDD]">
            Payroll, attendance and leave for Malaysian employers, with EPF, SOCSO, EIS and Lindung 24 Jam worked out on
            the current PERKESO schedule.
          </p>
        </div>
        <ol className="grid max-w-[680px] grid-cols-2 gap-3 sm:grid-cols-4">
          {monthlySteps.map((step, index) => (
            <li key={step} className="glass-on-dark rounded-[18px] px-4 py-3.5 space-y-1">
              <span className="block text-xs font-semibold tabular-nums text-mint">{String(index + 1).padStart(2, "0")}</span>
              <span className="block text-sm font-medium">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex min-w-0 flex-[1_1_420px] xl:flex-[0_1_420px] flex-col items-center justify-center gap-6">
        <form onSubmit={handleLogin} className="glass-on-dark w-full max-w-[420px] space-y-5 rounded-[32px] px-9 py-10">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold tracking-[-0.03em]">Sign in</h2>
            <p className="text-[15px] text-[#C5CEDD]">Choose your company, then use your work email.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="company" className="text-[13px] text-[#DCE3EE]">Company</Label>
            <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
              <SelectTrigger id="company" className={`${darkFieldClass} [&>span]:flex-1 [&>span]:text-left`}>
                <Building2 className="h-4 w-4 mr-2 text-[#AEB9CC]" />
                <SelectValue placeholder={loadingCompanies ? "Loading companies..." : "Select your company"} />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-[13px] text-[#DCE3EE]">Email</Label>
            <Input id="login-email" name="email" type="email" required placeholder="you@company.com" className={darkFieldClass} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password" className="text-[13px] text-[#DCE3EE]">Password</Label>
              <Link to="/forgot-password" className="text-[13px] font-medium text-mint hover:underline">Forgot password?</Link>
            </div>
            <Input id="login-password" name="password" type="password" required className={darkFieldClass} />
          </div>
          <Button type="submit" variant="mint" className="h-[50px] w-full text-[15px]" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
          <p className="text-[13px] leading-normal text-[#C5CEDD]">
            No account yet? Your company administrator creates it for you.
          </p>
        </form>
        <p className="text-xs text-[#AEB9CC]">Developed by Fashatron Solutions</p>
      </div>
    </div>
  );
}
