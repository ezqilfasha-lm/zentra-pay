import { LayoutDashboard, Users, Calculator, FileText, Settings, LogOut, ShieldCheck, Building2, Clock, CalendarDays, Megaphone } from "lucide-react";
import zentraPayLogo from "@/assets/zentrapay-logo.png";
import { NavLink } from "@/components/NavLink";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { useLocation } from "react-router-dom";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const allItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard, module: null },
  { title: "Employees", url: "/employees", icon: Users, module: "employees" as const },
  { title: "Attendance", url: "/attendance", icon: Clock, module: "attendance" as const },
  { title: "Leave", url: "/leave", icon: CalendarDays, module: "leave" as const },
  { title: "Payroll", url: "/payroll", icon: Calculator, module: "payroll" as const },
  { title: "Payslips", url: "/payslips", icon: FileText, module: "payslips" as const },
  { title: "Announcements", url: "/announcements", icon: Megaphone, module: "announcements" as const },
  { title: "Settings", url: "/settings", icon: Settings, module: "settings" as const },
];

const menuButtonClass = "h-11 rounded-[14px] p-0";

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();
  const currentPath = location.pathname;
  const { companyName } = usePayrollStore();
  const { user, role, modulePermissions, signOut, isSuperAdmin, activeCompanyId, setActiveCompanyId, companies } =
    useAuth();
  const { fetchAll } = usePayrollStore();

  const isAdminOrSuper = role === "super_admin";

  const mainItems = allItems.filter((item) => {
    if (!item.module) return true;
    if (isAdminOrSuper) return true;
    return modulePermissions[item.module];
  });

  const handleCompanySwitch = (companyId: string) => {
    setActiveCompanyId(companyId);
    // Re-fetch data for the new company
    fetchAll(companyId);
  };

  return (
    <Sidebar variant="floating" collapsible="icon">
      <SidebarHeader className="px-4 pt-5 pb-3">
        <div className="flex items-center gap-3">
          <img src={zentraPayLogo} alt="ZentraPay" className="h-9 w-9 rounded-[10px] object-cover" />
          {!collapsed && (
            <div className="flex flex-col">
              <span className="text-[17px] font-bold text-foreground tracking-[-0.02em]">ZentraPay</span>
              <span className="text-[11px] text-muted-foreground">
                By Fashatron Solutions
              </span>
            </div>
          )}
        </div>
        {/* Company Switcher for Super Admin */}
        {!collapsed && isSuperAdmin && companies.length > 0 && (
          <div className="mt-3">
            <Select value={activeCompanyId || ""} onValueChange={handleCompanySwitch}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select company" />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-muted-foreground text-xs font-semibold">
            {!collapsed && "Main Menu"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => {
                const active = item.url === "/" ? currentPath === "/" : currentPath.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={active} className={menuButtonClass}>
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        className="flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-sm font-medium transition-colors text-sidebar-foreground hover:bg-white/50"
                        activeClassName="bg-white/90 text-foreground font-semibold shadow-[0_6px_16px_-8px_hsl(var(--foreground)/0.3),inset_0_1px_0_#fff] [&>svg]:text-accent"
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isSuperAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel className="text-muted-foreground text-xs font-semibold">
              {!collapsed && "Admin"}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {isSuperAdmin && (
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={currentPath === "/companies"} className={menuButtonClass}>
                      <NavLink
                        to="/companies"
                        className="flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-sm font-medium transition-colors text-sidebar-foreground hover:bg-white/50"
                        activeClassName="bg-white/90 text-foreground font-semibold shadow-[0_6px_16px_-8px_hsl(var(--foreground)/0.3),inset_0_1px_0_#fff] [&>svg]:text-accent"
                      >
                        <Building2 className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Companies</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={currentPath === "/user-management"} className={menuButtonClass}>
                    <NavLink
                      to="/user-management"
                      className="flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-sm font-medium transition-colors text-sidebar-foreground hover:bg-white/50"
                      activeClassName="bg-white/90 text-foreground font-semibold shadow-[0_6px_16px_-8px_hsl(var(--foreground)/0.3),inset_0_1px_0_#fff] [&>svg]:text-accent"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      {!collapsed && <span>User Management</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="p-3">
        {!collapsed && (
          <div className="space-y-2">
            <div className="rounded-[18px] border border-white/80 bg-white/60 px-3.5 py-3">
              <p className="text-[11px] text-muted-foreground">Logged in as</p>
              <p className="text-[13px] font-semibold text-foreground mt-0.5 truncate">{user?.email}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {role === "super_admin" ? "Super Admin" : role}
              </p>
            </div>
            <ChangePasswordDialog />
            <button
              onClick={signOut}
              className="flex h-10 w-full items-center gap-2 rounded-[14px] px-3.5 text-[13px] font-medium text-accent hover:bg-white/50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
