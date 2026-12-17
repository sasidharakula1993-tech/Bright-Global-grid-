export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  head_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('employee', 'team_leader', 'hr', 'manager', 'finance', 'pdo', 'ceo')),
  is_active INTEGER NOT NULL DEFAULT 1,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS login_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  email TEXT NOT NULL,
  status TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  dob TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  personal_email TEXT NOT NULL DEFAULT '',
  work_email TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  emergency_contact_name TEXT NOT NULL DEFAULT '',
  emergency_contact_phone TEXT NOT NULL DEFAULT '',
  emergency_contact_relation TEXT NOT NULL DEFAULT '',
  department_id INTEGER NOT NULL,
  designation TEXT NOT NULL,
  employment_type TEXT NOT NULL,
  joining_date TEXT NOT NULL,
  reporting_manager_id INTEGER,
  reporting_manager_name TEXT NOT NULL,
  work_location TEXT NOT NULL,
  grade TEXT NOT NULL,
  employment_status TEXT NOT NULL,
  work_experience_years REAL NOT NULL DEFAULT 0,
  privacy_show_phone INTEGER NOT NULL DEFAULT 0,
  privacy_show_email INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_night_shift INTEGER NOT NULL DEFAULT 0,
  grace_minutes INTEGER NOT NULL DEFAULT 15
);

CREATE TABLE IF NOT EXISTS employee_shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  shift_id INTEGER NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (shift_id) REFERENCES shifts(id)
);

