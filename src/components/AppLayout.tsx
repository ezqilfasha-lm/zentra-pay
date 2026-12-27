import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { AccountMenu } from "@/components/AccountMenu";
import { PayrollAIChat } from "@/components/PayrollAIChat";

interface AppLayoutProps {
  children: React.ReactNode;
  title?: string;
  eyebrow?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export function AppLayout({ children, title, eyebrow, badge, actions }: AppLayoutProps) {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <main className="flex-1 min-w-0 px-4 py-6 md:px-8 md:py-9">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-start gap-2">
              <SidebarTrigger className="mt-1 text-muted-foreground" />
              <div className="space-y-1.5">
                {eyebrow && <p className="text-sm text-muted-foreground">{eyebrow}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  {title && <h1 className="text-3xl md:text-[34px] font-bold leading-tight tracking-[-0.03em]">{title}</h1>}
                  {badge}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {actions}
              <AccountMenu />
            </div>
          </header>
          {children}
        </main>
        <PayrollAIChat />
      </div>
    </SidebarProvider>
  );
}
