
-- Attendance Logs table
CREATE TABLE public.attendance_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE NOT NULL,
  user_id UUID NOT NULL,
  clock_in TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  clock_out TIMESTAMP WITH TIME ZONE,
  total_hours NUMERIC DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view attendance" ON public.attendance_logs
  FOR SELECT USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can insert attendance" ON public.attendance_logs
  FOR INSERT WITH CHECK ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can update attendance" ON public.attendance_logs
  FOR UPDATE USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can delete attendance" ON public.attendance_logs
  FOR DELETE USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Leave Requests table
CREATE TABLE public.leave_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE NOT NULL,
  user_id UUID NOT NULL,
  leave_type TEXT NOT NULL DEFAULT 'annual',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  approved_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view leave requests" ON public.leave_requests
  FOR SELECT USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can insert leave requests" ON public.leave_requests
  FOR INSERT WITH CHECK ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can update leave requests" ON public.leave_requests
  FOR UPDATE USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Company members can delete leave requests" ON public.leave_requests
  FOR DELETE USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Announcements table
CREATE TABLE public.announcements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  target_role TEXT NOT NULL DEFAULT 'all',
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view announcements" ON public.announcements
  FOR SELECT USING ((company_id = get_user_company_id(auth.uid())) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Admins can insert announcements" ON public.announcements
  FOR INSERT WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Admins can update announcements" ON public.announcements
  FOR UPDATE USING (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Admins can delete announcements" ON public.announcements
  FOR DELETE USING (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)
  );

-- Indexes for performance
CREATE INDEX idx_attendance_company_employee ON public.attendance_logs(company_id, employee_id);
CREATE INDEX idx_attendance_company_created ON public.attendance_logs(company_id, created_at);
CREATE INDEX idx_leave_company_employee ON public.leave_requests(company_id, employee_id);
CREATE INDEX idx_leave_company_created ON public.leave_requests(company_id, created_at);
CREATE INDEX idx_announcements_company_created ON public.announcements(company_id, created_at);
