# Bright Grid Global — Phase 2B: Finance Dashboard API Report

**Router File:** `backend/src/routes/v1/financeRoutes.ts`  
**Mount Paths:** `/api/finance/*` and `/api/v1/finance/*`  
**Authorization:** `authenticate` + `requireRole('FINANCE')` + strict financial permission guards (`payroll.read`, `payroll.manage`, `expense.manage`, `report.view`)  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`19` Routes)

- **Overview:** `GET /overview` (`payroll.read`, `report.view` — revenue, expenses, monthly expenses, department budgets, payment/payroll/invoice/tax compliance metrics).
- **Payroll & Salaries:** `GET /payroll` (`payroll.read`, `PaginationQuerySchema`), `POST /payroll/cycles` (`payroll.manage`, duplicate cycle check `409`), `PATCH /payroll/cycles/:id/advance` (`payroll.manage`, `UuidParamSchema`, state machine validation + `$transaction` writing `PayrollRecord` upserts and `FinancePayment`), `PUT /salaries/:employeeId` (`payroll.manage`, `EmployeeIdParamSchema`).
- **Expenses & Payments:** `GET /expenses` (`expense.manage`, paginated), `POST /expenses/:id/review` (`expense.manage`, `$transaction` creating `FinancePayment` on `Paid`), `GET /payments` (`payroll.read`), `POST /payments` (`payroll.manage`).
- **Budgets & Vendors/Invoices:** `GET /budgets`, `PUT /budgets/:departmentId`, `POST /budgets/requests/:id/review` (`$transaction`), `GET /invoices-vendors`, `POST /vendors`, `POST /invoices`.
- **Export & Self:** `GET /reports/export` (`report.view`, `sendSafeExport`), `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

## 2. Financial Restriction & Test Results
- `CEO` (`is_privileged=true`), `HR`, `MANAGER`, `TEAM_LEADER`, `PDO`, `EMPLOYEE` blocked (`403`) on `/api/finance/overview` and `/api/finance/payroll`: **PASS** (`phase2bDashboards.test.ts`).
- `GET /api/finance/overview` (`200`), unauthenticated (`401`): **PASS**.
- Live Supabase DB run: **NOT TESTED** (DNS offline).
