import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Payroll from "./pages/Payroll";
import Payslips from "./pages/Payslips";
import Settings from "./pages/Settings";
import Attendance from "./pages/Attendance";
import Leave from "./pages/Leave";
import Announcements from "./pages/Announcements";
import UserManagement from "./pages/UserManagement";
import CompanyManagement from "./pages/CompanyManagement";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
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
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
