import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { KeyRound, Loader2 } from "lucide-react";

const MIN_PASSWORD_LENGTH = 8;
const emptyForm = { current: "", next: "", confirm: "" };

function findProblem({ current, next, confirm }: typeof emptyForm): string | null {
  if (!current || !next || !confirm) return "Please fill in all three fields";
  if (next.length < MIN_PASSWORD_LENGTH) return `New password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (next !== confirm) return "The new passwords do not match";
  if (next === current) return "Choose a password different from your current one";
  return null;
}

export function ChangePasswordDialog() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [problem, setProblem] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (saving) return;
    setOpen(nextOpen);
    setForm(emptyForm);
    setProblem(null);
  };

  const changePassword = async (): Promise<string | null> => {
    if (!user?.email) return "Please sign in again before changing your password";

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: form.current,
    });
    if (signInError) {
      return signInError.code === "invalid_credentials" ? "Your current password is incorrect" : signInError.message;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: form.next });
    return updateError?.message ?? null;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = findProblem(form);
    setProblem(invalid);
    if (invalid) return;

    setSaving(true);
    try {
      const failure = await changePassword();
      setProblem(failure);
      if (failure) return;
      setOpen(false);
      setForm(emptyForm);
      toast.success("Password changed");
    } catch {
      setProblem("Could not change your password. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof typeof emptyForm, label: string, autoComplete: string) => (
    <div className="space-y-2">
      <Label htmlFor={`password-${key}`}>{label}</Label>
      <Input
        id={`password-${key}`}
        type="password"
        autoComplete={autoComplete}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button className="flex h-10 w-full items-center gap-2 rounded-[14px] px-3.5 text-[13px] font-medium text-foreground hover:bg-white/50 transition-colors">
          <KeyRound className="h-3.5 w-3.5" />
          Change Password
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change Password</DialogTitle>
          <DialogDescription>Use at least {MIN_PASSWORD_LENGTH} characters.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {field("current", "Current password", "current-password")}
          {field("next", "New password", "new-password")}
          {field("confirm", "Repeat new password", "new-password")}
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