CREATE TABLE IF NOT EXISTS shift_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  current_shift_id INTEGER NOT NULL,
  requested_shift_id INTEGER NOT NULL,
  effective_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  reviewed_by TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (current_shift_id) REFERENCES shifts(id),
  FOREIGN KEY (requested_shift_id) REFERENCES shifts(id)
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  attendance_date TEXT NOT NULL,
  reported_login_time TEXT NOT NULL,
  login_location TEXT NOT NULL,
  login_remarks TEXT NOT NULL DEFAULT '',
  login_server_submitted_at TEXT NOT NULL,
  reported_logout_time TEXT,
  eod_work_summary TEXT DEFAULT '',
  logout_remarks TEXT DEFAULT '',
  logout_server_submitted_at TEXT,
  total_work_minutes INTEGER NOT NULL DEFAULT 0,
  total_break_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Present',
  is_late INTEGER NOT NULL DEFAULT 0,
  is_early_departure INTEGER NOT NULL DEFAULT 0,
  is_half_day INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  is_holiday_work INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(employee_id, attendance_date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance_breaks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attendance_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  break_start TEXT NOT NULL,
  break_end TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  break_type TEXT NOT NULL DEFAULT 'Standard Break',
  notes TEXT NOT NULL DEFAULT '',
  server_created_at TEXT NOT NULL,
  FOREIGN KEY (attendance_id) REFERENCES attendance_records(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance_corrections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attendance_id INTEGER,
  employee_id INTEGER NOT NULL,
  attendance_date TEXT NOT NULL,
  requested_login_time TEXT,
  requested_logout_time TEXT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  approver_name TEXT NOT NULL DEFAULT 'Reporting Manager',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (attendance_id) REFERENCES attendance_records(id) ON DELETE SET NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attendance_id INTEGER,
  employee_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  previous_data_json TEXT NOT NULL,
  new_data_json TEXT NOT NULL,
  actor_user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  manager_name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL,
  progress_percent INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS project_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  role_in_project TEXT NOT NULL,
  responsibilities TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  UNIQUE(project_id, employee_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,
  deliverables TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_discussions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  author_employee_id INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (author_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_code TEXT NOT NULL UNIQUE,
  employee_id INTEGER NOT NULL,
  project_id INTEGER,
  department_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  assigned_by TEXT NOT NULL,
  assigned_date TEXT NOT NULL,
  start_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL CHECK (status IN ('New', 'Accepted', 'In Progress', 'On Hold', 'Submitted', 'Under Review', 'Completed', 'Rework Required', 'Overdue')),
  progress_percent INTEGER NOT NULL DEFAULT 0,
  expected_deliverables TEXT NOT NULL,
  manager_feedback TEXT NOT NULL DEFAULT '',
  extension_requested_date TEXT,
  extension_reason TEXT,
  extension_status TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS task_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  comment_type TEXT NOT NULL DEFAULT 'Note',
  content TEXT NOT NULL,
  attachment_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS work_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  report_type TEXT NOT NULL CHECK (report_type IN ('Daily', 'Weekly', 'Monthly')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  summary TEXT NOT NULL,
  accomplishments TEXT NOT NULL,
  blockers TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leave_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL UNIQUE,
  annual_quota REAL NOT NULL,
  description TEXT NOT NULL,
  carry_forward_limit REAL NOT NULL DEFAULT 0,
  requires_document INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS leave_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  year INTEGER NOT NULL,
  category TEXT NOT NULL,
  allocated_days REAL NOT NULL,
  used_days REAL NOT NULL DEFAULT 0,
  pending_days REAL NOT NULL DEFAULT 0,
  UNIQUE(employee_id, year, category),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leave_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_half_day INTEGER NOT NULL DEFAULT 0,
  total_days REAL NOT NULL,
  reason TEXT NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  attachment_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  approver_name TEXT NOT NULL,
  approver_role TEXT NOT NULL,
  decision_notes TEXT NOT NULL DEFAULT '',
  is_extension INTEGER NOT NULL DEFAULT 0,
  parent_leave_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payroll_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  pay_month INTEGER NOT NULL,
  pay_year INTEGER NOT NULL,
  basic_salary REAL NOT NULL,
  hra REAL NOT NULL,
  other_allowances REAL NOT NULL,
  incentives REAL NOT NULL DEFAULT 0,
  deductions REAL NOT NULL,
  tax_deducted REAL NOT NULL,
  net_salary REAL NOT NULL,
  payment_date TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  payslip_number TEXT NOT NULL UNIQUE,
  revision_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(employee_id, pay_month, pay_year),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tax_declarations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  financial_year TEXT NOT NULL,
  regime TEXT NOT NULL,
  section_80c_amount REAL NOT NULL DEFAULT 0,
  section_80d_amount REAL NOT NULL DEFAULT 0,
  hra_claimed REAL NOT NULL DEFAULT 0,
  other_exemptions REAL NOT NULL DEFAULT 0,
  proof_file_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Submitted',
  submitted_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payroll_queries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  pay_month TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  resolution_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  project_id INTEGER,
  expense_date TEXT NOT NULL,
  category TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  description TEXT NOT NULL,
  receipt_name TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Draft', 'Submitted', 'Under Review', 'Approved', 'Rejected', 'Paid')),
  rejection_reason TEXT NOT NULL DEFAULT '',
  reimbursement_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS travel_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  project_id INTEGER,
  purpose TEXT NOT NULL,
  destination TEXT NOT NULL,
  departure_date TEXT NOT NULL,
  return_date TEXT NOT NULL,
  estimated_budget REAL NOT NULL,
  approved_budget REAL,
  travel_preference TEXT NOT NULL DEFAULT '',
  accommodation_request TEXT NOT NULL DEFAULT '',
  supporting_doc_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Submitted',
  approval_status TEXT NOT NULL DEFAULT 'Pending Manager Approval',
  itinerary_notes TEXT NOT NULL DEFAULT '',
  booking_confirmed INTEGER NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'Not Started',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL,
  start_datetime TEXT NOT NULL,
  end_datetime TEXT NOT NULL,
  location TEXT NOT NULL,
  description TEXT NOT NULL,
  is_all_day INTEGER NOT NULL DEFAULT 0,
  is_company_wide INTEGER NOT NULL DEFAULT 0,
  rsvp_status TEXT NOT NULL DEFAULT 'Confirmed',
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS meetings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  agenda TEXT NOT NULL,
  organizer_name TEXT NOT NULL,
  organizer_email TEXT NOT NULL,
  start_datetime TEXT NOT NULL,
  end_datetime TEXT NOT NULL,
  location TEXT NOT NULL,
  meeting_link TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  attachments_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Scheduled'
);

CREATE TABLE IF NOT EXISTS meeting_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  participant_name TEXT NOT NULL,
  rsvp_status TEXT NOT NULL DEFAULT 'Invited' CHECK (rsvp_status IN ('Invited', 'Accepted', 'Declined', 'Reschedule Requested')),
  reschedule_reason TEXT NOT NULL DEFAULT '',
  UNIQUE(meeting_id, employee_id),
  FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('Company', 'Department', 'Team', 'News', 'Notice')),
  department_id INTEGER,
  author_name TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_name TEXT NOT NULL DEFAULT 'Direct',
  sender_employee_id INTEGER NOT NULL,
  recipient_employee_id INTEGER,
  department_id INTEGER,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (sender_employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (recipient_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('Personal', 'Company')),
  file_name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  expiry_date TEXT,
  requires_ack INTEGER NOT NULL DEFAULT 0,
  acknowledged_at TEXT,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS goals_okrs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  cycle TEXT NOT NULL,
  objective_title TEXT NOT NULL,
  key_results_json TEXT NOT NULL DEFAULT '[]',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  deadline TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'On Track',
  is_draft INTEGER NOT NULL DEFAULT 0,
  manager_feedback TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS performance_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  review_period TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  self_assessment TEXT NOT NULL DEFAULT '',
  manager_feedback TEXT NOT NULL DEFAULT '',
  development_recommendations TEXT NOT NULL DEFAULT '',
  discussion_requested INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  training_type TEXT NOT NULL,
  duration_hours REAL NOT NULL,
  provider TEXT NOT NULL,
  is_assigned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employee_learning (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  course_id INTEGER NOT NULL,
  progress_percent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Enrolled',
  certificate_code TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  UNIQUE(employee_id, course_id),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  skill_name TEXT NOT NULL,
  skill_type TEXT NOT NULL CHECK (skill_type IN ('Technical', 'Professional', 'Certification')),
  proficiency TEXT NOT NULL,
  certification_name TEXT NOT NULL DEFAULT '',
  issued_by TEXT NOT NULL DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mentorship_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  focus_area TEXT NOT NULL,
  preferred_mentor TEXT NOT NULL DEFAULT '',
  goals TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recognitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  award_title TEXT NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  awarded_by TEXT NOT NULL,
  awarded_date TEXT NOT NULL,
  milestone_label TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS company_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  asset_code TEXT NOT NULL UNIQUE,
  asset_type TEXT NOT NULL,
  model_name TEXT NOT NULL,
  serial_number TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  return_date TEXT,
  condition_status TEXT NOT NULL,
  license_key TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS asset_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  asset_id INTEGER,
  request_type TEXT NOT NULL CHECK (request_type IN ('New Asset', 'Replacement', 'Damaged Report', 'Return Request')),
  item_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Approval',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (asset_id) REFERENCES company_assets(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS it_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  ticket_number TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  priority TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  assigned_team TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Approval',
  resolution_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS onboarding_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS offboarding_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  resignation_date TEXT NOT NULL,
  last_working_day TEXT NOT NULL,
  reason TEXT NOT NULL,
  handover_notes TEXT NOT NULL DEFAULT '',
  asset_return_status TEXT NOT NULL DEFAULT 'Pending Asset Audit',
  exit_interview_date TEXT,
  settlement_status TEXT NOT NULL DEFAULT 'Pending HR & Finance Review',
  status TEXT NOT NULL DEFAULT 'Submitted',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS surveys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  is_anonymous INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS survey_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  survey_id INTEGER NOT NULL,
  employee_id INTEGER,
  is_anonymous INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback_text TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS wellbeing_resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  schedule_date TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_module TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  employee_id INTEGER PRIMARY KEY,
  email_enabled INTEGER NOT NULL DEFAULT 1,
  in_app_enabled INTEGER NOT NULL DEFAULT 1,
  attendance_reminders INTEGER NOT NULL DEFAULT 1,
  task_alerts INTEGER NOT NULL DEFAULT 1,
  payroll_alerts INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  ticket_number TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  priority TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  attachment_name TEXT NOT NULL DEFAULT '',
  resolution_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS personal_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  note_type TEXT NOT NULL CHECK (note_type IN ('Note', 'Planner', 'Reminder', 'Todo', 'Link')),
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium',
  is_completed INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dashboard_preferences (
  employee_id INTEGER PRIMARY KEY,
  hidden_widgets_json TEXT NOT NULL DEFAULT '[]',
  pinned_shortcuts_json TEXT NOT NULL DEFAULT '["attendance","tasks","leave","payroll"]',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  employee_id INTEGER,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance_records(employee_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_tasks_emp_status ON tasks(employee_id, status);
CREATE INDEX IF NOT EXISTS idx_leaves_emp_status ON leave_applications(employee_id, status);
CREATE INDEX IF NOT EXISTS idx_payroll_emp_period ON payroll_records(employee_id, pay_year, pay_month);
CREATE INDEX IF NOT EXISTS idx_notifications_emp_read ON notifications(employee_id, is_read);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_employee_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_emp_created ON audit_logs(employee_id, created_at);

-- =========================================================
-- TEAM LEADER MODULE TABLES (NON-DESTRUCTIVE ADDITIONS)
-- =========================================================

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  leader_employee_id INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  can_approve_attendance_corrections INTEGER NOT NULL DEFAULT 0,
  can_approve_leaves INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id),
  FOREIGN KEY (leader_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  role_in_team TEXT NOT NULL,
  weekly_capacity_hours REAL NOT NULL DEFAULT 40,
  responsibilities TEXT NOT NULL DEFAULT '',
  joined_at TEXT NOT NULL,
  UNIQUE(team_id, employee_id),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_tl_details (
  task_id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL,
  expected_duration_hours REAL NOT NULL DEFAULT 8,
  time_spent_hours REAL NOT NULL DEFAULT 0,
  instructions TEXT NOT NULL DEFAULT '',
  attachment_name TEXT NOT NULL DEFAULT '',
  tl_status TEXT NOT NULL DEFAULT 'Assigned',
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  review_decision TEXT NOT NULL DEFAULT '',
  review_comments TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_review_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  reviewer_employee_id INTEGER NOT NULL,
  reviewer_name TEXT NOT NULL,
  decision TEXT NOT NULL,
  comments TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_projects (
  project_id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL,
  objectives TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'High',
  created_by_employee_id INTEGER NOT NULL,
  is_delayed INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by_employee_id) REFERENCES employees(id)
);

CREATE TABLE IF NOT EXISTS team_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  owner_employee_id INTEGER,
  cycle TEXT NOT NULL CHECK (cycle IN ('Quarterly', 'Annual')),
  objective TEXT NOT NULL,
  key_results_json TEXT NOT NULL DEFAULT '[]',
  target_value TEXT NOT NULL DEFAULT '',
  current_progress INTEGER NOT NULL DEFAULT 0,
  deadline TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'On Track',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (owner_employee_id) REFERENCES employees(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS team_issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  project_id INTEGER,
  issue_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  owner_employee_id INTEGER,
  priority TEXT NOT NULL DEFAULT 'High',
  target_resolution_date TEXT NOT NULL,
  evidence_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Investigating', 'In Progress', 'Blocked', 'Resolved', 'Closed')),
  escalated_to_manager INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (owner_employee_id) REFERENCES employees(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS team_issue_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  issue_id INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES team_issues(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_escalations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  submitted_by_employee_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'High',
  manager_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Submitted',
  manager_response TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (submitted_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  submitted_by_employee_id INTEGER NOT NULL,
  report_type TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  summary TEXT NOT NULL,
  achievements TEXT NOT NULL DEFAULT '',
  challenges TEXT NOT NULL DEFAULT '',
  risks TEXT NOT NULL DEFAULT '',
  resource_requirements TEXT NOT NULL DEFAULT '',
  manager_feedback TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (submitted_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_resource_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  requested_by_employee_id INTEGER NOT NULL,
  resource_type TEXT NOT NULL,
  item_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  justification TEXT NOT NULL,
  target_department TEXT NOT NULL DEFAULT 'IT & Operations',
  status TEXT NOT NULL DEFAULT 'Pending Department Approval',
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS training_recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  recommended_by_employee_id INTEGER NOT NULL,
  skill_gap TEXT NOT NULL,
  course_title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Recommended',
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (recommended_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recognition_recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  recommended_by_employee_id INTEGER NOT NULL,
  award_type TEXT NOT NULL,
  project_contribution TEXT NOT NULL,
  appreciation_message TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Pending Manager/HR Approval',
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (recommended_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL,
  project_id INTEGER,
  title TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'Shared Resources',
  doc_type TEXT NOT NULL DEFAULT 'Team Guidelines',
  file_name TEXT NOT NULL,
  uploaded_by_name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  shared_with_team INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS meeting_action_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  decisions_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_team_goals_team ON team_goals(team_id);
CREATE INDEX IF NOT EXISTS idx_team_issues_team ON team_issues(team_id, status);
CREATE INDEX IF NOT EXISTS idx_team_docs_team ON team_documents(team_id, folder);

-- =========================================================
-- MANAGER MODULE TABLES (NON-DESTRUCTIVE ADDITIONS)
-- =========================================================

CREATE TABLE IF NOT EXISTS manager_departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manager_employee_id INTEGER NOT NULL,
  department_id INTEGER NOT NULL,
  can_create_projects INTEGER NOT NULL DEFAULT 1,
  can_approve_leaves INTEGER NOT NULL DEFAULT 1,
  can_approve_attendance_corrections INTEGER NOT NULL DEFAULT 1,
  can_view_project_budgets INTEGER NOT NULL DEFAULT 1,
  assigned_at TEXT NOT NULL,
  UNIQUE(manager_employee_id, department_id),
  FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS department_details (
  department_id INTEGER PRIMARY KEY,
  mission TEXT NOT NULL DEFAULT '',
  targets_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Active',
  annual_budget_usd REAL NOT NULL DEFAULT 0,
  utilized_budget_usd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS department_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL,
  manager_employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  metric_label TEXT NOT NULL,
  target_value REAL NOT NULL DEFAULT 100,
  current_value REAL NOT NULL DEFAULT 0,
  deadline TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'On Track',
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_leader_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL,
  team_leader_employee_id INTEGER NOT NULL,
  manager_employee_id INTEGER NOT NULL,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('Feedback', 'Responsibility', 'Target', 'Escalation')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  FOREIGN KEY (team_leader_employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS department_budget_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL,
  manager_employee_id INTEGER NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('Budget Allocation', 'Resource Purchase')),
  title TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  justification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Finance Approval',
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS manager_escalations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL,
  manager_employee_id INTEGER NOT NULL,
  issue_id INTEGER,
  target_authority TEXT NOT NULL DEFAULT 'CEO',
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Critical',
  status TEXT NOT NULL DEFAULT 'Escalated to CEO',
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  FOREIGN KEY (manager_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  actor_employee_id INTEGER,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS manager_preferences (
  employee_id INTEGER PRIMARY KEY,
  theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark')),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mgr_depts_mgr ON manager_departments(manager_employee_id, department_id);
CREATE INDEX IF NOT EXISTS idx_dept_goals_dept ON department_goals(department_id);
CREATE INDEX IF NOT EXISTS idx_task_activity_task ON task_activity_logs(task_id, created_at);

-- =========================================================
-- HR MODULE TABLES (NON-DESTRUCTIVE ADDITIONS)
-- =========================================================

CREATE TABLE IF NOT EXISTS job_openings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  description TEXT NOT NULL,
  requirements TEXT NOT NULL,
  employment_type TEXT NOT NULL DEFAULT 'Full-Time Permanent',
  location TEXT NOT NULL DEFAULT 'San Francisco HQ / Hybrid',
  openings_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'On Hold', 'Closed')),
  created_by_employee_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  resume_ref TEXT NOT NULL DEFAULT '',
  experience_years REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Applied' CHECK (status IN ('Applied', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'Offer Sent', 'Offer Accepted')),
  interview_date TEXT,
  interview_feedback TEXT NOT NULL DEFAULT '',
  offer_letter_ref TEXT NOT NULL DEFAULT '',
  offer_salary_proposed REAL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES job_openings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appraisal_cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  cycle_period TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS designation_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  previous_designation TEXT NOT NULL,
  new_designation TEXT NOT NULL,
  previous_grade TEXT NOT NULL DEFAULT '',
  new_grade TEXT NOT NULL DEFAULT '',
  effective_date TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS salary_coordination_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  requested_by_employee_id INTEGER NOT NULL,
  change_type TEXT NOT NULL,
  proposed_amount REAL NOT NULL,
  effective_date TEXT NOT NULL,
  justification TEXT NOT NULL,
  finance_status TEXT NOT NULL DEFAULT 'Pending Finance Processing',
  created_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_probation_records (
  employee_id INTEGER PRIMARY KEY,
  is_under_probation INTEGER NOT NULL DEFAULT 0,
  probation_end_date TEXT,
  review_status TEXT NOT NULL DEFAULT 'In Review',
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_candidates_job_status ON candidates(job_id, status);
CREATE INDEX IF NOT EXISTS idx_designation_hist_emp ON designation_history(employee_id);

-- =========================================================
-- FINANCE MODULE TABLES (NON-DESTRUCTIVE ADDITIONS)
-- =========================================================

CREATE TABLE IF NOT EXISTS finance_payroll_cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cycle_code TEXT NOT NULL UNIQUE,
  pay_month INTEGER NOT NULL,
  pay_year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Calculated', 'Under Review', 'Approved', 'Payment Processing', 'Paid')),
  total_gross_usd REAL NOT NULL DEFAULT 0,
  total_net_usd REAL NOT NULL DEFAULT 0,
  approved_by TEXT NOT NULL DEFAULT '',
  payment_reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(pay_month, pay_year)
);

CREATE TABLE IF NOT EXISTS finance_salary_structures (
  employee_id INTEGER PRIMARY KEY,
  basic_salary REAL NOT NULL,
  hra REAL NOT NULL,
  other_allowances REAL NOT NULL,
  standard_deductions REAL NOT NULL,
  tax_rate_percent REAL NOT NULL DEFAULT 18,
  bonus_annual REAL NOT NULL DEFAULT 0,
  effective_date TEXT NOT NULL,
  revision_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS finance_vendors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  tax_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS finance_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_type TEXT NOT NULL CHECK (invoice_type IN ('Customer', 'Vendor')),
  party_name TEXT NOT NULL,
  vendor_id INTEGER,
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  subtotal_usd REAL NOT NULL,
  tax_usd REAL NOT NULL DEFAULT 0,
  total_usd REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Unpaid', 'Paid', 'Overdue')),
  attachment_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (vendor_id) REFERENCES finance_vendors(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS finance_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_ref TEXT NOT NULL UNIQUE,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('Vendor Payment', 'Employee Reimbursement', 'Payroll Batch', 'Tax Remittance')),
  payee_name TEXT NOT NULL,
  related_entity_id INTEGER,
  amount_usd REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Confirmation' CHECK (status IN ('Pending Confirmation', 'Completed', 'Failed')),
  confirmed_by TEXT NOT NULL DEFAULT '',
  payment_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS finance_revenue_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  recorded_date TEXT NOT NULL,
  reference_code TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS finance_tax_compliance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filing_name TEXT NOT NULL,
  tax_period TEXT NOT NULL,
  due_date TEXT NOT NULL,
  estimated_amount_usd REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  document_ref TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fin_invoices_status ON finance_invoices(status, due_date);
CREATE INDEX IF NOT EXISTS idx_fin_payments_type ON finance_payments(payment_type, status);

-- =========================================================
-- PDO & CEO PORTAL TABLES (NON-DESTRUCTIVE ADDITIONS)
-- =========================================================

CREATE TABLE IF NOT EXISTS pdo_project_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  pdo_employee_id INTEGER NOT NULL,
  assigned_by TEXT NOT NULL DEFAULT 'Executive / Operations',
  assigned_at TEXT NOT NULL,
  UNIQUE(project_id, pdo_employee_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (pdo_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  submitted_by_employee_id INTEGER NOT NULL,
  objectives TEXT NOT NULL,
  scope TEXT NOT NULL,
  deliverables_summary TEXT NOT NULL DEFAULT '',
  dependencies_note TEXT NOT NULL DEFAULT '',
  estimated_budget_usd REAL NOT NULL DEFAULT 0,
  start_date TEXT NOT NULL,
  target_end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted for Approval', 'Approved', 'Rejected')),
  approved_by TEXT NOT NULL DEFAULT '',
  decision_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id),
  FOREIGN KEY (submitted_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdo_qa_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  milestone_id INTEGER,
  deliverable_title TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'Release Candidate',
  qa_status TEXT NOT NULL DEFAULT 'Pending QA' CHECK (qa_status IN ('Pending QA', 'QA Approved', 'Changes Required')),
  checklist_summary TEXT NOT NULL DEFAULT '',
  reviewer_name TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (milestone_id) REFERENCES project_milestones(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS pdo_tech_docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('Architecture', 'SRS', 'API Spec', 'Design Doc', 'Release Notes')),
  title TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT 'v1.0',
  summary TEXT NOT NULL,
  author_name TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdo_defects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  defect_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Fixed', 'Verified', 'Closed')),
  assigned_to_name TEXT NOT NULL DEFAULT '',
  reported_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdo_budget_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  pdo_employee_id INTEGER NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('Resource Request', 'Budget Adjustment')),
  title TEXT NOT NULL,
  amount_usd REAL NOT NULL DEFAULT 0,
  justification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Approval' CHECK (status IN ('Pending Approval', 'Approved', 'Rejected')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (pdo_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ceo_strategic_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  pillar TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  target_value REAL NOT NULL DEFAULT 100,
  current_value REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '%',
  target_quarter TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'On Track',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ceo_executive_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  decision TEXT NOT NULL,
  rationale TEXT NOT NULL DEFAULT '',
  decided_by_employee_id INTEGER NOT NULL,
  decided_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (decided_by_employee_id) REFERENCES employees(id) ON DELETE CASCADE
);
`;
