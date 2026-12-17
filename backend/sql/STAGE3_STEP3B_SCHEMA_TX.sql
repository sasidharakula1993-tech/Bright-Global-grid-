-- Bright Grid Global — Stage 3, Step 3B Transactional Schema Execution Copy
-- Source migration.sql SHA-256: 850890b8704b6cc8e71eee334c170fb719c58022d692b6a3e4e1b173ee0b162b
BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING_INVITATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'PROBATION', 'ON_LEAVE', 'RESIGNED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'WORK_FROM_HOME');

-- CreateEnum
CREATE TYPE "AdjustmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('NEW', 'ACCEPTED', 'TODO', 'IN_PROGRESS', 'ON_HOLD', 'SUBMITTED', 'UNDER_REVIEW', 'REWORK_REQUIRED', 'COMPLETED', 'BLOCKED', 'OVERDUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'CHANGES_REQUESTED');

-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'CALCULATED', 'APPROVED', 'PAID');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PAID');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" TEXT,
    "role" VARCHAR(32) NOT NULL DEFAULT 'employee',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING_INVITATION',
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "is_privileged" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "permission_key" VARCHAR(128) NOT NULL,
    "module" VARCHAR(64) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_by" UUID,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "ip_address" VARCHAR(64) NOT NULL DEFAULT '',
    "user_agent" TEXT NOT NULL DEFAULT '',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_invitations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "head_name" VARCHAR(160) NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "head_employee_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designations" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "level_code" VARCHAR(24) NOT NULL DEFAULT 'L1',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "designations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "team_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "department_id" UUID NOT NULL,
    "leader_id" UUID,
    "leader_employee_id" UUID NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "can_approve_attendance_corrections" BOOLEAN NOT NULL DEFAULT false,
    "can_approve_leaves" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "role_in_team" VARCHAR(80) NOT NULL DEFAULT 'Member',
    "weekly_capacity_hours" DECIMAL(5,2) NOT NULL DEFAULT 40,
    "responsibilities" TEXT NOT NULL DEFAULT '',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "employee_code" VARCHAR(32) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "avatar_url" TEXT NOT NULL DEFAULT '',
    "dob" VARCHAR(32) NOT NULL DEFAULT '',
    "work_email" VARCHAR(255) NOT NULL,
    "personal_email" VARCHAR(255) NOT NULL DEFAULT '',
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "emergency_contact_name" VARCHAR(160) NOT NULL DEFAULT '',
    "emergency_contact_phone" VARCHAR(40) NOT NULL DEFAULT '',
    "emergency_contact_relation" VARCHAR(80) NOT NULL DEFAULT '',
    "department_id" UUID NOT NULL,
    "designation_id" UUID,
    "designation" VARCHAR(120) NOT NULL DEFAULT '',
    "employment_type" VARCHAR(80) NOT NULL DEFAULT 'Full-Time Permanent',
    "manager_id" UUID,
    "reporting_manager_id" UUID,
    "reporting_manager_name" VARCHAR(160) NOT NULL DEFAULT '',
    "joining_date" TIMESTAMP(3) NOT NULL,
    "work_location" VARCHAR(120) NOT NULL DEFAULT 'Headquarters',
    "grade" VARCHAR(32) NOT NULL DEFAULT 'L1',
    "employment_status" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "work_experience_years" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "privacy_show_phone" BOOLEAN NOT NULL DEFAULT false,
    "privacy_show_email" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_documents" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "document_type" VARCHAR(80) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "storage_key" TEXT NOT NULL,
    "uploaded_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "employee_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "scope" VARCHAR(32) NOT NULL,
    "file_name" TEXT NOT NULL,
    "version" VARCHAR(32) NOT NULL DEFAULT '1.0',
    "expiry_date" VARCHAR(32),
    "requires_ack" BOOLEAN NOT NULL DEFAULT false,
    "acknowledged_at" TIMESTAMP(3),
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "attendance_date" DATE NOT NULL,
    "clock_in" TIMESTAMP(3),
    "clock_out" TIMESTAMP(3),
    "is_manual_entry" BOOLEAN NOT NULL DEFAULT true,
    "entered_by_user_id" UUID,
    "server_submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "work_location" VARCHAR(64) NOT NULL DEFAULT 'Office',
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "remarks" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_adjustments" (
    "id" UUID NOT NULL,
    "attendance_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "requested_clock_in" TIMESTAMP(3),
    "requested_clock_out" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "status" "AdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "attendance_date" VARCHAR(32) NOT NULL,
    "reported_login_time" VARCHAR(20) NOT NULL,
    "login_location" VARCHAR(80) NOT NULL,
    "login_remarks" TEXT NOT NULL DEFAULT '',
    "login_server_submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reported_logout_time" VARCHAR(20),
    "eod_work_summary" TEXT DEFAULT '',
    "logout_remarks" TEXT DEFAULT '',
    "logout_server_submitted_at" TIMESTAMP(3),
    "total_work_minutes" INTEGER NOT NULL DEFAULT 0,
    "total_break_minutes" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Present',
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "is_early_departure" BOOLEAN NOT NULL DEFAULT false,
    "is_half_day" BOOLEAN NOT NULL DEFAULT false,
    "overtime_minutes" INTEGER NOT NULL DEFAULT 0,
    "is_holiday_work" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_corrections" (
    "id" UUID NOT NULL,
    "attendance_id" UUID,
    "employee_id" UUID NOT NULL,
    "attendance_date" VARCHAR(32) NOT NULL,
    "requested_login_time" VARCHAR(20),
    "requested_logout_time" VARCHAR(20),
    "reason" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Pending',
    "approver_name" VARCHAR(160) NOT NULL DEFAULT 'Reporting Manager',
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_policies" (
    "id" UUID NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "annual_quota" DECIMAL(5,2) NOT NULL,
    "description" TEXT NOT NULL,
    "carry_forward_limit" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "requires_document" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "leave_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_types" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "annual_quota" INTEGER NOT NULL DEFAULT 12,
    "requires_doc" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_balances" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "leave_type_id" UUID,
    "year" INTEGER NOT NULL,
    "category" VARCHAR(80) NOT NULL DEFAULT '',
    "allocated_days" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "used_days" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "pending_days" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "allocated" DECIMAL(4,1),
    "used" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "remaining" DECIMAL(4,1),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_applications" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "leave_type_id" UUID,
    "category" VARCHAR(80) NOT NULL DEFAULT '',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_half_day" BOOLEAN NOT NULL DEFAULT false,
    "total_days" DECIMAL(4,1) NOT NULL DEFAULT 1,
    "from_date" DATE,
    "to_date" DATE,
    "days_count" DECIMAL(4,1),
    "reason" TEXT NOT NULL,
    "remarks" TEXT NOT NULL DEFAULT '',
    "attachment_name" TEXT NOT NULL DEFAULT '',
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "approver_name" VARCHAR(160) NOT NULL DEFAULT '',
    "approver_role" VARCHAR(64) NOT NULL DEFAULT '',
    "decision_notes" TEXT NOT NULL DEFAULT '',
    "is_extension" BOOLEAN NOT NULL DEFAULT false,
    "parent_leave_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_approvals" (
    "id" UUID NOT NULL,
    "leave_request_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "decision" "LeaveStatus" NOT NULL,
    "comments" TEXT NOT NULL DEFAULT '',
    "decided_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "department_id" UUID NOT NULL,
    "manager_name" VARCHAR(160) NOT NULL DEFAULT '',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'PLANNING',
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_members" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "role_in_project" VARCHAR(80) NOT NULL DEFAULT 'Contributor',
    "responsibilities" TEXT NOT NULL DEFAULT '',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "task_code" VARCHAR(40) NOT NULL,
    "employee_id" UUID NOT NULL,
    "project_id" UUID,
    "department_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "assigned_by" VARCHAR(160) NOT NULL DEFAULT '',
    "assigned_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "expected_deliverables" TEXT NOT NULL DEFAULT '',
    "manager_feedback" TEXT NOT NULL DEFAULT '',
    "extension_requested_date" TIMESTAMP(3),
    "extension_reason" TEXT,
    "extension_status" VARCHAR(40),
    "due_date" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_assignments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_reports" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "report_type" VARCHAR(32) NOT NULL DEFAULT 'Daily',
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "report_date" DATE,
    "summary" TEXT NOT NULL,
    "accomplishments" TEXT NOT NULL DEFAULT '',
    "blockers" TEXT NOT NULL DEFAULT '',
    "hours_logged" DECIMAL(4,1) NOT NULL DEFAULT 8.0,
    "status" "ReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewed_by" UUID,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "pay_period" VARCHAR(20) NOT NULL,
    "gross_salary" DECIMAL(12,2) NOT NULL,
    "deductions" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "net_salary" DECIMAL(12,2) NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_records" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "pay_month" INTEGER NOT NULL,
    "pay_year" INTEGER NOT NULL,
    "basic_salary" DECIMAL(12,2) NOT NULL,
    "hra" DECIMAL(12,2) NOT NULL,
    "other_allowances" DECIMAL(12,2) NOT NULL,
    "incentives" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deductions" DECIMAL(12,2) NOT NULL,
    "tax_deducted" DECIMAL(12,2) NOT NULL,
    "net_salary" DECIMAL(12,2) NOT NULL,
    "payment_date" VARCHAR(32) NOT NULL,
    "payment_status" VARCHAR(40) NOT NULL,
    "payslip_number" VARCHAR(64) NOT NULL,
    "revision_note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "project_id" UUID,
    "category" VARCHAR(80) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(12) NOT NULL DEFAULT 'USD',
    "description" TEXT NOT NULL,
    "receipt_name" TEXT NOT NULL DEFAULT '',
    "payment_method" VARCHAR(80) NOT NULL DEFAULT 'Corporate Card',
    "expense_date" DATE NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "rejection_reason" TEXT NOT NULL DEFAULT '',
    "reimbursement_date" TIMESTAMP(3),
    "approved_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "type" VARCHAR(64) NOT NULL DEFAULT 'General',
    "title" VARCHAR(180) NOT NULL,
    "message" TEXT NOT NULL,
    "link_module" VARCHAR(80) NOT NULL DEFAULT '',
    "category" VARCHAR(64) NOT NULL DEFAULT 'General',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "fiscal_year" INTEGER NOT NULL,
    "allocated_usd" DECIMAL(14,2) NOT NULL,
    "utilized_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "scope" VARCHAR(40) NOT NULL DEFAULT 'Company',
    "department_id" UUID,
    "author_name" VARCHAR(160) NOT NULL,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "channel_name" VARCHAR(80) NOT NULL DEFAULT 'Direct',
    "sender_employee_id" UUID NOT NULL,
    "recipient_employee_id" UUID,
    "department_id" UUID,
    "subject" VARCHAR(200) NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "actor_user_id" UUID,
    "employee_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(120) NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "details_json" JSONB NOT NULL DEFAULT '{}',
    "ip_address" VARCHAR(64) NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_history" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "status" VARCHAR(64) NOT NULL,
    "ip_address" VARCHAR(64) NOT NULL DEFAULT '',
    "user_agent" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shifts" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "start_time" VARCHAR(20) NOT NULL,
    "end_time" VARCHAR(20) NOT NULL,
    "is_night_shift" BOOLEAN NOT NULL DEFAULT false,
    "grace_minutes" INTEGER NOT NULL DEFAULT 15,

    CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_shifts" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "effective_from" VARCHAR(32) NOT NULL,
    "effective_to" VARCHAR(32),
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "employee_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_breaks" (
    "id" UUID NOT NULL,
    "attendance_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "break_start" TIMESTAMP(3) NOT NULL,
    "break_end" TIMESTAMP(3),
    "duration_minutes" INTEGER NOT NULL DEFAULT 0,
    "break_type" VARCHAR(40) NOT NULL DEFAULT 'Standard',
    "notes" TEXT NOT NULL DEFAULT '',
    "server_created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_audit_logs" (
    "id" UUID NOT NULL,
    "attendance_id" UUID,
    "employee_id" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "previous_data_json" JSONB NOT NULL DEFAULT '{}',
    "new_data_json" JSONB NOT NULL DEFAULT '{}',
    "actor_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_change_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "current_shift_id" UUID NOT NULL,
    "requested_shift_id" UUID NOT NULL,
    "effective_date" VARCHAR(32) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Pending',
    "reviewed_by" VARCHAR(160),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shift_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_milestones" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "due_date" VARCHAR(32) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Pending',
    "deliverables" TEXT NOT NULL,

    CONSTRAINT "project_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_discussions" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "author_employee_id" UUID NOT NULL,
    "author_name" VARCHAR(160) NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_discussions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "author_name" VARCHAR(160) NOT NULL,
    "comment_type" VARCHAR(40) NOT NULL DEFAULT 'Note',
    "content" TEXT NOT NULL,
    "attachment_name" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_review_history" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "reviewer_employee_id" UUID NOT NULL,
    "reviewer_name" VARCHAR(160) NOT NULL,
    "decision" VARCHAR(60) NOT NULL,
    "comments" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_review_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_tl_details" (
    "task_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "expected_duration_hours" DECIMAL(6,2) NOT NULL DEFAULT 8,
    "time_spent_hours" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "instructions" TEXT NOT NULL DEFAULT '',
    "attachment_name" TEXT NOT NULL DEFAULT '',
    "tl_status" VARCHAR(60) NOT NULL DEFAULT 'Assigned',
    "reviewed_by" VARCHAR(160) NOT NULL DEFAULT '',
    "reviewed_at" TIMESTAMP(3),
    "review_decision" VARCHAR(60) NOT NULL DEFAULT '',
    "review_comments" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "task_tl_details_pkey" PRIMARY KEY ("task_id")
);

-- CreateTable
CREATE TABLE "task_activity_logs" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "actor_employee_id" UUID,
    "actor_name" VARCHAR(160) NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "project_id" UUID,
    "purpose" TEXT NOT NULL,
    "destination" VARCHAR(180) NOT NULL,
    "departure_date" VARCHAR(32) NOT NULL,
    "return_date" VARCHAR(32) NOT NULL,
    "estimated_budget" DECIMAL(12,2) NOT NULL,
    "approved_budget" DECIMAL(12,2),
    "travel_preference" TEXT NOT NULL DEFAULT '',
    "accommodation_request" TEXT NOT NULL DEFAULT '',
    "supporting_doc_name" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "approval_status" VARCHAR(80) NOT NULL DEFAULT 'Pending Manager Approval',
    "itinerary_notes" TEXT NOT NULL DEFAULT '',
    "booking_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "settlement_status" VARCHAR(60) NOT NULL DEFAULT 'Not Started',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "travel_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_events" (
    "id" UUID NOT NULL,
    "employee_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "event_type" VARCHAR(64) NOT NULL,
    "start_datetime" VARCHAR(64) NOT NULL,
    "end_datetime" VARCHAR(64) NOT NULL,
    "location" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL,
    "is_all_day" BOOLEAN NOT NULL DEFAULT false,
    "is_company_wide" BOOLEAN NOT NULL DEFAULT false,
    "rsvp_status" VARCHAR(40) NOT NULL DEFAULT 'Confirmed',

    CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetings" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "agenda" TEXT NOT NULL,
    "organizer_name" VARCHAR(160) NOT NULL,
    "organizer_email" VARCHAR(255) NOT NULL,
    "start_datetime" VARCHAR(64) NOT NULL,
    "end_datetime" VARCHAR(64) NOT NULL,
    "location" VARCHAR(180) NOT NULL,
    "meeting_link" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "attachments_json" JSONB NOT NULL DEFAULT '[]',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Scheduled',

    CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_participants" (
    "id" UUID NOT NULL,
    "meeting_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "participant_name" VARCHAR(160) NOT NULL,
    "rsvp_status" VARCHAR(40) NOT NULL DEFAULT 'Invited',
    "reschedule_reason" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "meeting_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_action_items" (
    "id" UUID NOT NULL,
    "meeting_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "owner_name" VARCHAR(160) NOT NULL,
    "due_date" VARCHAR(32) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Open',
    "decisions_summary" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_action_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "employee_id" UUID NOT NULL,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "attendance_reminders" BOOLEAN NOT NULL DEFAULT true,
    "task_alerts" BOOLEAN NOT NULL DEFAULT true,
    "payroll_alerts" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "tax_declarations" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "financial_year" VARCHAR(24) NOT NULL,
    "regime" VARCHAR(32) NOT NULL,
    "section_80c_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "section_80d_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "hra_claimed" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "other_exemptions" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "proof_file_name" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_declarations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_queries" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "pay_month" VARCHAR(32) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Open',
    "resolution_notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_queries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_reviews" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "review_period" VARCHAR(64) NOT NULL,
    "reviewer_name" VARCHAR(160) NOT NULL,
    "self_assessment" TEXT NOT NULL DEFAULT '',
    "manager_feedback" TEXT NOT NULL DEFAULT '',
    "development_recommendations" TEXT NOT NULL DEFAULT '',
    "discussion_requested" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "performance_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goals_okrs" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "cycle" VARCHAR(64) NOT NULL,
    "objective_title" VARCHAR(200) NOT NULL,
    "key_results_json" JSONB NOT NULL DEFAULT '[]',
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "deadline" VARCHAR(32) NOT NULL,
    "status" VARCHAR(40) NOT NULL,
    "is_draft" BOOLEAN NOT NULL DEFAULT false,
    "manager_feedback" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goals_okrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "training_type" VARCHAR(80) NOT NULL,
    "duration_hours" DECIMAL(5,2) NOT NULL,
    "provider" VARCHAR(120) NOT NULL,
    "is_assigned" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_learning" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(40) NOT NULL,
    "certificate_code" VARCHAR(80) NOT NULL DEFAULT '',
    "completed_at" VARCHAR(64),

    CONSTRAINT "employee_learning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_skills" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "skill_name" VARCHAR(120) NOT NULL,
    "skill_type" VARCHAR(60) NOT NULL,
    "proficiency" VARCHAR(40) NOT NULL,
    "certification_name" TEXT NOT NULL DEFAULT '',
    "issued_by" TEXT NOT NULL DEFAULT '',
    "verified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "employee_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentorship_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "focus_area" VARCHAR(160) NOT NULL,
    "preferred_mentor" VARCHAR(160) NOT NULL DEFAULT '',
    "goals" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mentorship_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recognitions" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "award_title" VARCHAR(180) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "message" TEXT NOT NULL,
    "awarded_by" VARCHAR(160) NOT NULL,
    "awarded_date" VARCHAR(32) NOT NULL,
    "milestone_label" VARCHAR(120) NOT NULL DEFAULT '',

    CONSTRAINT "recognitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_assets" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "asset_code" VARCHAR(64) NOT NULL,
    "asset_type" VARCHAR(80) NOT NULL,
    "model_name" VARCHAR(160) NOT NULL,
    "serial_number" VARCHAR(120) NOT NULL,
    "issue_date" VARCHAR(32) NOT NULL,
    "return_date" VARCHAR(32),
    "condition_status" VARCHAR(40) NOT NULL,
    "license_key" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "company_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "asset_id" UUID,
    "request_type" VARCHAR(60) NOT NULL,
    "item_type" VARCHAR(120) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "it_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "ticket_number" VARCHAR(64) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "priority" VARCHAR(32) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "assigned_team" VARCHAR(120) NOT NULL DEFAULT 'Corporate IT Service Desk',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "resolution_notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "it_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_items" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" VARCHAR(64),

    CONSTRAINT "onboarding_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offboarding_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "resignation_date" VARCHAR(32) NOT NULL,
    "last_working_day" VARCHAR(32) NOT NULL,
    "reason" TEXT NOT NULL,
    "handover_notes" TEXT NOT NULL DEFAULT '',
    "asset_return_status" VARCHAR(80) NOT NULL DEFAULT 'Pending Asset Verification',
    "exit_interview_date" VARCHAR(32),
    "settlement_status" VARCHAR(80) NOT NULL DEFAULT 'Pending HR & Finance Review',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offboarding_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "surveys" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "description" TEXT NOT NULL,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "surveys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "survey_responses" (
    "id" UUID NOT NULL,
    "survey_id" UUID NOT NULL,
    "employee_id" UUID,
    "is_anonymous" BOOLEAN NOT NULL,
    "rating" INTEGER NOT NULL,
    "feedback_text" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "survey_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wellbeing_resources" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "summary" TEXT NOT NULL,
    "contact_info" TEXT NOT NULL,
    "schedule_date" VARCHAR(64),

    CONSTRAINT "wellbeing_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "ticket_number" VARCHAR(64) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "priority" VARCHAR(32) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Open',
    "attachment_name" TEXT NOT NULL DEFAULT '',
    "resolution_notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_replies" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "sender_name" VARCHAR(160) NOT NULL,
    "sender_role" VARCHAR(64) NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personal_notes" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT NOT NULL,
    "note_type" VARCHAR(32) NOT NULL,
    "due_date" VARCHAR(32),
    "priority" VARCHAR(32) NOT NULL DEFAULT 'Medium',
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personal_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_preferences" (
    "employee_id" UUID NOT NULL,
    "hidden_widgets_json" JSONB NOT NULL DEFAULT '[]',
    "pinned_shortcuts_json" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dashboard_preferences_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "team_goals" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "owner_employee_id" UUID,
    "cycle" VARCHAR(64) NOT NULL,
    "objective" TEXT NOT NULL,
    "key_results_json" JSONB NOT NULL DEFAULT '[]',
    "target_value" VARCHAR(120) NOT NULL,
    "current_progress" INTEGER NOT NULL DEFAULT 0,
    "deadline" VARCHAR(32) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'On Track',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_issues" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "project_id" UUID,
    "issue_type" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "owner_employee_id" UUID,
    "priority" VARCHAR(32) NOT NULL DEFAULT 'High',
    "target_resolution_date" VARCHAR(32) NOT NULL,
    "evidence_name" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Open',
    "escalated_to_manager" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_issue_comments" (
    "id" UUID NOT NULL,
    "issue_id" UUID NOT NULL,
    "author_name" VARCHAR(160) NOT NULL,
    "comment" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_issue_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_escalations" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "submitted_by_employee_id" UUID NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "details" TEXT NOT NULL,
    "priority" VARCHAR(32) NOT NULL DEFAULT 'High',
    "manager_name" VARCHAR(160) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    "manager_response" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_reports" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "submitted_by_employee_id" UUID NOT NULL,
    "report_type" VARCHAR(80) NOT NULL,
    "period_start" VARCHAR(32) NOT NULL,
    "period_end" VARCHAR(32) NOT NULL,
    "summary" TEXT NOT NULL,
    "achievements" TEXT NOT NULL DEFAULT '',
    "challenges" TEXT NOT NULL DEFAULT '',
    "risks" TEXT NOT NULL DEFAULT '',
    "resource_requirements" TEXT NOT NULL DEFAULT '',
    "manager_feedback" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_resource_requests" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "requested_by_employee_id" UUID NOT NULL,
    "resource_type" VARCHAR(80) NOT NULL,
    "item_name" VARCHAR(180) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "justification" TEXT NOT NULL,
    "target_department" VARCHAR(120) NOT NULL DEFAULT 'IT & Operations',
    "status" VARCHAR(80) NOT NULL DEFAULT 'Pending Department Approval',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_resource_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_recommendations" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "recommended_by_employee_id" UUID NOT NULL,
    "skill_gap" TEXT NOT NULL,
    "course_title" VARCHAR(200) NOT NULL,
    "priority" VARCHAR(32) NOT NULL DEFAULT 'Medium',
    "notes" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Recommended',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recognition_recommendations" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "recommended_by_employee_id" UUID NOT NULL,
    "award_type" VARCHAR(120) NOT NULL,
    "project_contribution" TEXT NOT NULL,
    "appreciation_message" TEXT NOT NULL,
    "approval_status" VARCHAR(80) NOT NULL DEFAULT 'Pending Manager/HR Approval',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recognition_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_documents" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "project_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "folder" VARCHAR(80) NOT NULL DEFAULT 'Shared Resources',
    "doc_type" VARCHAR(80) NOT NULL DEFAULT 'Team Guidelines',
    "file_name" TEXT NOT NULL,
    "uploaded_by_name" VARCHAR(160) NOT NULL,
    "version" VARCHAR(32) NOT NULL DEFAULT '1.0',
    "shared_with_team" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_projects" (
    "project_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "objectives" TEXT NOT NULL DEFAULT '',
    "priority" VARCHAR(32) NOT NULL DEFAULT 'High',
    "created_by_employee_id" UUID NOT NULL,
    "is_delayed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "team_projects_pkey" PRIMARY KEY ("project_id")
);

-- CreateTable
CREATE TABLE "manager_departments" (
    "id" UUID NOT NULL,
    "manager_employee_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "can_create_projects" BOOLEAN NOT NULL DEFAULT true,
    "can_approve_leaves" BOOLEAN NOT NULL DEFAULT true,
    "can_approve_attendance_corrections" BOOLEAN NOT NULL DEFAULT true,
    "can_view_project_budgets" BOOLEAN NOT NULL DEFAULT true,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manager_departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_details" (
    "department_id" UUID NOT NULL,
    "mission" TEXT NOT NULL DEFAULT '',
    "targets_json" JSONB NOT NULL DEFAULT '[]',
    "status" VARCHAR(40) NOT NULL DEFAULT 'Active',
    "annual_budget_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "utilized_budget_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "department_details_pkey" PRIMARY KEY ("department_id")
);

-- CreateTable
CREATE TABLE "department_goals" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "manager_employee_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "metric_label" VARCHAR(120) NOT NULL,
    "target_value" DECIMAL(10,2) NOT NULL DEFAULT 100,
    "current_value" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "deadline" VARCHAR(32) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'On Track',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_leader_feedback" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "team_leader_employee_id" UUID NOT NULL,
    "manager_employee_id" UUID NOT NULL,
    "feedback_type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_leader_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_budget_requests" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "manager_employee_id" UUID NOT NULL,
    "request_type" VARCHAR(60) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "amount_usd" DECIMAL(14,2) NOT NULL,
    "justification" TEXT NOT NULL,
    "status" VARCHAR(80) NOT NULL DEFAULT 'Pending Finance Approval',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_budget_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manager_escalations" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "manager_employee_id" UUID NOT NULL,
    "issue_id" UUID,
    "target_authority" VARCHAR(80) NOT NULL DEFAULT 'CEO',
    "subject" VARCHAR(200) NOT NULL,
    "details" TEXT NOT NULL,
    "priority" VARCHAR(32) NOT NULL DEFAULT 'Critical',
    "status" VARCHAR(60) NOT NULL DEFAULT 'Escalated to CEO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manager_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manager_preferences" (
    "employee_id" UUID NOT NULL,
    "theme_mode" VARCHAR(16) NOT NULL DEFAULT 'light',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manager_preferences_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "job_openings" (
    "id" UUID NOT NULL,
    "job_code" VARCHAR(48) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "department_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "requirements" TEXT NOT NULL,
    "employment_type" VARCHAR(64) NOT NULL DEFAULT 'Full-Time Permanent',
    "location" VARCHAR(120) NOT NULL DEFAULT 'San Francisco HQ / Hybrid',
    "openings_count" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Open',
    "created_by_employee_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_openings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidates" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "resume_ref" TEXT NOT NULL DEFAULT '',
    "experience_years" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Applied',
    "interview_date" VARCHAR(32),
    "interview_feedback" TEXT NOT NULL DEFAULT '',
    "offer_letter_ref" TEXT NOT NULL DEFAULT '',
    "offer_salary_proposed" DECIMAL(12,2),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appraisal_cycles" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "cycle_period" VARCHAR(64) NOT NULL,
    "start_date" VARCHAR(32) NOT NULL,
    "end_date" VARCHAR(32) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appraisal_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designation_history" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "previous_designation" VARCHAR(160) NOT NULL,
    "new_designation" VARCHAR(160) NOT NULL,
    "previous_grade" VARCHAR(32) NOT NULL,
    "new_grade" VARCHAR(32) NOT NULL,
    "effective_date" VARCHAR(32) NOT NULL,
    "approved_by" VARCHAR(160) NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "designation_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_coordination_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "requested_by_employee_id" UUID NOT NULL,
    "change_type" VARCHAR(80) NOT NULL,
    "proposed_amount" DECIMAL(12,2) NOT NULL,
    "effective_date" VARCHAR(32) NOT NULL,
    "justification" TEXT NOT NULL,
    "finance_status" VARCHAR(64) NOT NULL DEFAULT 'Pending Finance Processing',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salary_coordination_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_probation_records" (
    "employee_id" UUID NOT NULL,
    "is_under_probation" BOOLEAN NOT NULL DEFAULT false,
    "probation_end_date" VARCHAR(32),
    "review_status" VARCHAR(48) NOT NULL DEFAULT 'Confirmed',

    CONSTRAINT "employee_probation_records_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "finance_payroll_cycles" (
    "id" UUID NOT NULL,
    "cycle_code" VARCHAR(48) NOT NULL,
    "pay_month" INTEGER NOT NULL,
    "pay_year" INTEGER NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Draft',
    "total_gross_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_net_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "approved_by" VARCHAR(160) NOT NULL DEFAULT '',
    "payment_reference" VARCHAR(120) NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_payroll_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_salary_structures" (
    "employee_id" UUID NOT NULL,
    "basic_salary" DECIMAL(12,2) NOT NULL,
    "hra" DECIMAL(12,2) NOT NULL,
    "other_allowances" DECIMAL(12,2) NOT NULL,
    "standard_deductions" DECIMAL(12,2) NOT NULL,
    "tax_rate_percent" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "bonus_annual" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "effective_date" VARCHAR(32) NOT NULL,
    "revision_note" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_salary_structures_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "finance_vendors" (
    "id" UUID NOT NULL,
    "vendor_code" VARCHAR(48) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "contact_email" VARCHAR(255) NOT NULL,
    "tax_id" VARCHAR(80) NOT NULL DEFAULT '',
    "status" VARCHAR(32) NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_invoices" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(64) NOT NULL,
    "invoice_type" VARCHAR(24) NOT NULL,
    "party_name" VARCHAR(180) NOT NULL,
    "vendor_id" UUID,
    "issue_date" VARCHAR(32) NOT NULL,
    "due_date" VARCHAR(32) NOT NULL,
    "subtotal_usd" DECIMAL(14,2) NOT NULL,
    "tax_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_usd" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Unpaid',
    "attachment_name" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_payments" (
    "id" UUID NOT NULL,
    "payment_ref" VARCHAR(80) NOT NULL,
    "payment_type" VARCHAR(48) NOT NULL,
    "payee_name" VARCHAR(180) NOT NULL,
    "related_entity_id" UUID,
    "amount_usd" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Pending Confirmation',
    "confirmed_by" VARCHAR(160) NOT NULL DEFAULT '',
    "payment_date" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_revenue_entries" (
    "id" UUID NOT NULL,
    "source_name" VARCHAR(180) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "amount_usd" DECIMAL(14,2) NOT NULL,
    "recorded_date" VARCHAR(32) NOT NULL,
    "reference_code" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_revenue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_tax_compliance" (
    "id" UUID NOT NULL,
    "filing_name" VARCHAR(180) NOT NULL,
    "tax_period" VARCHAR(64) NOT NULL,
    "due_date" VARCHAR(32) NOT NULL,
    "estimated_amount_usd" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Pending Review',
    "document_ref" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_tax_compliance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdo_project_assignments" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "pdo_employee_id" UUID NOT NULL,
    "assigned_by" VARCHAR(160) NOT NULL DEFAULT 'Executive / Operations',
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pdo_project_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_proposals" (
    "id" UUID NOT NULL,
    "proposal_code" VARCHAR(48) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "department_id" UUID NOT NULL,
    "submitted_by_employee_id" UUID NOT NULL,
    "objectives" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "deliverables_summary" TEXT NOT NULL DEFAULT '',
    "dependencies_note" TEXT NOT NULL DEFAULT '',
    "estimated_budget_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "start_date" VARCHAR(32) NOT NULL,
    "target_end_date" VARCHAR(32) NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Draft',
    "approved_by" VARCHAR(160) NOT NULL DEFAULT '',
    "decision_notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdo_qa_reviews" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "milestone_id" UUID,
    "deliverable_title" VARCHAR(200) NOT NULL,
    "stage" VARCHAR(80) NOT NULL DEFAULT 'Release Candidate',
    "qa_status" VARCHAR(48) NOT NULL DEFAULT 'Pending QA',
    "checklist_summary" TEXT NOT NULL DEFAULT '',
    "reviewer_name" VARCHAR(160) NOT NULL DEFAULT '',
    "reviewed_at" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pdo_qa_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdo_tech_docs" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "doc_type" VARCHAR(48) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "version" VARCHAR(32) NOT NULL DEFAULT 'v1.0',
    "summary" TEXT NOT NULL,
    "author_name" VARCHAR(160) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pdo_tech_docs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdo_defects" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "defect_code" VARCHAR(48) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "severity" VARCHAR(32) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Open',
    "assigned_to_name" VARCHAR(160) NOT NULL DEFAULT '',
    "reported_by_name" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pdo_defects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdo_budget_requests" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "pdo_employee_id" UUID NOT NULL,
    "request_type" VARCHAR(48) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "amount_usd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "justification" TEXT NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'Pending Approval',
    "reviewed_by" VARCHAR(160) NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pdo_budget_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ceo_strategic_goals" (
    "id" UUID NOT NULL,
    "goal_code" VARCHAR(48) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "pillar" VARCHAR(120) NOT NULL,
    "owner_name" VARCHAR(160) NOT NULL,
    "target_value" DECIMAL(14,2) NOT NULL DEFAULT 100,
    "current_value" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "unit" VARCHAR(24) NOT NULL DEFAULT '%',
    "target_quarter" VARCHAR(32) NOT NULL,
    "status" VARCHAR(48) NOT NULL DEFAULT 'On Track',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ceo_strategic_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ceo_executive_decisions" (
    "id" UUID NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(120) NOT NULL,
    "decision" VARCHAR(60) NOT NULL,
    "rationale" TEXT NOT NULL DEFAULT '',
    "decided_by_employee_id" UUID NOT NULL,
    "decided_by_name" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ceo_executive_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_permission_key_key" ON "permissions"("permission_key");

-- CreateIndex
CREATE INDEX "permissions_module_idx" ON "permissions"("module");

-- CreateIndex
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_invitations_token_hash_key" ON "password_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "password_invitations_user_id_idx" ON "password_invitations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "designations_title_key" ON "designations"("title");

-- CreateIndex
CREATE UNIQUE INDEX "teams_team_code_key" ON "teams"("team_code");

-- CreateIndex
CREATE INDEX "teams_leader_id_idx" ON "teams"("leader_id");

-- CreateIndex
CREATE INDEX "teams_leader_employee_id_idx" ON "teams"("leader_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_department_id_name_key" ON "teams"("department_id", "name");

-- CreateIndex
CREATE INDEX "team_members_team_id_employee_id_idx" ON "team_members"("team_id", "employee_id");

-- CreateIndex
CREATE INDEX "team_members_employee_id_idx" ON "team_members"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_members_team_id_employee_id_key" ON "team_members"("team_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_user_id_key" ON "employees"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_employee_code_key" ON "employees"("employee_code");

-- CreateIndex
CREATE UNIQUE INDEX "employees_work_email_key" ON "employees"("work_email");

-- CreateIndex
CREATE INDEX "employees_department_id_idx" ON "employees"("department_id");

-- CreateIndex
CREATE INDEX "employees_manager_id_idx" ON "employees"("manager_id");

-- CreateIndex
CREATE INDEX "employees_reporting_manager_id_idx" ON "employees"("reporting_manager_id");

-- CreateIndex
CREATE INDEX "employees_employment_status_idx" ON "employees"("employment_status");

-- CreateIndex
CREATE INDEX "employee_documents_employee_id_idx" ON "employee_documents"("employee_id");

-- CreateIndex
CREATE INDEX "documents_employee_id_scope_idx" ON "documents"("employee_id", "scope");

-- CreateIndex
CREATE INDEX "attendance_attendance_date_idx" ON "attendance"("attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_employee_id_attendance_date_key" ON "attendance"("employee_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_adjustments_employee_id_status_idx" ON "attendance_adjustments"("employee_id", "status");

-- CreateIndex
CREATE INDEX "attendance_records_employee_id_attendance_date_idx" ON "attendance_records"("employee_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_employee_id_attendance_date_key" ON "attendance_records"("employee_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_corrections_employee_id_status_idx" ON "attendance_corrections"("employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "leave_policies_category_key" ON "leave_policies"("category");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_name_key" ON "leave_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "leave_balances_employee_id_year_category_key" ON "leave_balances"("employee_id", "year", "category");

-- CreateIndex
CREATE UNIQUE INDEX "leave_balances_employee_id_leave_type_id_year_key" ON "leave_balances"("employee_id", "leave_type_id", "year");

-- CreateIndex
CREATE INDEX "leave_applications_employee_id_status_idx" ON "leave_applications"("employee_id", "status");

-- CreateIndex
CREATE INDEX "leave_approvals_leave_request_id_idx" ON "leave_approvals"("leave_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_code_key" ON "projects"("code");

-- CreateIndex
CREATE INDEX "projects_department_id_status_idx" ON "projects"("department_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "project_members_project_id_employee_id_key" ON "project_members"("project_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_task_code_key" ON "tasks"("task_code");

-- CreateIndex
CREATE INDEX "tasks_employee_id_status_idx" ON "tasks"("employee_id", "status");

-- CreateIndex
CREATE INDEX "tasks_project_id_status_idx" ON "tasks"("project_id", "status");

-- CreateIndex
CREATE INDEX "task_assignments_employee_id_idx" ON "task_assignments"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_assignments_task_id_employee_id_key" ON "task_assignments"("task_id", "employee_id");

-- CreateIndex
CREATE INDEX "work_reports_employee_id_period_end_idx" ON "work_reports"("employee_id", "period_end");

-- CreateIndex
CREATE INDEX "work_reports_employee_id_report_date_idx" ON "work_reports"("employee_id", "report_date");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_employee_id_pay_period_key" ON "payroll"("employee_id", "pay_period");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_records_payslip_number_key" ON "payroll_records"("payslip_number");

-- CreateIndex
CREATE INDEX "payroll_records_employee_id_pay_year_pay_month_idx" ON "payroll_records"("employee_id", "pay_year", "pay_month");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_records_employee_id_pay_month_pay_year_key" ON "payroll_records"("employee_id", "pay_month", "pay_year");

-- CreateIndex
CREATE INDEX "expenses_employee_id_status_idx" ON "expenses"("employee_id", "status");

-- CreateIndex
CREATE INDEX "notifications_employee_id_is_read_idx" ON "notifications"("employee_id", "is_read");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_department_id_fiscal_year_key" ON "budgets"("department_id", "fiscal_year");

-- CreateIndex
CREATE INDEX "announcements_scope_published_at_idx" ON "announcements"("scope", "published_at");

-- CreateIndex
CREATE INDEX "messages_recipient_employee_id_is_read_idx" ON "messages"("recipient_employee_id", "is_read");

-- CreateIndex
CREATE INDEX "messages_recipient_employee_id_created_at_idx" ON "messages"("recipient_employee_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_employee_id_created_at_idx" ON "audit_logs"("employee_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "login_history_user_id_created_at_idx" ON "login_history"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "shifts_name_key" ON "shifts"("name");

-- CreateIndex
CREATE INDEX "employee_shifts_employee_id_is_active_idx" ON "employee_shifts"("employee_id", "is_active");

-- CreateIndex
CREATE INDEX "attendance_breaks_attendance_id_idx" ON "attendance_breaks"("attendance_id");

-- CreateIndex
CREATE INDEX "attendance_audit_logs_employee_id_created_at_idx" ON "attendance_audit_logs"("employee_id", "created_at");

-- CreateIndex
CREATE INDEX "shift_change_requests_employee_id_idx" ON "shift_change_requests"("employee_id");

-- CreateIndex
CREATE INDEX "project_milestones_project_id_idx" ON "project_milestones"("project_id");

-- CreateIndex
CREATE INDEX "project_discussions_project_id_created_at_idx" ON "project_discussions"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "task_comments_task_id_idx" ON "task_comments"("task_id");

-- CreateIndex
CREATE INDEX "task_review_history_task_id_idx" ON "task_review_history"("task_id");

-- CreateIndex
CREATE INDEX "task_tl_details_team_id_idx" ON "task_tl_details"("team_id");

-- CreateIndex
CREATE INDEX "task_activity_logs_task_id_created_at_idx" ON "task_activity_logs"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "travel_requests_employee_id_idx" ON "travel_requests"("employee_id");

-- CreateIndex
CREATE INDEX "calendar_events_employee_id_idx" ON "calendar_events"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_participants_meeting_id_employee_id_key" ON "meeting_participants"("meeting_id", "employee_id");

-- CreateIndex
CREATE INDEX "meeting_action_items_meeting_id_idx" ON "meeting_action_items"("meeting_id");

-- CreateIndex
CREATE INDEX "tax_declarations_employee_id_idx" ON "tax_declarations"("employee_id");

-- CreateIndex
CREATE INDEX "payroll_queries_employee_id_idx" ON "payroll_queries"("employee_id");

-- CreateIndex
CREATE INDEX "performance_reviews_employee_id_idx" ON "performance_reviews"("employee_id");

-- CreateIndex
CREATE INDEX "goals_okrs_employee_id_idx" ON "goals_okrs"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_learning_employee_id_course_id_key" ON "employee_learning"("employee_id", "course_id");

-- CreateIndex
CREATE INDEX "employee_skills_employee_id_idx" ON "employee_skills"("employee_id");

-- CreateIndex
CREATE INDEX "mentorship_requests_employee_id_idx" ON "mentorship_requests"("employee_id");

-- CreateIndex
CREATE INDEX "recognitions_employee_id_idx" ON "recognitions"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "company_assets_asset_code_key" ON "company_assets"("asset_code");

-- CreateIndex
CREATE INDEX "company_assets_employee_id_idx" ON "company_assets"("employee_id");

-- CreateIndex
CREATE INDEX "asset_requests_employee_id_idx" ON "asset_requests"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "it_requests_ticket_number_key" ON "it_requests"("ticket_number");

-- CreateIndex
CREATE INDEX "it_requests_employee_id_idx" ON "it_requests"("employee_id");

-- CreateIndex
CREATE INDEX "onboarding_items_employee_id_idx" ON "onboarding_items"("employee_id");

-- CreateIndex
CREATE INDEX "offboarding_requests_employee_id_idx" ON "offboarding_requests"("employee_id");

-- CreateIndex
CREATE INDEX "survey_responses_survey_id_idx" ON "survey_responses"("survey_id");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_number_key" ON "support_tickets"("ticket_number");

-- CreateIndex
CREATE INDEX "support_tickets_employee_id_idx" ON "support_tickets"("employee_id");

-- CreateIndex
CREATE INDEX "support_ticket_replies_ticket_id_idx" ON "support_ticket_replies"("ticket_id");

-- CreateIndex
CREATE INDEX "personal_notes_employee_id_idx" ON "personal_notes"("employee_id");

-- CreateIndex
CREATE INDEX "team_goals_team_id_idx" ON "team_goals"("team_id");

-- CreateIndex
CREATE INDEX "team_issues_team_id_status_idx" ON "team_issues"("team_id", "status");

-- CreateIndex
CREATE INDEX "team_issue_comments_issue_id_idx" ON "team_issue_comments"("issue_id");

-- CreateIndex
CREATE INDEX "team_escalations_team_id_idx" ON "team_escalations"("team_id");

-- CreateIndex
CREATE INDEX "team_reports_team_id_idx" ON "team_reports"("team_id");

-- CreateIndex
CREATE INDEX "team_resource_requests_team_id_idx" ON "team_resource_requests"("team_id");

-- CreateIndex
CREATE INDEX "training_recommendations_team_id_idx" ON "training_recommendations"("team_id");

-- CreateIndex
CREATE INDEX "recognition_recommendations_team_id_idx" ON "recognition_recommendations"("team_id");

-- CreateIndex
CREATE INDEX "team_documents_team_id_folder_idx" ON "team_documents"("team_id", "folder");

-- CreateIndex
CREATE INDEX "team_projects_team_id_idx" ON "team_projects"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "manager_departments_manager_employee_id_department_id_key" ON "manager_departments"("manager_employee_id", "department_id");

-- CreateIndex
CREATE INDEX "department_goals_department_id_idx" ON "department_goals"("department_id");

-- CreateIndex
CREATE INDEX "team_leader_feedback_department_id_idx" ON "team_leader_feedback"("department_id");

-- CreateIndex
CREATE INDEX "department_budget_requests_department_id_idx" ON "department_budget_requests"("department_id");

-- CreateIndex
CREATE INDEX "manager_escalations_department_id_idx" ON "manager_escalations"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_openings_job_code_key" ON "job_openings"("job_code");

-- CreateIndex
CREATE INDEX "job_openings_department_id_status_idx" ON "job_openings"("department_id", "status");

-- CreateIndex
CREATE INDEX "candidates_job_id_status_idx" ON "candidates"("job_id", "status");

-- CreateIndex
CREATE INDEX "designation_history_employee_id_idx" ON "designation_history"("employee_id");

-- CreateIndex
CREATE INDEX "salary_coordination_requests_employee_id_idx" ON "salary_coordination_requests"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "finance_payroll_cycles_cycle_code_key" ON "finance_payroll_cycles"("cycle_code");

-- CreateIndex
CREATE UNIQUE INDEX "finance_payroll_cycles_pay_month_pay_year_key" ON "finance_payroll_cycles"("pay_month", "pay_year");

-- CreateIndex
CREATE UNIQUE INDEX "finance_vendors_vendor_code_key" ON "finance_vendors"("vendor_code");

-- CreateIndex
CREATE UNIQUE INDEX "finance_invoices_invoice_number_key" ON "finance_invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "finance_invoices_status_due_date_idx" ON "finance_invoices"("status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "finance_payments_payment_ref_key" ON "finance_payments"("payment_ref");

-- CreateIndex
CREATE INDEX "finance_payments_payment_type_status_idx" ON "finance_payments"("payment_type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "pdo_project_assignments_project_id_pdo_employee_id_key" ON "pdo_project_assignments"("project_id", "pdo_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_proposals_proposal_code_key" ON "project_proposals"("proposal_code");

-- CreateIndex
CREATE INDEX "pdo_qa_reviews_project_id_idx" ON "pdo_qa_reviews"("project_id");

-- CreateIndex
CREATE INDEX "pdo_tech_docs_project_id_idx" ON "pdo_tech_docs"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "pdo_defects_defect_code_key" ON "pdo_defects"("defect_code");

-- CreateIndex
CREATE INDEX "pdo_defects_project_id_idx" ON "pdo_defects"("project_id");

-- CreateIndex
CREATE INDEX "pdo_budget_requests_project_id_idx" ON "pdo_budget_requests"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "ceo_strategic_goals_goal_code_key" ON "ceo_strategic_goals"("goal_code");

-- CreateIndex
CREATE INDEX "ceo_executive_decisions_entity_type_entity_id_idx" ON "ceo_executive_decisions"("entity_type", "entity_id");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_invitations" ADD CONSTRAINT "password_invitations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_head_employee_id_fkey" FOREIGN KEY ("head_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_leader_id_fkey" FOREIGN KEY ("leader_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_leader_employee_id_fkey" FOREIGN KEY ("leader_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_designation_id_fkey" FOREIGN KEY ("designation_id") REFERENCES "designations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_reporting_manager_id_fkey" FOREIGN KEY ("reporting_manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_applications" ADD CONSTRAINT "leave_applications_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_approvals" ADD CONSTRAINT "leave_approvals_leave_request_id_fkey" FOREIGN KEY ("leave_request_id") REFERENCES "leave_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_approvals" ADD CONSTRAINT "leave_approvals_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_reports" ADD CONSTRAINT "work_reports_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll" ADD CONSTRAINT "payroll_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_employee_id_fkey" FOREIGN KEY ("sender_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_employee_id_fkey" FOREIGN KEY ("recipient_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_history" ADD CONSTRAINT "login_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_shifts" ADD CONSTRAINT "employee_shifts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_shifts" ADD CONSTRAINT "employee_shifts_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_breaks" ADD CONSTRAINT "attendance_breaks_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_breaks" ADD CONSTRAINT "attendance_breaks_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_audit_logs" ADD CONSTRAINT "attendance_audit_logs_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_audit_logs" ADD CONSTRAINT "attendance_audit_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_audit_logs" ADD CONSTRAINT "attendance_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_change_requests" ADD CONSTRAINT "shift_change_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_change_requests" ADD CONSTRAINT "shift_change_requests_current_shift_id_fkey" FOREIGN KEY ("current_shift_id") REFERENCES "shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_change_requests" ADD CONSTRAINT "shift_change_requests_requested_shift_id_fkey" FOREIGN KEY ("requested_shift_id") REFERENCES "shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_discussions" ADD CONSTRAINT "project_discussions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_discussions" ADD CONSTRAINT "project_discussions_author_employee_id_fkey" FOREIGN KEY ("author_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_review_history" ADD CONSTRAINT "task_review_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_review_history" ADD CONSTRAINT "task_review_history_reviewer_employee_id_fkey" FOREIGN KEY ("reviewer_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_tl_details" ADD CONSTRAINT "task_tl_details_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_tl_details" ADD CONSTRAINT "task_tl_details_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_activity_logs" ADD CONSTRAINT "task_activity_logs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_requests" ADD CONSTRAINT "travel_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_requests" ADD CONSTRAINT "travel_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_participants" ADD CONSTRAINT "meeting_participants_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_participants" ADD CONSTRAINT "meeting_participants_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_action_items" ADD CONSTRAINT "meeting_action_items_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_action_items" ADD CONSTRAINT "meeting_action_items_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declarations" ADD CONSTRAINT "tax_declarations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_queries" ADD CONSTRAINT "payroll_queries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_reviews" ADD CONSTRAINT "performance_reviews_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals_okrs" ADD CONSTRAINT "goals_okrs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_learning" ADD CONSTRAINT "employee_learning_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_learning" ADD CONSTRAINT "employee_learning_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_skills" ADD CONSTRAINT "employee_skills_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentorship_requests" ADD CONSTRAINT "mentorship_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognitions" ADD CONSTRAINT "recognitions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_assets" ADD CONSTRAINT "company_assets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_requests" ADD CONSTRAINT "asset_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_requests" ADD CONSTRAINT "asset_requests_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "company_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "it_requests" ADD CONSTRAINT "it_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offboarding_requests" ADD CONSTRAINT "offboarding_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "surveys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_replies" ADD CONSTRAINT "support_ticket_replies_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personal_notes" ADD CONSTRAINT "personal_notes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dashboard_preferences" ADD CONSTRAINT "dashboard_preferences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_goals" ADD CONSTRAINT "team_goals_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_goals" ADD CONSTRAINT "team_goals_owner_employee_id_fkey" FOREIGN KEY ("owner_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_issues" ADD CONSTRAINT "team_issues_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_issues" ADD CONSTRAINT "team_issues_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_issues" ADD CONSTRAINT "team_issues_owner_employee_id_fkey" FOREIGN KEY ("owner_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_issue_comments" ADD CONSTRAINT "team_issue_comments_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "team_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_escalations" ADD CONSTRAINT "team_escalations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_escalations" ADD CONSTRAINT "team_escalations_submitted_by_employee_id_fkey" FOREIGN KEY ("submitted_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_reports" ADD CONSTRAINT "team_reports_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_reports" ADD CONSTRAINT "team_reports_submitted_by_employee_id_fkey" FOREIGN KEY ("submitted_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_resource_requests" ADD CONSTRAINT "team_resource_requests_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_resource_requests" ADD CONSTRAINT "team_resource_requests_requested_by_employee_id_fkey" FOREIGN KEY ("requested_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_recommendations" ADD CONSTRAINT "training_recommendations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_recommendations" ADD CONSTRAINT "training_recommendations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_recommendations" ADD CONSTRAINT "training_recommendations_recommended_by_employee_id_fkey" FOREIGN KEY ("recommended_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognition_recommendations" ADD CONSTRAINT "recognition_recommendations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognition_recommendations" ADD CONSTRAINT "recognition_recommendations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognition_recommendations" ADD CONSTRAINT "recognition_recommendations_recommended_by_employee_id_fkey" FOREIGN KEY ("recommended_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_documents" ADD CONSTRAINT "team_documents_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_documents" ADD CONSTRAINT "team_documents_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_projects" ADD CONSTRAINT "team_projects_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_projects" ADD CONSTRAINT "team_projects_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_projects" ADD CONSTRAINT "team_projects_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_departments" ADD CONSTRAINT "manager_departments_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_departments" ADD CONSTRAINT "manager_departments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_details" ADD CONSTRAINT "department_details_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_goals" ADD CONSTRAINT "department_goals_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_goals" ADD CONSTRAINT "department_goals_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_leader_feedback" ADD CONSTRAINT "team_leader_feedback_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_leader_feedback" ADD CONSTRAINT "team_leader_feedback_team_leader_employee_id_fkey" FOREIGN KEY ("team_leader_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_leader_feedback" ADD CONSTRAINT "team_leader_feedback_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_budget_requests" ADD CONSTRAINT "department_budget_requests_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_budget_requests" ADD CONSTRAINT "department_budget_requests_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_escalations" ADD CONSTRAINT "manager_escalations_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_escalations" ADD CONSTRAINT "manager_escalations_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_preferences" ADD CONSTRAINT "manager_preferences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designation_history" ADD CONSTRAINT "designation_history_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_coordination_requests" ADD CONSTRAINT "salary_coordination_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_probation_records" ADD CONSTRAINT "employee_probation_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_salary_structures" ADD CONSTRAINT "finance_salary_structures_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_invoices" ADD CONSTRAINT "finance_invoices_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "finance_vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_project_assignments" ADD CONSTRAINT "pdo_project_assignments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_project_assignments" ADD CONSTRAINT "pdo_project_assignments_pdo_employee_id_fkey" FOREIGN KEY ("pdo_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_proposals" ADD CONSTRAINT "project_proposals_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_proposals" ADD CONSTRAINT "project_proposals_submitted_by_employee_id_fkey" FOREIGN KEY ("submitted_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_qa_reviews" ADD CONSTRAINT "pdo_qa_reviews_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_qa_reviews" ADD CONSTRAINT "pdo_qa_reviews_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "project_milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_tech_docs" ADD CONSTRAINT "pdo_tech_docs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_defects" ADD CONSTRAINT "pdo_defects_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_budget_requests" ADD CONSTRAINT "pdo_budget_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pdo_budget_requests" ADD CONSTRAINT "pdo_budget_requests_pdo_employee_id_fkey" FOREIGN KEY ("pdo_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ceo_executive_decisions" ADD CONSTRAINT "ceo_executive_decisions_decided_by_employee_id_fkey" FOREIGN KEY ("decided_by_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
