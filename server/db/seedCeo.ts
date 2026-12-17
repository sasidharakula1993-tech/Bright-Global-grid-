import type { AppDatabase } from './database';
import { nowIso } from '../utils/crypto';

/**
 * Non-destructive incremental seed for the CEO Executive Command Center.
 */
export function seedCeoDataIfMissing(db: AppDatabase): void {
  const existing = db.queryOne<{ id: number }>('SELECT id FROM ceo_strategic_goals LIMIT 1');
  if (existing) {
    return;
  }

  const ts = nowIso();
  const ceoEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EXEC-0001'");

  db.transaction(() => {
    db.run(
      `INSERT INTO ceo_strategic_goals (goal_code, title, pillar, owner_name, target_value, current_value, unit, target_quarter, status, created_at, updated_at)
       VALUES ('OBJ-2026-01', 'Enterprise Zero-Trust Platform Compliance', 'Security & Governance', 'Robert Miller', 100, 82, '%', 'Q4 2026', 'On Track', ?, ?)`,
      [ts, ts],
      false,
    );
    db.run(
      `INSERT INTO ceo_strategic_goals (goal_code, title, pillar, owner_name, target_value, current_value, unit, target_quarter, status, created_at, updated_at)
       VALUES ('OBJ-2026-02', 'Q4 Annualized Enterprise Revenue Target ($500k+)', 'Revenue & Growth', 'Olivia Grant', 500000, 476600, 'USD', 'Q4 2026', 'On Track', ?, ?)`,
      [ts, ts],
      false,
    );
    db.run(
      `INSERT INTO ceo_strategic_goals (goal_code, title, pillar, owner_name, target_value, current_value, unit, target_quarter, status, created_at, updated_at)
       VALUES ('OBJ-2026-03', 'Cross-Department Delivery SLA >= 94%', 'Operational Excellence', 'Nathaniel Cole', 94, 88, '%', 'Q1 2027', 'Needs Attention', ?, ?)`,
      [ts, ts],
      false,
    );

    if (ceoEmp) {
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'Executive Approval', 'Items Awaiting Executive Sign-Off', 'Pending project proposals, resource requests, or escalations are ready in Approvals.', 'approvals', 0, ?)`,
        [ceoEmp.id, ts],
        false,
      );
      db.run(
        `INSERT OR IGNORE INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
         VALUES (?, 1, 1, 0, 1, 1)`,
        [ceoEmp.id],
        false,
      );
    }
  });
}
