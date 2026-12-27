import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { findNewPasswordProblem, MIN_PASSWORD_LENGTH } from "@/domain/passwordRules";
import { AuthCard, darkFieldClass } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ResetPassword() {
  const { user, loading, passwordRecovery, signOut } = useAuth();
  const navigate = useNavigate();
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = findNewPasswordProblem(next, confirm);
    setProblem(invalid);
    if (invalid) return;

    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) {
        setProblem(error.message);
        return;
      }
      await signOut();
      toast.success("Password changed. Sign in with your new password.");
      navigate("/login", { replace: true });
    } catch {
      setProblem("Could not change your password. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!passwordRecovery && loading) {
    return <AuthCard title="Set a new password" description="Checking your link..."><></></AuthCard>;
  }

  if (!passwordRecovery || !user) {
    return (
      <AuthCard title="Link not valid" description="This link has expired or was already used.">
        <Button asChild variant="mint" className="h-[50px] w-full text-[15px]">
          <Link to="/forgot-password">Get a new link</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Set a new password" description={`For ${user.email}. Use at least ${MIN_PASSWORD_LENGTH} characters.`}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="reset-next" className="text-[13px] text-[#DCE3EE]">New password</Label>
          <Input id="reset-next" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} className={darkFieldClass} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reset-confirm" className="text-[13px] text-[#DCE3EE]">Repeat new password</Label>
          <Input id="reset-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={darkFieldClass} />
        </div>
        {problem && <p role="alert" className="text-sm text-red-300">{problem}</p>}
        <Button type="submit" variant="mint" className="h-[50px] w-full text-[15px]" disabled={saving}>
          {saving ? "Saving..." : "Save password"}
        </Button>
      </form>
    </AuthCard>
  );
}
