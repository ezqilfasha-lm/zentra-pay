import zentraPayLogo from "@/assets/zentrapay-logo.png";

export const darkFieldClass =
  "h-[50px] rounded-[14px] border-white/20 bg-white/[0.08] text-[15px] text-white placeholder:text-[#AEB9CC] focus-visible:ring-mint focus-visible:ring-offset-0 focus:ring-mint focus:ring-offset-0";

interface AuthCardProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

export function AuthCard({ title, description, children }: AuthCardProps) {
  return (
    <div className="login-backdrop flex min-h-screen flex-col items-center justify-center gap-8 px-6 py-10 text-white">
      <div className="flex items-center gap-3">
        <img src={zentraPayLogo} alt="" className="h-11 w-11 rounded-xl object-cover" />
        <span className="text-xl font-bold tracking-[-0.02em]">ZentraPay</span>
      </div>
      <main className="glass-on-dark w-full max-w-[420px] space-y-5 rounded-[32px] px-9 py-10">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-[-0.03em]">{title}</h1>
          <p className="text-[15px] text-[#C5CEDD]">{description}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
