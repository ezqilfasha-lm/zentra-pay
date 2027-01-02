import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AuthCard, darkFieldClass } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    setProblem(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error?.status === 429) {
        setProblem("Too many requests. Please wait a few minutes and try again.");
        return;
      }
      if (error) console.error(error);
      setSent(true);
    } catch {
      setProblem("Could not reach ZentraPay. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  const backToSignIn = (
    <Link to="/login" className="block text-center text-sm font-medium text-mint hover:underline">Back to sign in</Link>
  );

  if (sent) {
    return (
      <AuthCard title="Check your email" description={`If ${email.trim()} has a ZentraPay account, a link to set a new password is on its way.`}>
        <p className="text-sm text-[#C5CEDD]">
          Nothing after a few minutes? Check your spam folder, then ask your company administrator.
        </p>
        {backToSignIn}
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Forgot password" description="Enter your work email and we'll send you a link to set a new password.">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="forgot-email" className="text-[13px] text-[#DCE3EE]">Email</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={darkFieldClass}
          />
        </div>
        {problem && <p role="alert" className="text-sm text-red-300">{problem}</p>}
        <Button type="submit" variant="mint" className="h-[50px] w-full text-[15px]" disabled={sending}>
          {sending ? "Sending..." : "Send link"}
        </Button>
      </form>
      {backToSignIn}
    </AuthCard>
  );
}
