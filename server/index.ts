import path from 'node:path';
import { AppDatabase } from './db/database';
import { seedDatabaseIfEmpty } from './db/seed';
import { seedTeamLeaderDataIfMissing } from './db/seedTeamLeader';
import { seedManagerDataIfMissing } from './db/seedManager';
import { seedHrDataIfMissing } from './db/seedHr';
import { seedFinanceDataIfMissing } from './db/seedFinance';
import { seedPdoDataIfMissing } from './db/seedPdo';
import { seedCeoDataIfMissing } from './db/seedCeo';
import { createExpressApp } from './app';

const PORT = Number(process.env.PORT ?? 4000);
const DB_PATH = path.resolve(process.cwd(), 'server', 'data', 'brightgrid.sqlite');

async function bootstrap() {
  const db = await AppDatabase.open(DB_PATH);
  seedDatabaseIfEmpty(db);
  seedTeamLeaderDataIfMissing(db);
  seedManagerDataIfMissing(db);
  seedHrDataIfMissing(db);
  seedFinanceDataIfMissing(db);
  seedPdoDataIfMissing(db);
  seedCeoDataIfMissing(db);

  const app = createExpressApp(db);
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`[Bright Grid Global API] Listening on http://127.0.0.1:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Bright Grid Global API] Failed to start:', err);
  process.exit(1);
});
