import { lazy, Suspense } from "react";
import { ThemeProvider } from "next-themes";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Login from "./pages/Login";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Employees = lazy(() => import("./pages/Employees"));
const Payroll = lazy(() => import("./pages/Payroll"));
const Payslips = lazy(() => import("./pages/Payslips"));
const Settings = lazy(() => import("./pages/Settings"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Leave = lazy(() => import("./pages/Leave"));
const Announcements = lazy(() => import("./pages/Announcements"));
const UserManagement = lazy(() => import("./pages/UserManagement"));
const CompanyManagement = lazy(() => import("./pages/CompanyManagement"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider attribute="class" storageKey="zentrapay-theme" disableTransitionOnChange>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/employees" element={<ProtectedRoute requiredModule="employees"><Employees /></ProtectedRoute>} />
                <Route path="/payroll" element={<ProtectedRoute requiredModule="payroll"><Payroll /></ProtectedRoute>} />
                <Route path="/payslips" element={<ProtectedRoute requiredModule="payslips"><Payslips /></ProtectedRoute>} />
                <Route path="/attendance" element={<ProtectedRoute requiredModule="attendance"><Attendance /></ProtectedRoute>} />
                <Route path="/leave" element={<ProtectedRoute requiredModule="leave"><Leave /></ProtectedRoute>} />
                <Route path="/announcements" element={<ProtectedRoute requiredModule="announcements"><Announcements /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute requiredModule="settings"><Settings /></ProtectedRoute>} />
                <Route path="/user-management" element={<ProtectedRoute allowedRoles={["super_admin"]}><UserManagement /></ProtectedRoute>} />
                <Route path="/companies" element={<ProtectedRoute allowedRoles={["super_admin"]}><CompanyManagement /></ProtectedRoute>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
