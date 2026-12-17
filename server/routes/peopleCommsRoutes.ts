import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

const RESTRICTED_HR_FIELDS = [
  'designation',
  'department_id',
  'departmentId',
  'employment_type',
  'employmentType',
  'grade',
  'salary',
  'role',
  'employee_code',
  'employeeCode',
  'employment_status',
  'employmentStatus',
  'joining_date',
  'joiningDate',
];

export function createPeopleCommsRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  // =========================================================
  // EMPLOYEE PROFILE & SELF-SERVICE
  // =========================================================

  router.get('/profile', (req, res) => {
    const empId = req.auth!.employeeId!;
    const profile = db.queryOne(
      `SELECT e.*, d.name AS department_name, d.code AS department_code
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       WHERE e.id = ?`,
      [empId],
    );
    res.json({ profile });
  });

  router.put('/profile', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;

    for (const key of RESTRICTED_HR_FIELDS) {
      if (key in (req.body ?? {})) {
        res.status(403).json({
          message: `Security Policy: Official field '${key}' is controlled by HR and cannot be modified by employees.`,
        });
        return;
      }
    }

    const phone = String(req.body?.phone ?? '').trim();
    const personalEmail = String(req.body?.personalEmail ?? '').trim();
    const address = String(req.body?.address ?? '').trim();
    const emergencyContactName = String(req.body?.emergencyContactName ?? '').trim();
    const emergencyContactPhone = String(req.body?.emergencyContactPhone ?? '').trim();
    const emergencyContactRelation = String(req.body?.emergencyContactRelation ?? '').trim();
    const avatarUrl = String(req.body?.avatarUrl ?? '').trim();
    const privacyShowPhone = req.body?.privacyShowPhone ? 1 : 0;
    const privacyShowEmail = req.body?.privacyShowEmail !== undefined ? (req.body.privacyShowEmail ? 1 : 0) : 1;

    db.run(
      `UPDATE employees
       SET phone = ?, personal_email = ?, address = ?,
           emergency_contact_name = ?, emergency_contact_phone = ?, emergency_contact_relation = ?,
           avatar_url = ?, privacy_show_phone = ?, privacy_show_email = ?, updated_at = ?
       WHERE id = ?`,
      [
        phone,
        personalEmail,
        address,
        emergencyContactName,
        emergencyContactPhone,
        emergencyContactRelation,
        avatarUrl,
        privacyShowPhone,
        privacyShowEmail,
        nowIso(),
        empId,
      ],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'PROFILE_SELF_SERVICE_UPDATED',
      entityType: 'employee',
      entityId: empId,
      details: { updatedFields: ['phone', 'personalEmail', 'address', 'emergencyContact', 'privacy'] },
      ipAddress: req.ip,
    });

    res.json({
      profile: db.queryOne(
        `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
        [empId],
      ),
      message: 'Permitted personal and emergency contact details updated.',
    });
  });

  // =========================================================
  // ANNOUNCEMENTS, MESSAGES & PRIVACY-AWARE DIRECTORY
  // =========================================================

  router.get('/announcements', (req, res) => {
    const deptId = req.auth!.departmentId;
    const scopeFilter = String(req.query.scope ?? 'All');

    let clause = '';
    const params: (string | number | null)[] = [deptId];
    if (scopeFilter !== 'All') {
      clause = 'AND a.scope = ?';
      params.push(scopeFilter);
    }

    const announcements = db.queryAll(
      `SELECT a.*, d.name AS department_name
       FROM announcements a
       LEFT JOIN departments d ON d.id = a.department_id
       WHERE (a.scope IN ('Company', 'News', 'Notice') OR a.department_id = ?) ${clause}
       ORDER BY a.is_pinned DESC, a.published_at DESC`,
      params,
    );
    res.json({ announcements });
  });

  router.get('/messages', (req, res) => {
    const empId = req.auth!.employeeId!;
    const messages = db.queryAll(
      `SELECT m.*,
              s.full_name AS sender_name, s.designation AS sender_designation,
              r.full_name AS recipient_name
       FROM messages m
       JOIN employees s ON s.id = m.sender_employee_id
       LEFT JOIN employees r ON r.id = m.recipient_employee_id
       WHERE m.sender_employee_id = ? OR m.recipient_employee_id = ? OR m.channel_name = 'Engineering'
       ORDER BY m.created_at DESC`,
      [empId, empId],
    );

    const recipients = db.queryAll(
      `SELECT e.id, e.full_name, e.designation, d.name AS department_name
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       WHERE e.id != ?
       ORDER BY e.full_name ASC`,
      [empId],
    );

    res.json({ messages, recipients });
  });

  router.post('/messages', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const recipientEmployeeId = req.body?.recipientEmployeeId ? Number(req.body.recipientEmployeeId) : null;
    const channelName = String(req.body?.channelName ?? 'Direct').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const body = String(req.body?.body ?? '').trim();

    if (!subject || !body) {
      res.status(400).json({ message: 'Message subject and body are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO messages (channel_name, sender_employee_id, recipient_employee_id, department_id, subject, body, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [channelName, empId, recipientEmployeeId, auth.departmentId, subject, body, nowIso()],
    );

    res.status(201).json({
      messageRecord: db.queryOne('SELECT * FROM messages WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.patch('/messages/:id/read', (req, res) => {
    const empId = req.auth!.employeeId!;
    const msgId = Number(req.params.id);
    db.run('UPDATE messages SET is_read = 1 WHERE id = ? AND recipient_employee_id = ?', [msgId, empId]);
    res.json({ ok: true });
  });

  router.get('/directory', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const dept = String(req.query.department ?? 'All');

    const rows = db.queryAll<{
      id: number;
      employee_code: string;
      full_name: string;
      designation: string;
      work_email: string;
      phone: string;
      work_location: string;
      reporting_manager_name: string;
      department_name: string;
      privacy_show_phone: number;
      privacy_show_email: number;
    }>(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, e.work_email, e.phone,
              e.work_location, e.reporting_manager_name, d.name AS department_name,
              e.privacy_show_phone, e.privacy_show_email
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       ORDER BY e.full_name ASC`,
    );

    // Strictly omit personal_email, address, dob, emergency contacts, and respect phone/email privacy flags
    const filtered = rows
      .filter((r) => {
        const matchesDept = dept === 'All' || r.department_name === dept;
        const matchesQuery =
          !q ||
          r.full_name.toLowerCase().includes(q) ||
          r.designation.toLowerCase().includes(q) ||
          r.department_name.toLowerCase().includes(q);
        return matchesDept && matchesQuery;
      })
      .map((r) => ({
        id: r.id,
        employeeCode: r.employee_code,
        fullName: r.full_name,
        designation: r.designation,
        departmentName: r.department_name,
        workLocation: r.work_location,
        reportingManagerName: r.reporting_manager_name,
        officialEmail: r.privacy_show_email ? r.work_email : 'Hidden by privacy settings',
        officialPhone: r.privacy_show_phone ? r.phone : 'Private',
      }));

    res.json({ employees: filtered });
  });

  // =========================================================
  // COMPANY DOCUMENTS & KNOWLEDGE CENTER
  // =========================================================

  router.get('/documents', (req, res) => {
    const empId = req.auth!.employeeId!;
    const docs = db.queryAll(
      `SELECT * FROM documents WHERE employee_id = ? OR scope = 'Company' ORDER BY uploaded_at DESC`,
      [empId],
    );
    res.json({ documents: docs });
  });

  const ALLOWED_DOC_EXTENSIONS = /\.(pdf|docx?|xlsx?|csv|png|jpe?g|txt)$/i;

  router.post('/documents', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? 'Certificates').trim();
    const fileName = String(req.body?.fileName ?? '').trim();
    const expiryDate = req.body?.expiryDate ? String(req.body.expiryDate).trim() : null;

    if (!title || !fileName) {
      res.status(400).json({ message: 'Document title and file name are required.' });
      return;
    }

    if (!ALLOWED_DOC_EXTENSIONS.test(fileName)) {
      res.status(400).json({
        message: 'Unsupported file type. Allowed extensions: .pdf, .doc, .docx, .xls, .xlsx, .csv, .png, .jpg, .txt.',
      });
      return;
    }

    const result = db.run(
      `INSERT INTO documents (employee_id, title, category, scope, file_name, version, expiry_date, requires_ack, uploaded_at)
       VALUES (?, ?, ?, 'Personal', ?, '1.0', ?, 0, ?)`,
      [empId, title, category, fileName, expiryDate, nowIso()],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'PERSONAL_DOCUMENT_UPLOADED',
      entityType: 'document',
      entityId: result.lastInsertRowid,
      details: { title, category, fileName },
      ipAddress: req.ip,
    });

    res.status(201).json({
      document: db.queryOne('SELECT * FROM documents WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.post('/documents/:id/acknowledge', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const docId = Number(req.params.id);

    const doc = db.queryOne<{ id: number; title: string; scope: string; employee_id: number | null }>(
      'SELECT id, title, scope, employee_id FROM documents WHERE id = ?',
      [docId],
    );
    if (!doc || (doc.scope === 'Personal' && doc.employee_id !== empId)) {
      res.status(404).json({ message: 'Authorized document not found.' });
      return;
    }

    const ts = nowIso();
    db.run('UPDATE documents SET acknowledged_at = ? WHERE id = ?', [ts, docId]);

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'POLICY_DOCUMENT_ACKNOWLEDGED',
      entityType: 'document',
      entityId: docId,
      details: { title: doc.title },
      ipAddress: req.ip,
    });

    res.json({ document: db.queryOne('SELECT * FROM documents WHERE id = ?', [docId]) });
  });

  router.get('/documents/:id/download', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const docId = Number(req.params.id);

    const doc = db.queryOne<{
      id: number;
      employee_id: number | null;
      title: string;
      category: string;
      scope: string;
      file_name: string;
      version: string;
      uploaded_at: string;
    }>('SELECT * FROM documents WHERE id = ?', [docId]);

    if (!doc || (doc.scope === 'Personal' && doc.employee_id !== empId)) {
      res.status(403).json({ message: 'Forbidden: you are not authorized to access this document.' });
      return;
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'DOCUMENT_DOWNLOADED',
      entityType: 'document',
      entityId: docId,
      details: { title: doc.title, scope: doc.scope },
      ipAddress: req.ip,
    });

    const safeFile = doc.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const summaryText = [
      'BRIGHT GRID GLOBAL — AUTHORIZED DOCUMENT RECORD',
      `Document Title: ${doc.title}`,
      `Category: ${doc.category} (${doc.scope})`,
      `Version: v${doc.version}`,
      `File Reference: ${doc.file_name}`,
      `Uploaded: ${doc.uploaded_at}`,
      `Accessed By: ${auth.fullName} (${auth.employeeCode ?? ''})`,
    ].join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFile}.txt"`);
    res.send(summaryText);
  });

  return router;
}
