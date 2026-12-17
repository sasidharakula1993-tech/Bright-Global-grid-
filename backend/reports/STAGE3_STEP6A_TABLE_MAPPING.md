# Bright Grid Global — Stage 6A: Complete 99-Table Mapping & Data Conversion Audit

## 1. Source SQLite to Target PostgreSQL Table Mapping (`99/99` Source Tables Mapped)

| Source SQLite table | Target PostgreSQL table | Source rows | Migration status | Notes |
|---|---|---:|---|---|
| `announcements` | `announcements` (`Announcement`) | 3 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `appraisal_cycles` | `appraisal_cycles` (`AppraisalCycle`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `asset_requests` | `asset_requests` (`AssetRequest`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `attendance_audit_logs` | `attendance_audit_logs` (`AttendanceAuditLog`) | 0 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 2 json parse; 2 FKs |
| `attendance_breaks` | `attendance_breaks` (`AttendanceBreak`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `attendance_corrections` | `attendance_corrections` (`AttendanceCorrection`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `attendance_records` | `attendance_records` (`AttendanceRecord`) | 7 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 4 int->bool; 1 FKs |
| `audit_logs` | `audit_logs` (`AuditLog`) | 33 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 json parse |
| `calendar_events` | `calendar_events` (`CalendarEvent`) | 3 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 2 int->bool; 1 FKs |
| `candidates` | `candidates` (`Candidate`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `ceo_executive_decisions` | `ceo_executive_decisions` (`CeoExecutiveDecision`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `ceo_strategic_goals` | `ceo_strategic_goals` (`CeoStrategicGoal`) | 3 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `company_assets` | `company_assets` (`CompanyAsset`) | 3 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `courses` | `courses` (`Course`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool |
| `dashboard_preferences` | `dashboard_preferences` (`DashboardPreference`) | 1 | READY (TRANSFORM) | PK `employee_id` maps to parent UUIDv5; 2 json parse; 1 FKs |
| `department_budget_requests` | `department_budget_requests` (`DepartmentBudgetRequest`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `department_details` | `department_details` (`DepartmentDetail`) | 2 | READY (TRANSFORM) | PK `department_id` maps to parent UUIDv5; 1 json parse; 1 FKs |
| `department_goals` | `department_goals` (`DepartmentGoal`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `departments` | `departments` (`Department`) | 4 | READY (MULTI-PASS) | `id` -> deterministic UUIDv5; Two-pass circular/self-ref FK handling |
| `designation_history` | `designation_history` (`DesignationHistory`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `documents` | `documents` (`Document`) | 6 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `employee_learning` | `employee_learning` (`EmployeeLearning`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `employee_probation_records` | `employee_probation_records` (`EmployeeProbationRecord`) | 1 | READY (TRANSFORM) | PK `employee_id` maps to parent UUIDv5; 1 int->bool; 1 FKs |
| `employee_shifts` | `employee_shifts` (`EmployeeShift`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 2 FKs |
| `employee_skills` | `employee_skills` (`EmployeeSkill`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `employees` | `employees` (`Employee`) | 10 | READY (MULTI-PASS) | `id` -> deterministic UUIDv5; Two-pass circular/self-ref FK handling; Title Case -> Enum normalization; 2 int->bool; 2 FKs |
| `expenses` | `expenses` (`Expense`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Title Case -> Enum normalization; 2 FKs |
| `finance_invoices` | `finance_invoices` (`FinanceInvoice`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `finance_payments` | `finance_payments` (`FinancePayment`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `finance_payroll_cycles` | `finance_payroll_cycles` (`FinancePayrollCycle`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `finance_revenue_entries` | `finance_revenue_entries` (`FinanceRevenueEntry`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `finance_salary_structures` | `finance_salary_structures` (`FinanceSalaryStructure`) | 2 | READY (DIRECT + UUIDv5) | PK `employee_id` maps to parent UUIDv5; 1 FKs |
| `finance_tax_compliance` | `finance_tax_compliance` (`FinanceTaxCompliance`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `finance_vendors` | `finance_vendors` (`FinanceVendor`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `goals_okrs` | `goals_okrs` (`GoalOkr`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 json parse; 1 FKs |
| `it_requests` | `it_requests` (`ItRequest`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `job_openings` | `job_openings` (`JobOpening`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `leave_applications` | `leave_applications` (`LeaveRequest`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Title Case -> Enum normalization; 2 int->bool; 1 FKs |
| `leave_balances` | `leave_balances` (`LeaveBalance`) | 16 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `leave_policies` | `leave_policies` (`LeavePolicy`) | 8 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool |
| `login_history` | `login_history` (`LoginHistory`) | 33 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `manager_departments` | `manager_departments` (`ManagerDepartment`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 4 int->bool; 2 FKs |
| `manager_escalations` | `manager_escalations` (`ManagerEscalation`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `manager_preferences` | `manager_preferences` (`ManagerPreference`) | 1 | READY (DIRECT + UUIDv5) | PK `employee_id` maps to parent UUIDv5; 1 FKs |
| `meeting_action_items` | `meeting_action_items` (`MeetingActionItem`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `meeting_participants` | `meeting_participants` (`MeetingParticipant`) | 3 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `meetings` | `meetings` (`Meeting`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 json parse |
| `mentorship_requests` | `mentorship_requests` (`MentorshipRequest`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `messages` | `messages` (`Message`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 2 FKs |
| `notification_preferences` | `notification_preferences` (`NotificationPreference`) | 7 | READY (TRANSFORM) | PK `employee_id` maps to parent UUIDv5; 5 int->bool; 1 FKs |
| `notifications` | `notifications` (`Notification`) | 12 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `offboarding_requests` | `offboarding_requests` (`OffboardingRequest`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `onboarding_items` | `onboarding_items` (`OnboardingItem`) | 5 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `payroll_queries` | `payroll_queries` (`PayrollQuery`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `payroll_records` | `payroll_records` (`PayrollRecord`) | 4 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `pdo_budget_requests` | `pdo_budget_requests` (`PdoBudgetRequest`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `pdo_defects` | `pdo_defects` (`PdoDefect`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `pdo_project_assignments` | `pdo_project_assignments` (`PdoProjectAssignment`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `pdo_qa_reviews` | `pdo_qa_reviews` (`PdoQaReview`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `pdo_tech_docs` | `pdo_tech_docs` (`PdoTechDoc`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `performance_reviews` | `performance_reviews` (`PerformanceReview`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 1 FKs |
| `personal_notes` | `personal_notes` (`PersonalNote`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 2 int->bool; 1 FKs |
| `project_discussions` | `project_discussions` (`ProjectDiscussion`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `project_members` | `project_members` (`ProjectMember`) | 3 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `project_milestones` | `project_milestones` (`ProjectMilestone`) | 3 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `project_proposals` | `project_proposals` (`ProjectProposal`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `projects` | `projects` (`Project`) | 4 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Title Case -> Enum normalization; 1 FKs |
| `recognition_recommendations` | `recognition_recommendations` (`RecognitionRecommendation`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 3 FKs |
| `recognitions` | `recognitions` (`Recognition`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `salary_coordination_requests` | `salary_coordination_requests` (`SalaryCoordinationRequest`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `sessions` | `sessions` (`Session`) | 33 | READY (DIRECT + UUIDv5) | Native 36-char UUID PK preserved; 1 FKs |
| `shift_change_requests` | `shift_change_requests` (`ShiftChangeRequest`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 3 FKs |
| `shifts` | `shifts` (`Shift`) | 3 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool |
| `support_ticket_replies` | `support_ticket_replies` (`SupportTicketReply`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `support_tickets` | `support_tickets` (`SupportTicket`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `survey_responses` | `survey_responses` (`SurveyResponse`) | 0 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 2 FKs |
| `surveys` | `surveys` (`Survey`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 2 int->bool |
| `task_activity_logs` | `task_activity_logs` (`TaskActivityLog`) | 5 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `task_comments` | `task_comments` (`TaskComment`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `task_review_history` | `task_review_history` (`TaskReviewHistory`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `task_tl_details` | `task_tl_details` (`TaskTlDetail`) | 5 | READY (DIRECT + UUIDv5) | PK `task_id` maps to parent UUIDv5; 2 FKs |
| `tasks` | `tasks` (`Task`) | 5 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Title Case -> Enum normalization; 3 FKs |
| `tax_declarations` | `tax_declarations` (`TaxDeclaration`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `team_documents` | `team_documents` (`TeamDocument`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 2 FKs |
| `team_escalations` | `team_escalations` (`TeamEscalation`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `team_goals` | `team_goals` (`TeamGoal`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 json parse; 2 FKs |
| `team_issue_comments` | `team_issue_comments` (`TeamIssueComment`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 1 FKs |
| `team_issues` | `team_issues` (`TeamIssue`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 3 FKs |
| `team_leader_feedback` | `team_leader_feedback` (`TeamLeaderFeedback`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 3 FKs |
| `team_members` | `team_members` (`TeamMember`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `team_projects` | `team_projects` (`TeamProject`) | 3 | READY (TRANSFORM) | PK `project_id` maps to parent UUIDv5; 1 int->bool; 3 FKs |
| `team_reports` | `team_reports` (`TeamReport`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `team_resource_requests` | `team_resource_requests` (`TeamResourceRequest`) | 1 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 2 FKs |
| `teams` | `teams` (`Team`) | 2 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 2 int->bool; 2 FKs |
| `training_recommendations` | `training_recommendations` (`TrainingRecommendation`) | 0 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5; 3 FKs |
| `travel_requests` | `travel_requests` (`TravelRequest`) | 1 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; 1 int->bool; 2 FKs |
| `users` | `users` (`User`) | 10 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Consolidate `password_salt`+`password_hash` into `$legacy-scrypt$`; populate `user_roles`; fallback `updated_at = created_at`; 2 int->bool |
| `wellbeing_resources` | `wellbeing_resources` (`WellbeingResource`) | 2 | READY (DIRECT + UUIDv5) | `id` -> deterministic UUIDv5 |
| `work_reports` | `work_reports` (`WorkReport`) | 0 | READY (TRANSFORM) | `id` -> deterministic UUIDv5; Title Case -> Enum normalization; 1 FKs |

### Target-Only PostgreSQL Tables (`14` Additional Schema Tables)
- **Seeded in Step 5A (preserve untouched):** `roles` (`8`), `permissions` (`19`), `role_permissions` (`60`).
- **Derived during Step 6 ETL:** `user_roles` (`10` rows created from `users.role` mapping to seeded `roles`).
- **Empty Phase-1 Normalized Models (remain `0` rows after ETL):** `password_invitations`, `designations`, `employee_documents`, `attendance`, `attendance_adjustments`, `leave_types`, `leave_approvals`, `task_assignments`, `payroll`, `budgets`.

## 2. Data Type, Enum, Boolean, Decimal, JSON & Date Conversion Audit

- **Boolean Columns (`45` columns):** SQLite `INTEGER` `0`/`1` → PostgreSQL `BOOLEAN` (`Boolean(Number(val) === 1)`). Examples: `users.is_active`, `users.mfa_enabled`, `employees.privacy_show_phone/email`, `attendance_records.is_late/is_half_day/is_early_departure/is_holiday_work`, `leave_applications.is_half_day/is_extension`, etc.
- **Decimal / Monetary Columns (`51` columns):** SQLite `REAL` → PostgreSQL `DECIMAL(p,s)` without float truncation.
- **JSON Columns (`9` columns, `0` invalid JSONs verified):** SQLite `TEXT` → `JSON.parse(val || default)` across `audit_logs.details_json` (`33` rows), `attendance_audit_logs.previous/new_data_json` (`0`), `meetings.attachments_json` (`2`), `goals_okrs.key_results_json` (`1`), `dashboard_preferences.hidden_widgets_json / pinned_shortcuts_json` (`1`), `team_goals.key_results_json` (`1`), `department_details.targets_json` (`2`).
- **DateTime / Date Columns (`114` columns, `0` unparseable values verified):** SQLite ISO `TEXT` timestamps and `YYYY-MM-DD` dates → JavaScript `Date` / PostgreSQL `TIMESTAMP(3)` or `DATE`. Nullable date columns (`reimbursement_date`, `reviewed_at`, `acknowledged_at`, `logout_server_submitted_at`, `extension_requested_date`) convert `null`/`""` → `null`.

### Enum Value Normalization Map (`6` Columns Verified Against Live SQLite Values)

| Target Column | Prisma Enum | Observed SQLite Values | Target PostgreSQL Enum Value |
| --- | --- | --- | --- |
| `employees.employment_status` | `EmploymentStatus` | `Active` | `ACTIVE` (also handle `Probation`→`PROBATION`, `On Leave`→`ON_LEAVE`, `Resigned`→`RESIGNED`, `Terminated`→`TERMINATED`) |
| `expenses.status` | `ExpenseStatus` | `Paid`, `Under Review` | `PAID`, `UNDER_REVIEW` (also `Draft`→`DRAFT`, `Submitted`→`SUBMITTED`, `Approved`→`APPROVED`, `Rejected`→`REJECTED`) |
| `leave_applications.status` | `LeaveStatus` | `Approved`, `Pending` | `APPROVED`, `PENDING` (also `Rejected`→`REJECTED`, `Cancelled`→`CANCELLED`) |
| `projects.status` | `ProjectStatus` | `Active`, `Planning` | `ACTIVE`, `PLANNING` (also `On Hold`→`ON_HOLD`, `Completed`→`COMPLETED`, `Cancelled`→`CANCELLED`) |
| `tasks.priority` | `TaskPriority` | `High`, `Critical`, `Medium` | `HIGH`, `CRITICAL`, `MEDIUM` (also `Low`→`LOW`) |
| `tasks.status` | `TaskStatus` | `New`, `Accepted`, `In Progress`, `Submitted`, `Completed` | `NEW`, `ACCEPTED`, `IN_PROGRESS`, `SUBMITTED`, `COMPLETED` (also `On Hold`→`ON_HOLD`, `Under Review`→`UNDER_REVIEW`, `Rework Required`→`REWORK_REQUIRED`, `Overdue`→`OVERDUE`, `To Do`→`TODO`, `Blocked`→`BLOCKED`, `Cancelled`→`CANCELLED`) |

## 3. `@updatedAt` Explicit Timestamp Audit (`33` Total Fields: `27` SQLite-Mapped + `6` Phase-1-Only)

| Table (`model`) | In SQLite 99? | Source Rows | Has `updated_at` in SQLite? | ETL Fallback Strategy |
| --- | :---: | ---: | :---: | --- |
| `users` (`User`) | Yes | 10 | **No** | Explicitly pass `source.created_at` |
| `roles` (`Role`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `departments` (`Department`) | Yes | 4 | **No** | Explicitly pass `source.created_at` |
| `designations` (`Designation`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `teams` (`Team`) | Yes | 2 | **No** | Explicitly pass `source.created_at` |
| `employees` (`Employee`) | Yes | 10 | Yes | Preserve `source.updated_at` |
| `attendance` (`Attendance`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `attendance_adjustments` (`AttendanceAdjustment`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `attendance_records` (`AttendanceRecord`) | Yes | 7 | Yes | Preserve `source.updated_at` |
| `leave_balances` (`LeaveBalance`) | Yes | 16 | **No** | Explicitly pass ETL timestamp `NOW()` |
| `leave_applications` (`LeaveRequest`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `projects` (`Project`) | Yes | 4 | **No** | Explicitly pass `source.start_date` or ETL `NOW()` |
| `tasks` (`Task`) | Yes | 5 | Yes | Preserve `source.updated_at` |
| `work_reports` (`WorkReport`) | Yes | 0 | **No** | Explicitly pass `source.submitted_at` |
| `payroll` (`Payroll`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `expenses` (`Expense`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `budgets` (`Budget`) | No | 0 | **No** | Empty Phase-1 table (pass `NOW()` if inserted) |
| `goals_okrs` (`GoalOkr`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `it_requests` (`ItRequest`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `support_tickets` (`SupportTicket`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `personal_notes` (`PersonalNote`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `dashboard_preferences` (`DashboardPreference`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `team_goals` (`TeamGoal`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `team_issues` (`TeamIssue`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `department_details` (`DepartmentDetail`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `manager_preferences` (`ManagerPreference`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `candidates` (`Candidate`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `finance_payroll_cycles` (`FinancePayrollCycle`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `finance_salary_structures` (`FinanceSalaryStructure`) | Yes | 2 | Yes | Preserve `source.updated_at` |
| `project_proposals` (`ProjectProposal`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `pdo_tech_docs` (`PdoTechDoc`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `pdo_defects` (`PdoDefect`) | Yes | 1 | Yes | Preserve `source.updated_at` |
| `ceo_strategic_goals` (`CeoStrategicGoal`) | Yes | 3 | Yes | Preserve `source.updated_at` |
