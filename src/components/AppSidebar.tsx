import { LayoutDashboard, Users, Calculator, FileText, Settings, LogOut, ShieldCheck, Building2, Clock, CalendarDays, Megaphone } from "lucide-react";
import zentraPayLogo from "@/assets/zentrapay-logo.png";
import { NavLink } from "@/components/NavLink";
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
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5">
        <div className="flex items-center gap-3">
          <img src={zentraPayLogo} alt="ZentraPay" className="h-9 w-9 rounded-lg object-cover" />
          {!collapsed && (
            <div className="flex flex-col">
              <span className="text-sm font-bold text-sidebar-foreground tracking-tight">ZentraPay</span>
              <span className="text-[10px] text-sidebar-foreground/50 uppercase tracking-widest">
                By Fashatron Solutions
              </span>
            </div>
          )}
        </div>
        {/* Company Switcher for Super Admin */}
        {!collapsed && isSuperAdmin && companies.length > 0 && (
          <div className="mt-3">
            <Select value={activeCompanyId || ""} onValueChange={handleCompanySwitch}>
              <SelectTrigger className="h-8 text-xs bg-sidebar-accent/50 border-sidebar-border">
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
          <SidebarGroupLabel className="text-sidebar-foreground/40 text-[10px] uppercase tracking-[0.15em]">
            {!collapsed && "Main Menu"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => {
                const active = item.url === "/" ? currentPath === "/" : currentPath.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={active}>
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                        activeClassName="bg-sidebar-accent text-sidebar-foreground font-medium"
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
            <SidebarGroupLabel className="text-sidebar-foreground/40 text-[10px] uppercase tracking-[0.15em]">
              {!collapsed && "Admin"}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {isSuperAdmin && (
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={currentPath === "/companies"}>
                      <NavLink
                        to="/companies"
                        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                        activeClassName="bg-sidebar-accent text-sidebar-foreground font-medium"
                      >
                        <Building2 className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Companies</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={currentPath === "/user-management"}>
                    <NavLink
                      to="/user-management"
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                      activeClassName="bg-sidebar-accent text-sidebar-foreground font-medium"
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

      <SidebarFooter className="px-4 py-4">
        {!collapsed && (
          <div className="space-y-2">
            <div className="rounded-lg bg-sidebar-accent/50 px-3 py-2.5">
              <p className="text-[10px] text-sidebar-foreground/40 uppercase tracking-wider">Logged in as</p>
              <p className="text-xs font-medium text-sidebar-foreground mt-0.5 truncate">{user?.email}</p>
              <p className="text-[10px] text-sidebar-foreground/50 capitalize">
                {role === "super_admin" ? "Super Admin" : role}
              </p>
            </div>
            <button
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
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
