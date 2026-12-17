import express, { type Express } from 'express';
import type { AppDatabase } from './db/database';
import { createAuthRoutes } from './routes/authRoutes';
import { createDashboardRoutes } from './routes/dashboardRoutes';
import { createAttendanceRoutes } from './routes/attendanceRoutes';
import { createWorkRoutes } from './routes/workRoutes';
import { createLeaveCalendarRoutes } from './routes/leaveCalendarRoutes';
import { createFinanceServicesRoutes } from './routes/financeServicesRoutes';
import { createPeopleCommsRoutes } from './routes/peopleCommsRoutes';
import { createGrowthSupportRoutes } from './routes/growthSupportRoutes';
import { createTeamLeaderRoutes } from './routes/teamLeaderRoutes';
import { createManagerRoutes } from './routes/managerRoutes';
import { createHrRoutes } from './routes/hrRoutes';
import { createFinanceRoutes as createCorpFinanceRoutes } from './routes/financeRoutes';
import { createPdoRoutes } from './routes/pdoRoutes';
import { createCeoRoutes } from './routes/ceoRoutes';

export function createExpressApp(db: AppDatabase): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Bright Grid Global Enterprise API' });
  });

  app.use('/api/auth', createAuthRoutes(db));
  app.use('/api/employee', createDashboardRoutes(db));
  app.use('/api/employee/attendance', createAttendanceRoutes(db));
  app.use('/api/employee', createWorkRoutes(db));
  app.use('/api/employee', createLeaveCalendarRoutes(db));
  app.use('/api/employee', createFinanceServicesRoutes(db));
  app.use('/api/employee', createPeopleCommsRoutes(db));
  app.use('/api/employee', createGrowthSupportRoutes(db));
  app.use('/api/team-leader', createTeamLeaderRoutes(db));
  app.use('/api/manager', createManagerRoutes(db));
  app.use('/api/hr', createHrRoutes(db));
  app.use('/api/finance', createCorpFinanceRoutes(db));
  app.use('/api/pdo', createPdoRoutes(db));
  app.use('/api/ceo', createCeoRoutes(db));

  // Global error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({ message: 'Internal server error. Please contact Bright Grid Global IT Support.' });
  });

  return app;
}
