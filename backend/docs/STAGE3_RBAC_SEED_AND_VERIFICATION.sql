-- ============================================================================
-- BRIGHT GRID GLOBAL - STAGE 3 RBAC SEED SQL & 99-TABLE VERIFICATION QUERIES
-- Preparation Artifact Only (DO NOT execute until Stage 3 approval is granted)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PART 1: IDEMPOTENT RBAC SEED SQL (19 Permissions, 8 Roles, Role-Permissions)
-- ----------------------------------------------------------------------------
BEGIN;

-- 1. Seed 19 Permissions
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('e63c070a-c212-558a-961b-604d11547372'::uuid, 'employee.create', 'employees', 'Create new employee & user onboarding records', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('c645df79-541f-5588-901b-e78165756bb6'::uuid, 'employee.read', 'employees', 'Read employee records within authorized scope', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('ab1728f1-1963-5f16-9bd6-125074f768ca'::uuid, 'employee.update', 'employees', 'Update permitted employee details', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('2a5bdac4-af6c-5eb4-86b0-ba523563712b'::uuid, 'employee.deactivate', 'employees', 'Deactivate user/employee accounts', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('2c94e47f-a640-5ba3-80b0-58ca03add74b'::uuid, 'role.assign', 'rbac', 'Assign standard roles (privileged roles restricted to ADMIN)', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('76f97878-5acd-5e96-bd79-576fd7ffa704'::uuid, 'attendance.read', 'attendance', 'View attendance records within authorized scope', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('a19d07c5-c522-58a1-8b2c-37fbdde2fa5a'::uuid, 'attendance.update', 'attendance', 'Submit or adjust authorized attendance entries', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('81702c85-2c63-525b-b7ba-57ed3155d190'::uuid, 'leave.create', 'leave', 'Submit leave requests', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('2d0800d9-c128-5cae-a689-5628388cd9e5'::uuid, 'leave.approve', 'leave', 'Approve or reject leave requests', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('e162bc24-3301-5600-9f2d-c5f9ea2868ca'::uuid, 'task.create', 'tasks', 'Create work tasks', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('389da04c-d6f4-598e-99ad-14dff38e446d'::uuid, 'task.assign', 'tasks', 'Assign tasks to team members', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('b9a2ecdf-2702-5e0a-81bc-bc6e907f7fc4'::uuid, 'task.update', 'tasks', 'Update task status and deliverables', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('ab9d91d4-9211-57fc-9245-91d259884bb5'::uuid, 'payroll.read', 'finance', 'Read authorized payroll records', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('818aab88-3292-5fce-abc8-3bd0da7c7bd2'::uuid, 'payroll.manage', 'finance', 'Calculate, approve, and process payroll', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('36d69ab7-938a-5462-9530-6999ff5bf372'::uuid, 'expense.manage', 'finance', 'Approve or reimburse company expenses', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('ed3e586d-704f-5b33-8606-b7fa444a1e28'::uuid, 'project.manage', 'projects', 'Create and manage projects and milestones', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('c0eceef1-e004-5d95-bdc5-5d32365a79fe'::uuid, 'report.view', 'reports', 'View organizational analytics and executive reports', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('df487555-3da0-52c7-83f0-d6cd9904e749'::uuid, 'audit.read', 'security', 'Inspect security and system audit logs', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
INSERT INTO "permissions" ("id", "permission_key", "module", "description", "created_at") VALUES ('e10dc089-361c-537c-a245-316915730469'::uuid, 'system.manage', 'admin', 'Manage global system settings and privileged roles', NOW()) ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";

-- 2. Seed 8 Roles
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('765c9d06-f503-534c-8ba3-6350b0802c45'::uuid, 'ADMIN', 'System Administrator with user, role, audit, and system configuration governance', true, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('de191a8e-bd18-59d6-a5ba-48a3fb9c70e1'::uuid, 'CEO', 'Chief Executive Officer with company-wide analytics, strategic oversight, and executive approvals', true, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('bee87521-1569-5a9f-a17b-1528b4d4e211'::uuid, 'HR', 'Human Resources coordinator managing recruitment, onboarding, employee records, and leave', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('1182c16a-7110-5351-ac59-1b18458e7346'::uuid, 'FINANCE', 'Corporate Finance managing payroll runs, salaries, budgets, invoices, and expenses', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('dd7848de-c04b-5fcb-9628-257aec19a666'::uuid, 'PDO', 'Project Development Officer managing assigned projects, milestones, QA, and delivery', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('679d707f-4c3a-5dec-a5a3-009e61dcfc88'::uuid, 'MANAGER', 'Department Manager governing assigned department projects, teams, and approvals', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('ab09df66-92a7-5a9d-b594-f8d32e733cee'::uuid, 'TEAM_LEADER', 'Team Leader coordinating team tasks, reviews, attendance monitoring, and reports', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();
INSERT INTO "roles" ("id", "name", "description", "is_privileged", "created_at", "updated_at") VALUES ('f27d9bc3-493b-581a-be16-3355bf1df1cc'::uuid, 'EMPLOYEE', 'Standard Employee managing attendance, tasks, leave, and self-service records', false, NOW(), NOW()) ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW();

-- 3. Seed Role <-> Permission Mappings
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '6817e993-77bb-5324-a808-64acf40edeaf'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'employee.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '49c25d78-d523-5825-ba2b-5958fde22d55'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '442e1a31-d1ba-5a67-a9ed-3bd3cafe1ef1'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'employee.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '021bd72a-010a-5154-b9fa-2104fafb9ed6'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'employee.deactivate' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '19fc6747-a7d1-55a2-bf4a-909307f2bee4'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'role.assign' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '75bd8076-9dd8-51dd-b2d6-f408c2d7932e'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'attendance.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '3f73643c-17ef-5b70-a140-5e5c40b42eaf'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'attendance.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '6857b37a-d2ea-55f1-a3be-56c6c82b4f80'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'leave.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '434948d3-0908-5f80-b20a-ce31f982ba67'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'leave.approve' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '6adc3b93-c9e6-5d39-920e-f308ec70c6db'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'task.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '89ec8989-32cb-5af2-b83f-f5d0ac822347'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'task.assign' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '2f5765d8-0c41-539e-996e-6e5b623d02ec'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'task.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'c1a81641-a89f-5ea7-8014-498f7d73aa6a'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'payroll.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'dddab221-3005-5805-b798-df9c6b0db634'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'payroll.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'd47dcd14-0275-5e43-9a7c-7c620b0d75d5'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'expense.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'c11e25ce-09e3-5795-8e22-a82b4cdcb0c2'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'project.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '9f3c4d4d-56f1-5101-9e05-3a7b85a60903'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '2534d2e0-8e94-5681-a729-838f230078dc'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'audit.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '1ed38530-5ee3-50ef-b6a2-000b627dd69e'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'ADMIN' AND p."permission_key" = 'system.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '8580cebe-a847-530f-8947-c1c5bfc4b997'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '9b5f470e-a3a6-5a4b-be8d-533738958c28'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'attendance.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'b02469c8-4490-5b87-91df-4d28be9cc920'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'leave.approve' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'dbf347ed-8332-5ab6-a8a6-0524e0f1559c'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'project.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'd1a04b6d-67da-5ba8-9347-160bbc19a6cb'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'payroll.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'ca93e753-d402-5a3c-8278-2a826b5da867'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '544f8bcb-5f89-5ba9-96c2-d328f124966a'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'CEO' AND p."permission_key" = 'audit.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '6a11533f-187e-56f6-9d23-1b53dff719c4'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'employee.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '76b64514-3b62-5a64-acc1-a0cd0fb8d9e7'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '116fa117-69fc-544f-a529-ba953908b1a0'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'employee.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '38f1c233-09b2-52b9-a054-5eab4651e810'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'attendance.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '24802344-e7f1-58e1-a8cc-b93b7b77f5e0'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'leave.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'd0d74b66-e24b-519c-9eb2-5d2d0d29e913'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'leave.approve' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '326efe17-3c6e-5567-9afe-a57b5453e90d'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'HR' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '2390d83c-7d5e-5f23-ac5c-06e875f4b466'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'FINANCE' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '8479faf8-6b0b-50eb-92cf-3eaa8dd03cad'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'FINANCE' AND p."permission_key" = 'payroll.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '755c6cf4-6c08-589f-8d9a-281b43f59f5b'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'FINANCE' AND p."permission_key" = 'payroll.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '4d9bd329-5f7c-5566-985c-f67f0a3f5381'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'FINANCE' AND p."permission_key" = 'expense.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'e01ac17d-5bf4-5040-837c-854d6d777d49'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'FINANCE' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '7c20556c-49a3-56bc-9d65-5d4d154194b8'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'PDO' AND p."permission_key" = 'project.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'bad05c9b-0d2e-59ef-868f-4b2c7f642a15'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'PDO' AND p."permission_key" = 'task.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'f434002f-f7b7-54f3-a696-b5a16e014973'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'PDO' AND p."permission_key" = 'task.assign' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'cd741134-2ba2-5473-88a2-9a0cfe7adbe7'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'PDO' AND p."permission_key" = 'task.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '949de100-3b28-5392-bb9e-56ec69352db6'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'PDO' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'd5384b1b-f4a6-508b-a83d-c499d3ef5de9'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'a0e0efe0-7270-5953-bfe3-c3fa2f739ab6'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'attendance.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '3cdc2706-9daf-5698-bcb9-4cb07cc7cf5e'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'leave.approve' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'bdc466f2-0433-5eff-8a43-c15743450f99'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'task.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'afad9830-2ba5-5d73-af6f-872deb6879f9'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'task.assign' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'a12d6480-9675-5772-b71d-79b1336b439b'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'task.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '33af2af8-7d63-5603-bf82-d25696327fe8'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'project.manage' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'd41c222d-f507-5bf0-91bf-52a8eded49ca'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'MANAGER' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'fe250945-d543-528d-81b2-9144f8816349'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'employee.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '6e19fd73-f8a2-5b7e-a7c2-9c576627b9b4'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'attendance.read' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'c9f589f5-8213-5bae-a3ed-e386e3da01d1'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'task.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'e7c00159-159f-50df-b252-ba1515eb8044'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'task.assign' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '5a00bce8-6b47-501a-9b72-ab68fb3d737b'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'task.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '37502e2c-0ea9-5692-807b-4ebe2b45d494'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'TEAM_LEADER' AND p."permission_key" = 'report.view' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '2017d7e9-06bc-58e7-bab8-2cbbccb96b7e'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'EMPLOYEE' AND p."permission_key" = 'attendance.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT 'a0b05197-6c46-5a99-a953-a1f9b7e5f3aa'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'EMPLOYEE' AND p."permission_key" = 'leave.create' ON CONFLICT ("role_id", "permission_id") DO NOTHING;
INSERT INTO "role_permissions" ("id", "role_id", "permission_id", "granted_at") SELECT '03e22047-bca0-5b17-ac44-107c21280de5'::uuid, r."id", p."id", NOW() FROM "roles" r, "permissions" p WHERE r."name" = 'EMPLOYEE' AND p."permission_key" = 'task.update' ON CONFLICT ("role_id", "permission_id") DO NOTHING;

COMMIT;

-- ----------------------------------------------------------------------------
-- PART 2: 99-TABLE RECORD COUNT VERIFICATION QUERY (Source vs Supabase)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  expected_sqlite_rows,
  actual_pg_rows,
  (actual_pg_rows - expected_sqlite_rows) AS row_diff,
  CASE WHEN actual_pg_rows = expected_sqlite_rows THEN 'MATCH' ELSE 'MISMATCH' END AS status
FROM (
  SELECT 'announcements' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "announcements"
  UNION ALL
  SELECT 'appraisal_cycles' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "appraisal_cycles"
  UNION ALL
  SELECT 'asset_requests' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "asset_requests"
  UNION ALL
  SELECT 'attendance_audit_logs' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "attendance_audit_logs"
  UNION ALL
  SELECT 'attendance_breaks' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "attendance_breaks"
  UNION ALL
  SELECT 'attendance_corrections' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "attendance_corrections"
  UNION ALL
  SELECT 'attendance_records' AS table_name, 7::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "attendance_records"
  UNION ALL
  SELECT 'audit_logs' AS table_name, 33::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "audit_logs"
  UNION ALL
  SELECT 'calendar_events' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "calendar_events"
  UNION ALL
  SELECT 'candidates' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "candidates"
  UNION ALL
  SELECT 'ceo_executive_decisions' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "ceo_executive_decisions"
  UNION ALL
  SELECT 'ceo_strategic_goals' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "ceo_strategic_goals"
  UNION ALL
  SELECT 'company_assets' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "company_assets"
  UNION ALL
  SELECT 'courses' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "courses"
  UNION ALL
  SELECT 'dashboard_preferences' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "dashboard_preferences"
  UNION ALL
  SELECT 'department_budget_requests' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "department_budget_requests"
  UNION ALL
  SELECT 'department_details' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "department_details"
  UNION ALL
  SELECT 'department_goals' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "department_goals"
  UNION ALL
  SELECT 'departments' AS table_name, 4::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "departments"
  UNION ALL
  SELECT 'designation_history' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "designation_history"
  UNION ALL
  SELECT 'documents' AS table_name, 6::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "documents"
  UNION ALL
  SELECT 'employee_learning' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "employee_learning"
  UNION ALL
  SELECT 'employee_probation_records' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "employee_probation_records"
  UNION ALL
  SELECT 'employee_shifts' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "employee_shifts"
  UNION ALL
  SELECT 'employee_skills' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "employee_skills"
  UNION ALL
  SELECT 'employees' AS table_name, 10::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "employees"
  UNION ALL
  SELECT 'expenses' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "expenses"
  UNION ALL
  SELECT 'finance_invoices' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_invoices"
  UNION ALL
  SELECT 'finance_payments' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_payments"
  UNION ALL
  SELECT 'finance_payroll_cycles' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_payroll_cycles"
  UNION ALL
  SELECT 'finance_revenue_entries' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_revenue_entries"
  UNION ALL
  SELECT 'finance_salary_structures' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_salary_structures"
  UNION ALL
  SELECT 'finance_tax_compliance' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_tax_compliance"
  UNION ALL
  SELECT 'finance_vendors' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "finance_vendors"
  UNION ALL
  SELECT 'goals_okrs' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "goals_okrs"
  UNION ALL
  SELECT 'it_requests' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "it_requests"
  UNION ALL
  SELECT 'job_openings' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "job_openings"
  UNION ALL
  SELECT 'leave_applications' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "leave_applications"
  UNION ALL
  SELECT 'leave_balances' AS table_name, 16::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "leave_balances"
  UNION ALL
  SELECT 'leave_policies' AS table_name, 8::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "leave_policies"
  UNION ALL
  SELECT 'login_history' AS table_name, 33::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "login_history"
  UNION ALL
  SELECT 'manager_departments' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "manager_departments"
  UNION ALL
  SELECT 'manager_escalations' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "manager_escalations"
  UNION ALL
  SELECT 'manager_preferences' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "manager_preferences"
  UNION ALL
  SELECT 'meeting_action_items' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "meeting_action_items"
  UNION ALL
  SELECT 'meeting_participants' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "meeting_participants"
  UNION ALL
  SELECT 'meetings' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "meetings"
  UNION ALL
  SELECT 'mentorship_requests' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "mentorship_requests"
  UNION ALL
  SELECT 'messages' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "messages"
  UNION ALL
  SELECT 'notification_preferences' AS table_name, 7::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "notification_preferences"
  UNION ALL
  SELECT 'notifications' AS table_name, 12::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "notifications"
  UNION ALL
  SELECT 'offboarding_requests' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "offboarding_requests"
  UNION ALL
  SELECT 'onboarding_items' AS table_name, 5::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "onboarding_items"
  UNION ALL
  SELECT 'payroll_queries' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "payroll_queries"
  UNION ALL
  SELECT 'payroll_records' AS table_name, 4::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "payroll_records"
  UNION ALL
  SELECT 'pdo_budget_requests' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "pdo_budget_requests"
  UNION ALL
  SELECT 'pdo_defects' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "pdo_defects"
  UNION ALL
  SELECT 'pdo_project_assignments' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "pdo_project_assignments"
  UNION ALL
  SELECT 'pdo_qa_reviews' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "pdo_qa_reviews"
  UNION ALL
  SELECT 'pdo_tech_docs' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "pdo_tech_docs"
  UNION ALL
  SELECT 'performance_reviews' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "performance_reviews"
  UNION ALL
  SELECT 'personal_notes' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "personal_notes"
  UNION ALL
  SELECT 'project_discussions' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "project_discussions"
  UNION ALL
  SELECT 'project_members' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "project_members"
  UNION ALL
  SELECT 'project_milestones' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "project_milestones"
  UNION ALL
  SELECT 'project_proposals' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "project_proposals"
  UNION ALL
  SELECT 'projects' AS table_name, 4::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "projects"
  UNION ALL
  SELECT 'recognition_recommendations' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "recognition_recommendations"
  UNION ALL
  SELECT 'recognitions' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "recognitions"
  UNION ALL
  SELECT 'salary_coordination_requests' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "salary_coordination_requests"
  UNION ALL
  SELECT 'sessions' AS table_name, 33::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "sessions"
  UNION ALL
  SELECT 'shift_change_requests' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "shift_change_requests"
  UNION ALL
  SELECT 'shifts' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "shifts"
  UNION ALL
  SELECT 'support_ticket_replies' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "support_ticket_replies"
  UNION ALL
  SELECT 'support_tickets' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "support_tickets"
  UNION ALL
  SELECT 'survey_responses' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "survey_responses"
  UNION ALL
  SELECT 'surveys' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "surveys"
  UNION ALL
  SELECT 'task_activity_logs' AS table_name, 5::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "task_activity_logs"
  UNION ALL
  SELECT 'task_comments' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "task_comments"
  UNION ALL
  SELECT 'task_review_history' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "task_review_history"
  UNION ALL
  SELECT 'task_tl_details' AS table_name, 5::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "task_tl_details"
  UNION ALL
  SELECT 'tasks' AS table_name, 5::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "tasks"
  UNION ALL
  SELECT 'tax_declarations' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "tax_declarations"
  UNION ALL
  SELECT 'team_documents' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_documents"
  UNION ALL
  SELECT 'team_escalations' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_escalations"
  UNION ALL
  SELECT 'team_goals' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_goals"
  UNION ALL
  SELECT 'team_issue_comments' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_issue_comments"
  UNION ALL
  SELECT 'team_issues' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_issues"
  UNION ALL
  SELECT 'team_leader_feedback' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_leader_feedback"
  UNION ALL
  SELECT 'team_members' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_members"
  UNION ALL
  SELECT 'team_projects' AS table_name, 3::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_projects"
  UNION ALL
  SELECT 'team_reports' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_reports"
  UNION ALL
  SELECT 'team_resource_requests' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "team_resource_requests"
  UNION ALL
  SELECT 'teams' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "teams"
  UNION ALL
  SELECT 'training_recommendations' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "training_recommendations"
  UNION ALL
  SELECT 'travel_requests' AS table_name, 1::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "travel_requests"
  UNION ALL
  SELECT 'users' AS table_name, 10::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "users"
  UNION ALL
  SELECT 'wellbeing_resources' AS table_name, 2::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "wellbeing_resources"
  UNION ALL
  SELECT 'work_reports' AS table_name, 0::bigint AS expected_sqlite_rows, COUNT(*)::bigint AS actual_pg_rows FROM "work_reports"
) AS counts
ORDER BY table_name;

-- ----------------------------------------------------------------------------
-- PART 3: RBAC, PASSWORD FORMAT & REFERENTIAL INTEGRITY VERIFICATION QUERIES
-- ----------------------------------------------------------------------------
SELECT r."name" AS role_name, r."is_privileged", COUNT(rp."permission_id") AS permission_count, COUNT(DISTINCT ur."user_id") AS assigned_users
FROM "roles" r
LEFT JOIN "role_permissions" rp ON rp."role_id" = r."id"
LEFT JOIN "user_roles" ur ON ur."role_id" = r."id"
GROUP BY r."id", r."name", r."is_privileged"
ORDER BY r."name";

-- Verify all migrated users have valid legacy scrypt or Argon2id hash prefix (never exposing hash values)
SELECT
  COUNT(*) AS total_users,
  COUNT(*) FILTER (WHERE "password_hash" LIKE '$legacy-scrypt$%') AS legacy_scrypt_users,
  COUNT(*) FILTER (WHERE "password_hash" LIKE '$argon2id$%') AS argon2id_users,
  COUNT(*) FILTER (WHERE "password_hash" IS NULL) AS pending_invitation_users
FROM "users";

-- Verify 1:1 User <-> Employee link integrity and User <-> UserRole coverage
SELECT
  (SELECT COUNT(*) FROM "users" u WHERE NOT EXISTS (SELECT 1 FROM "employees" e WHERE e."user_id" = u."id")) AS users_without_employee,
  (SELECT COUNT(*) FROM "users" u WHERE NOT EXISTS (SELECT 1 FROM "user_roles" ur WHERE ur."user_id" = u."id")) AS users_without_rbac_role;
