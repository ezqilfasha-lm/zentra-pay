BEGIN;

DO $$
DECLARE
  admin_a uuid := '00000000-0000-4000-8000-0000000000a1';
  co_a uuid := '00000000-0000-4000-9000-00000000000a';
  emp uuid := '00000000-0000-4000-a000-0000000000a1';
  run_a uuid := '00000000-0000-4000-b000-0000000000a1';
  run_other uuid := '00000000-0000-4000-b000-0000000000a2';
  slip uuid := '00000000-0000-4000-c000-0000000000a1';
  slip_other uuid := '00000000-0000-4000-c000-0000000000a2';
  slip_late uuid := '00000000-0000-4000-c000-0000000000a3';
  backup jsonb;
  old_backup jsonb;
BEGIN
  INSERT INTO auth.users(id, email) VALUES (admin_a, 'a@t.test');
  INSERT INTO companies(id, name) VALUES (co_a, 'Clinic A');
  ALTER TABLE profiles DISABLE TRIGGER trg_prevent_profile_company_change;
  UPDATE profiles SET company_id = co_a WHERE id = admin_a;
  ALTER TABLE profiles ENABLE TRIGGER trg_prevent_profile_company_change;
  DELETE FROM user_roles WHERE user_id = admin_a;
  INSERT INTO user_roles(user_id, role) VALUES (admin_a, 'admin');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_a)::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO employees(id, user_id, company_id, name, ic_number, position, employee_no, department, bank_name, bank_account)
  VALUES (emp, admin_a, co_a, 'Aminah', '1', 'Nurse', 'E1', 'Ward', 'Old Bank', '1111');
  INSERT INTO payroll_runs(id, user_id, company_id, month, year) VALUES (run_a, admin_a, co_a, 1, 2026), (run_other, admin_a, co_a, 2, 2026);
  INSERT INTO payslips(id, user_id, company_id, payroll_run_id, employee_id, net_pay)
  VALUES (slip, admin_a, co_a, run_a, emp, 100), (slip_other, admin_a, co_a, run_other, emp, 200);
  ASSERT (SELECT bool_and(employee_details IS NULL) FROM payslips), 'draft payslips must follow the employee record';

  UPDATE payroll_runs SET status = 'FINALIZED' WHERE id = run_a;
  ASSERT (SELECT employee_details FROM payslips WHERE id = slip) @>
    '{"name": "Aminah", "position": "Nurse", "employee_no": "E1", "department": "Ward", "bank_name": "Old Bank", "bank_account": "1111"}',
    'finalizing must save the details';
  ASSERT (SELECT employee_details IS NULL FROM payslips WHERE id = slip_other), 'other runs must not be touched';
  RAISE NOTICE 'ok: finalizing saves the employee details of that run only';

  UPDATE employees SET name = 'Aminah Ali', position = 'Matron', bank_name = 'New Bank', bank_account = '2222' WHERE id = emp;
  UPDATE payroll_runs SET status = 'FINALIZED' WHERE id = run_a;
  UPDATE payslips SET net_pay = 101 WHERE id = slip;
  ASSERT (SELECT employee_details ->> 'bank_account' FROM payslips WHERE id = slip) = '1111', 'old payslip changed';
  RAISE NOTICE 'ok: later employee changes leave the finalized payslip alone';

  INSERT INTO payslips(id, user_id, company_id, payroll_run_id, employee_id) VALUES (slip_late, admin_a, co_a, run_a, emp);
  ASSERT (SELECT employee_details ->> 'bank_account' FROM payslips WHERE id = slip_late) = '2222', 'late payslip has no details';
  RAISE NOTICE 'ok: a payslip added to a finalized run saves the details too';

  backup := export_company_backup(co_a);
  UPDATE employees SET bank_account = '3333' WHERE id = emp;
  PERFORM restore_company_backup(co_a, backup);
  ASSERT (SELECT employee_details ->> 'bank_account' FROM payslips WHERE id = slip) = '1111', 'restore lost the saved details';
  ASSERT (SELECT employee_details IS NULL FROM payslips WHERE id = slip_other), 'restore must keep draft payslips open';
  RAISE NOTICE 'ok: a backup keeps the saved details';

  old_backup := jsonb_set(backup, '{payslips}',
    (SELECT jsonb_agg(p - 'employee_details') FROM jsonb_array_elements(backup -> 'payslips') p));
  UPDATE employees SET bank_account = '4444' WHERE id = emp;
  PERFORM restore_company_backup(co_a, old_backup);
  ASSERT (SELECT employee_details ->> 'bank_account' FROM payslips WHERE id = slip) = '2222', 'older backup must use its own employee details';
  RAISE NOTICE 'ok: a backup made before this change can still be restored';

  UPDATE payroll_runs SET status = 'DRAFT' WHERE id = run_a;
  ASSERT (SELECT employee_details IS NULL FROM payslips WHERE id = slip), 'a reopened run must follow the employee record';
  RESET ROLE;
  RAISE NOTICE 'ALL PAYSLIP EMPLOYEE DETAILS CHECKS PASSED';
END $$;

ROLLBACK;
