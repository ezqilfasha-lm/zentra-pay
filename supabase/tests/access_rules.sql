BEGIN;
DO $t$
DECLARE
 su uuid:='00000000-0000-4000-8000-000000000001'; aa uuid:='00000000-0000-4000-8000-0000000000a1'; ua uuid:='00000000-0000-4000-8000-0000000000a2';
 ab uuid:='00000000-0000-4000-8000-0000000000b1'; ub uuid:='00000000-0000-4000-8000-0000000000b2';
 ca uuid:='00000000-0000-4000-9000-00000000000a'; cb uuid:='00000000-0000-4000-9000-00000000000b';
 e1 uuid:='00000000-0000-4000-a000-0000000000a1'; e2 uuid:='00000000-0000-4000-a000-0000000000a2'; e3 uuid:='00000000-0000-4000-a000-0000000000b1';
 rf uuid:='00000000-0000-4000-b000-0000000000a1'; rd uuid:='00000000-0000-4000-b000-0000000000a2'; rb uuid:='00000000-0000-4000-b000-0000000000b1';
 p1 uuid:='00000000-0000-4000-c000-0000000000a1'; p2 uuid:='00000000-0000-4000-c000-0000000000a2'; p3 uuid:='00000000-0000-4000-c000-0000000000a3'; p4 uuid:='00000000-0000-4000-c000-0000000000b1';
 x record; n int; res text:=''; pass int:=0; fail int:=0; m text;
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at,aud,role) VALUES (su,'su@t.test',now(),'authenticated','authenticated');
 INSERT INTO auth.users(id,email,email_confirmed_at,aud,role) VALUES (aa,'aa@t.test',now(),'authenticated','authenticated'),(ua,'ua@t.test',now(),'authenticated','authenticated'),(ab,'ab@t.test',now(),'authenticated','authenticated'),(ub,'ub@t.test',now(),'authenticated','authenticated');
 INSERT INTO companies(id,name) VALUES (ca,'A'),(cb,'B');
 ALTER TABLE profiles DISABLE TRIGGER trg_prevent_profile_company_change;
 UPDATE profiles SET company_id=ca WHERE id IN (aa,ua); UPDATE profiles SET company_id=cb WHERE id IN (ab,ub);
 ALTER TABLE profiles ENABLE TRIGGER trg_prevent_profile_company_change;
 UPDATE user_roles SET role='admin' WHERE user_id IN (aa,ab);
 INSERT INTO employees(id,user_id,company_id,name,email,ic_number,position) VALUES (e1,aa,ca,'E1','UA@t.test','1','x'),(e2,aa,ca,'E2','other@t.test','2','x'),(e3,ab,cb,'E3','ub@t.test','3','x');
 INSERT INTO payroll_runs(id,user_id,company_id,month,year,status) VALUES (rf,aa,ca,1,2026,'FINALIZED'),(rd,aa,ca,2,2026,'DRAFT'),(rb,ab,cb,1,2026,'FINALIZED');
 INSERT INTO payslips(id,user_id,company_id,payroll_run_id,employee_id) VALUES (p1,aa,ca,rf,e1),(p2,aa,ca,rf,e2),(p3,aa,ca,rd,e1),(p4,ab,cb,rb,e3);
 INSERT INTO storage.objects(bucket_id,name) VALUES ('payslips',ca||'/'||p1||'.pdf'),('payslips',ca||'/'||p2||'.pdf'),('payslips',cb||'/'||p4||'.pdf');
 INSERT INTO module_permissions(user_id,module,has_access) VALUES (ua,'payroll',true),(ub,'payroll',true);
 INSERT INTO announcements(company_id,title,created_by) VALUES (ca,'a',aa),(cb,'b',ab);
 INSERT INTO attendance_logs(company_id,employee_id,user_id) VALUES (ca,e1,aa),(ca,e2,aa);
 INSERT INTO leave_requests(company_id,employee_id,user_id,start_date,end_date) VALUES (ca,e1,aa,now(),now()),(ca,e2,aa,now(),now());
 FOR x IN SELECT * FROM (VALUES
  (ua,'staff sees only own employee record','select 1 from employees',1),
  (ua,'staff sees only own finalized payslip','select 1 from payslips',1),
  (ua,'staff sees only finalized run','select 1 from payroll_runs',1),
  (ua,'staff reads only own payslip file','select 1 from storage.objects',1),
  (ua,'staff sees only own attendance','select 1 from attendance_logs',1),
  (ua,'staff sees only own leave','select 1 from leave_requests',1),
  (ua,'staff sees company announcements','select 1 from announcements',1),
  (ua,'staff cannot edit own salary','update employees set basic_salary=9',0),
  (ua,'staff cannot edit payslips','update payslips set net_pay=9',0),
  (ua,'staff cannot delete payslips','delete from payslips',0),
  (ua,'staff cannot delete runs','delete from payroll_runs',0),
  (ua,'staff cannot add employee',format('insert into employees(user_id,company_id,name,ic_number,position) values(%L,%L,''z'',''9'',''z'')',ua,ca),-1),
  (ua,'staff cannot upload payslip file',format('insert into storage.objects(bucket_id,name) values(''payslips'',%L)',ca||'/z.pdf'),-1),
  (ua,'staff can clock self in',format('insert into attendance_logs(company_id,employee_id,user_id) values(%L,%L,%L)',ca,e1,ua),1),
  (ua,'staff cannot clock colleague in',format('insert into attendance_logs(company_id,employee_id,user_id) values(%L,%L,%L)',ca,e2,ua),-1),
  (ua,'staff cannot invent hours',format('insert into attendance_logs(company_id,employee_id,user_id,total_hours) values(%L,%L,%L,99)',ca,e1,ua),-1),
  (ua,'staff can request leave',format('insert into leave_requests(company_id,employee_id,user_id,start_date,end_date) values(%L,%L,%L,now(),now())',ca,e1,ua),1),
  (ua,'staff cannot insert approved leave',format('insert into leave_requests(company_id,employee_id,user_id,start_date,end_date,status) values(%L,%L,%L,now(),now(),''approved'')',ca,e1,ua),-1),
  (ua,'staff cannot make self admin',format('insert into user_roles(user_id,role) values(%L,''admin'')',ua),-1),
  (ua,'staff cannot switch company',format('update profiles set company_id=%L where id=%L',cb,ua),-1),
  (ua,'spoofed profile email gains nothing','with u as (update profiles set email=''other@t.test'' where id=auth.uid() returning 1) select 1 from employees',1),
  (ua,'staff cannot use restore',format('select restore_company_backup(%L,export_company_backup(%L))',ca,ca),-1),
  (aa,'admin sees own employees only','select 1 from employees',2),
  (aa,'admin sees own payslips only','select 1 from payslips',3),
  (aa,'admin edits own payslips only','update payslips set net_pay=9',3),
  (aa,'admin adds employee',format('insert into employees(user_id,company_id,name,ic_number,position) values(%L,%L,''z'',''9'',''z'')',aa,ca),1),
  (aa,'admin cannot add to other company',format('insert into employees(user_id,company_id,name,ic_number,position) values(%L,%L,''z'',''9'',''z'')',aa,cb),-1),
  (aa,'admin cannot move employee across',format('update employees set company_id=%L',cb),-1),
  (aa,'admin approves own leave only','update leave_requests set status=''approved''',2),
  (aa,'admin uploads own files',format('insert into storage.objects(bucket_id,name) values(''payslips'',%L)',ca||'/z.pdf'),1),
  (aa,'admin cannot upload elsewhere',format('insert into storage.objects(bucket_id,name) values(''payslips'',%L)',cb||'/z.pdf'),-1),
  (aa,'admin sees own company profiles','select 1 from profiles',2),
  (aa,'admin sees own company roles','select 1 from user_roles',2),
  (aa,'admin cannot change other roles',format('update user_roles set role=''admin'' where user_id=%L',ub),0),
  (aa,'admin can change own staff role',format('update user_roles set role=''moderator'' where user_id=%L',ua),1),
  (aa,'admin cannot create super admin',format('update user_roles set role=''super_admin'' where user_id=%L',ua),-1),
  (aa,'admin cannot add role to super admin',format('insert into user_roles(user_id,role) values(%L,''admin'')',su),-1),
  (aa,'admin cannot change other permissions',format('update module_permissions set has_access=false where user_id=%L',ub),0),
  (aa,'admin cannot announce elsewhere',format('insert into announcements(company_id,title,created_by) values(%L,''x'',%L)',cb,aa),-1),
  (aa,'admin cannot delete other announcements',format('delete from announcements where company_id=%L',cb),0),
  (aa,'admin cannot add roles elsewhere',format('insert into custom_roles(company_id,name) values(%L,''x'')',cb),-1),
  (aa,'admin can restore',format('select restore_company_backup(%L,export_company_backup(%L))',ca,ca),1),
  (aa,'row restore helper is blocked',format('select restore_company_rows(''employees'',%L,''[]'')',ca),-1),
  (su,'super admin sees all payslips','select 1 from payslips',4),
  (su,'super admin sees all profiles','select 1 from profiles',5),
  (su,'super admin edits any role',format('update user_roles set role=''admin'' where user_id=%L',ub),1),
  (NULL::uuid,'anonymous sees no payslips','select 1 from payslips',0),
  (NULL::uuid,'anonymous sees no employees','select 1 from employees',0),
  (NULL::uuid,'anonymous sees no files','select 1 from storage.objects',0),
  (NULL::uuid,'anonymous cannot restore',format('select restore_company_backup(%L,''{}'')',ca),-1)
 ) v(actor,label,q,want) LOOP
  BEGIN
   PERFORM set_config('request.jwt.claims', CASE WHEN x.actor IS NULL THEN '{"role":"anon"}' ELSE json_build_object('sub',x.actor,'role','authenticated')::text END, true);
   IF x.actor IS NULL THEN SET LOCAL ROLE anon; ELSE SET LOCAL ROLE authenticated; END IF;
   EXECUTE x.q; GET DIAGNOSTICS n = ROW_COUNT;
   RAISE EXCEPTION USING ERRCODE='ZZ999', MESSAGE=n::text;
  EXCEPTION WHEN SQLSTATE 'ZZ999' THEN n := SQLERRM::int; m:='';
   WHEN OTHERS THEN n := -1; m := SQLERRM;
  END;
  IF n = x.want THEN pass:=pass+1; ELSE fail:=fail+1; res := res||E'\nFAIL '||x.label||' want '||x.want||' got '||n||' '||m; END IF;
  IF n=-1 AND n=x.want AND m !~ 'row-level security|permission denied|not permitted|Only company admins|Not authenticated' THEN res:=res||E'\nCHECK '||x.label||': '||m; END IF;
 END LOOP;
 RAISE EXCEPTION 'ROLLED BACK pass=% fail=% %', pass, fail, res;
END $t$;
