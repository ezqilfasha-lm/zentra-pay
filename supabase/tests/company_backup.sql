BEGIN;

CREATE FUNCTION pg_temp.act_as(_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', _user)::text, true);
  SET LOCAL ROLE authenticated;
END $$;

CREATE FUNCTION pg_temp.snapshot(_company uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'employees', (SELECT jsonb_agg(to_jsonb(t) - 'updated_at' ORDER BY id) FROM public.employees t WHERE company_id = _company),
    'runs', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.payroll_runs t WHERE company_id = _company),
    'payslips', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.payslips t WHERE company_id = _company),
    'attendance', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.attendance_logs t WHERE company_id = _company),
    'leave', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.leave_requests t WHERE company_id = _company))
$$;

CREATE FUNCTION pg_temp.must_fail(_user uuid, _company uuid, _payload jsonb, _expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  _before jsonb := (SELECT jsonb_agg(pg_temp.snapshot(id) ORDER BY id) FROM public.companies);
  _message text;
BEGIN
  BEGIN
    PERFORM pg_temp.act_as(_user);
    PERFORM public.restore_company_backup(_company, _payload);
  EXCEPTION WHEN OTHERS THEN
    _message := SQLERRM;
  END;
  RESET ROLE;
  ASSERT _message LIKE '%' || _expected || '%', format('expected "%s", got "%s"', _expected, _message);
  ASSERT _before = (SELECT jsonb_agg(pg_temp.snapshot(id) ORDER BY id) FROM public.companies), 'a refused restore changed data';
  RAISE NOTICE 'ok: refused with "%"', _message;
END $$;

DO $$
DECLARE
  vendor uuid := '00000000-0000-4000-8000-000000000001';
  admin_a uuid := '00000000-0000-4000-8000-0000000000a1';
  staff_a uuid := '00000000-0000-4000-8000-0000000000a2';
  admin_b uuid := '00000000-0000-4000-8000-0000000000b1';
  co_a uuid := '00000000-0000-4000-9000-00000000000a';
  co_b uuid := '00000000-0000-4000-9000-00000000000b';
  emp_vendor uuid := '00000000-0000-4000-a000-0000000000a1';
  emp_admin uuid := '00000000-0000-4000-a000-0000000000a2';
  emp_late uuid := '00000000-0000-4000-a000-0000000000a3';
  emp_b uuid := '00000000-0000-4000-a000-0000000000b1';
  run_a uuid := '00000000-0000-4000-b000-0000000000a1';
  run_b uuid := '00000000-0000-4000-b000-0000000000b1';
  slip_a uuid := '00000000-0000-4000-c000-0000000000a1';
  slip_b uuid := '00000000-0000-4000-c000-0000000000b1';
  role_a uuid := '00000000-0000-4000-d000-0000000000a1';
  has_payslip_fields boolean;
  backup jsonb;
  before_a jsonb;
  before_b jsonb;
  result jsonb;
  message text;
  n int;
BEGIN
  INSERT INTO auth.users(id, email) VALUES (vendor, 'v@t.test');
  INSERT INTO auth.users(id, email) VALUES (admin_a, 'a@t.test'), (staff_a, 's@t.test'), (admin_b, 'b@t.test');
  INSERT INTO companies(id, name) VALUES (co_a, 'Clinic A'), (co_b, 'Clinic B');
  ALTER TABLE profiles DISABLE TRIGGER trg_prevent_profile_company_change;
  UPDATE profiles SET company_id = co_a WHERE id IN (admin_a, staff_a);
  UPDATE profiles SET company_id = co_b WHERE id = admin_b;
  ALTER TABLE profiles ENABLE TRIGGER trg_prevent_profile_company_change;
  DELETE FROM user_roles WHERE user_id IN (vendor, admin_a, staff_a, admin_b);
  INSERT INTO user_roles(user_id, role) VALUES (vendor, 'super_admin'), (admin_a, 'admin'), (staff_a, 'user'), (admin_b, 'admin');
  INSERT INTO custom_roles(id, company_id, name) VALUES (role_a, co_a, 'Nurse');
  INSERT INTO employees(id, user_id, company_id, name, ic_number, basic_salary, custom_role_id, skbbk_opted_out, is_permanent_resident, date_of_birth) VALUES
    (emp_vendor, vendor, co_a, 'Made by vendor', '1', 3000.55, role_a, true, true, '1965-03-10'),
    (emp_admin, admin_a, co_a, 'Made by admin', '2', 4000, NULL, false, false, NULL),
    (emp_b, vendor, co_b, 'Made by vendor in B', '3', 5000, NULL, false, false, NULL);
  INSERT INTO payroll_runs(id, user_id, company_id, month, year, status) VALUES
    (run_a, vendor, co_a, 1, 2026, 'FINALIZED'), (run_b, vendor, co_b, 1, 2026, 'FINALIZED');
  INSERT INTO payslips(id, user_id, company_id, payroll_run_id, employee_id, net_pay) VALUES
    (slip_a, vendor, co_a, run_a, emp_vendor, 2700.45), (slip_b, vendor, co_b, run_b, emp_b, 4500);
  INSERT INTO attendance_logs(company_id, employee_id, user_id) VALUES (co_a, emp_vendor, admin_a), (co_b, emp_b, admin_b);
  INSERT INTO leave_requests(company_id, employee_id, user_id, start_date, end_date) VALUES
    (co_a, emp_vendor, admin_a, now(), now()), (co_b, emp_b, admin_b, now(), now());

  SELECT count(*) = 4 INTO has_payslip_fields FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'employees'
    AND column_name IN ('employee_no', 'department', 'bank_name', 'bank_account');
  IF has_payslip_fields THEN
    EXECUTE 'UPDATE employees SET employee_no = ''E1'', department = ''Ward'', bank_name = ''Maybank'', bank_account = ''123''';
  END IF;
  RAISE NOTICE 'payslip fields present: %', has_payslip_fields;

  PERFORM pg_temp.act_as(admin_a);
  backup := public.export_company_backup(co_a);
  RESET ROLE;
  ASSERT backup ->> 'company_id' = co_a::text AND backup ->> 'company_name' = 'Clinic A';
  ASSERT jsonb_array_length(backup -> 'employees') = 2, 'backup must include rows made by the vendor';
  ASSERT backup::text NOT LIKE '%' || co_b || '%', 'backup must not include company B';
  before_a := pg_temp.snapshot(co_a);
  before_b := pg_temp.snapshot(co_b);
  RAISE NOTICE 'ok: backup holds all of company A and nothing of company B';

  FOR n IN 1..2 LOOP
    UPDATE employees SET name = 'Changed', basic_salary = 1, is_permanent_resident = false, date_of_birth = NULL, custom_role_id = NULL WHERE id = emp_vendor;
    DELETE FROM employees WHERE id = emp_admin;
    INSERT INTO employees(id, user_id, company_id, name, ic_number) VALUES (emp_late, admin_a, co_a, 'Late', '9');
    UPDATE payslips SET net_pay = 1 WHERE id = slip_a;

    PERFORM pg_temp.act_as(CASE n WHEN 1 THEN admin_a ELSE vendor END);
    result := public.restore_company_backup(co_a, backup);
    RESET ROLE;
    ASSERT result = '{"employees": 2, "payroll_runs": 1, "payslips": 1}'::jsonb, result::text;
    ASSERT pg_temp.snapshot(co_b) = before_b, 'company B changed';
    ASSERT (SELECT jsonb_agg(e - 'user_id') FROM jsonb_array_elements(pg_temp.snapshot(co_a) -> 'employees') e)
         = (SELECT jsonb_agg(e - 'user_id') FROM jsonb_array_elements(before_a -> 'employees') e), 'employees not restored';
    ASSERT pg_temp.snapshot(co_a) #- '{employees}' #- '{runs,0,user_id}' #- '{payslips,0,user_id}'
         = before_a #- '{employees}' #- '{runs,0,user_id}' #- '{payslips,0,user_id}', 'payroll, attendance or leave not kept';
    RAISE NOTICE 'ok: restore % brought company A back and left company B alone', n;
  END LOOP;

  DELETE FROM custom_roles WHERE id = role_a;
  PERFORM pg_temp.act_as(admin_a);
  PERFORM public.restore_company_backup(co_a, backup);
  RESET ROLE;
  ASSERT (SELECT custom_role_id IS NULL FROM employees WHERE id = emp_vendor);
  RAISE NOTICE 'ok: a role deleted since the backup does not block the restore';

  PERFORM pg_temp.must_fail(vendor, co_b, backup, 'belongs to another company');
  PERFORM pg_temp.must_fail(admin_a, co_b, backup, 'Only company admins');
  PERFORM pg_temp.must_fail(admin_b, co_a, backup, 'Only company admins');
  PERFORM pg_temp.must_fail(staff_a, co_a, backup, 'Only company admins');
  PERFORM pg_temp.must_fail(vendor, co_a, backup - 'company_id', 'too old to restore');
  PERFORM pg_temp.must_fail(vendor, co_a, backup - 'payslips', 'Invalid backup format');
  PERFORM pg_temp.must_fail(vendor, NULL, backup, 'another company');
  PERFORM pg_temp.must_fail(vendor, co_a, jsonb_set(backup, '{employees,0,company_id}', to_jsonb(co_b)), 'records that belong to another company');
  PERFORM pg_temp.must_fail(admin_a, co_a, jsonb_set(backup, '{employees,0,id}', to_jsonb(emp_b)), 'records that belong to another company');
  PERFORM pg_temp.must_fail(admin_a, co_a, jsonb_set(backup, '{payslips,0,id}', to_jsonb(slip_b)), 'records that belong to another company');
  PERFORM pg_temp.must_fail(admin_a, co_a, jsonb_set(backup, '{payslips,0,employee_id}', to_jsonb(emp_b)), 'records that belong to another company');
  PERFORM pg_temp.must_fail(admin_a, co_a, jsonb_set(backup, '{payslips,0,payroll_run_id}', to_jsonb(run_b)), 'records that belong to another company');
  PERFORM pg_temp.must_fail(admin_a, co_a, jsonb_set(backup, '{payslips,0,net_pay}', '"broken"'), 'invalid input syntax');

  UPDATE payslips SET employee_id = emp_admin WHERE id = slip_b;
  PERFORM pg_temp.must_fail(admin_a, co_a, backup, 'another company has records linked');
  UPDATE payslips SET employee_id = emp_b WHERE id = slip_b;

  BEGIN
    PERFORM pg_temp.act_as(admin_a);
    PERFORM public.export_company_backup(co_b);
  EXCEPTION WHEN OTHERS THEN message := SQLERRM;
  END;
  RESET ROLE;
  ASSERT message LIKE 'Only company admins%', message;

  INSERT INTO backups(user_id, company_id, file_name, storage_path) VALUES
    (vendor, co_a, 'a', co_a || '/a.json'), (vendor, co_b, 'b', co_b || '/b.json'), (vendor, NULL, 'old', vendor || '/old.json');
  INSERT INTO storage.objects(bucket_id, name) SELECT 'backups', storage_path FROM backups;
  PERFORM pg_temp.act_as(admin_a);
  ASSERT (SELECT array_agg(file_name) FROM backups) = ARRAY['a'], 'admin A must list only company A backups';
  ASSERT (SELECT array_agg(name) FROM storage.objects) = ARRAY[co_a || '/a.json'], 'admin A must read only company A files';
  DELETE FROM backups WHERE file_name <> 'a';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0;
  RESET ROLE;
  PERFORM pg_temp.act_as(staff_a);
  ASSERT (SELECT count(*) FROM backups) = 0 AND (SELECT count(*) FROM storage.objects) = 0, 'staff must see no backups';
  RESET ROLE;
  PERFORM pg_temp.act_as(vendor);
  ASSERT (SELECT count(*) FROM backups) = 3;
  RESET ROLE;
  message := NULL;
  BEGIN
    PERFORM pg_temp.act_as(admin_a);
    INSERT INTO backups(user_id, company_id, file_name, storage_path) VALUES (admin_a, co_b, 'fake', 'x');
  EXCEPTION WHEN insufficient_privilege THEN message := SQLERRM;
  END;
  RESET ROLE;
  ASSERT message IS NOT NULL, 'backup records must not be forged';
  RAISE NOTICE 'ok: backup lists and files are visible only to their company';
  RAISE NOTICE 'ALL COMPANY BACKUP CHECKS PASSED';
END $$;

ROLLBACK;
