/**
 * Supabase → Firebase migration, backup, validation, and rollback utility.
 *
 * Preserves Supabase untouched until Firebase verification passes.
 *
 * Usage:
 *   npx tsx scripts/migrate-supabase-to-firebase.ts --backup
 *   npx tsx scripts/migrate-supabase-to-firebase.ts --migrate [--dry-run]
 *   npx tsx scripts/migrate-supabase-to-firebase.ts --validate
 *   npx tsx scripts/migrate-supabase-to-firebase.ts --rollback --run-id=<id>
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getFirestoreAdmin, getFirebaseAuthAdmin } from '../src/lib/firebase/admin';

export const TABLES_TO_MIGRATE = [
  'countries',
  'travel_advisories',
  'news_articles',
  'social_signals',
  'conflict_risk_scores',
] as const;

export type MigratedTable = (typeof TABLES_TO_MIGRATE)[number];

export interface TableBackupSummary {
  table: MigratedTable;
  rowCount: number;
  sha256: string;
}

export interface BackupManifest {
  runId: string;
  createdAt: string;
  source: 'supabase';
  tables: TableBackupSummary[];
  userCount: number;
}

export function computeRecordsChecksum(rows: unknown[]): string {
  const hash = crypto.createHash('sha256');
  hash.update(JSON.stringify(rows));
  return hash.digest('hex');
}

export function deriveDocumentId(table: MigratedTable, row: Record<string, unknown>, index: number): string {
  if (table === 'countries' && typeof row.iso_code === 'string') {
    return row.iso_code.toUpperCase();
  }
  if (typeof row.id === 'string' || typeof row.id === 'number') {
    return String(row.id);
  }
  return `${table}_${index}`;
}

function getSupabaseClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are required.');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function fetchAllRows(supabase: SupabaseClient, table: MigratedTable): Promise<Record<string, unknown>[]> {
  const pageSize = 1000;
  const all: Record<string, unknown>[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed reading Supabase table "${table}": ${error.message}`);
    }
    const batch = (data ?? []) as Record<string, unknown>[];
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

async function runBackup(backupDir: string): Promise<BackupManifest> {
  const supabase = getSupabaseClient();
  const runId = `mig_${Date.now()}`;
  const runDir = path.join(backupDir, runId);
  await fs.mkdir(runDir, { recursive: true });

  const tables: TableBackupSummary[] = [];

  for (const table of TABLES_TO_MIGRATE) {
    const rows = await fetchAllRows(supabase, table);
    const sha256 = computeRecordsChecksum(rows);
    await fs.writeFile(path.join(runDir, `${table}.json`), JSON.stringify(rows, null, 2), 'utf8');
    tables.push({ table, rowCount: rows.length, sha256 });
    console.log(`[backup] ${table}: ${rows.length} rows (${sha256.slice(0, 12)})`);
  }

  // Export Supabase Auth users (metadata only; passwords require password-reset email on cutover)
  let userCount = 0;
  try {
    const { data } = await supabase.auth.admin.listUsers({ perPage: 1000 });
    const users = (data?.users ?? []).map((u) => ({
      uid: u.id,
      email: u.email,
      displayName: (u.user_metadata?.display_name as string | undefined) ?? undefined,
      emailVerified: Boolean(u.email_confirmed_at),
      createdAt: u.created_at,
    }));
    userCount = users.length;
    await fs.writeFile(path.join(runDir, 'users.json'), JSON.stringify(users, null, 2), 'utf8');
    console.log(`[backup] users: ${userCount} accounts`);
  } catch (err) {
    console.warn('[backup] Could not list Supabase Auth users:', err instanceof Error ? err.message : err);
  }

  const manifest: BackupManifest = {
    runId,
    createdAt: new Date().toISOString(),
    source: 'supabase',
    tables,
    userCount,
  };
  await fs.writeFile(path.join(runDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`[backup] Saved snapshot to ${runDir}`);
  return manifest;
}

async function runMigrate(backupDir: string, dryRun: boolean): Promise<void> {
  const db = getFirestoreAdmin();
  const auth = getFirebaseAuthAdmin();
  if (!db) {
    throw new Error('Firebase Admin is not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY.');
  }

  const entries = await fs.readdir(backupDir).catch(() => []);
  const latest = entries.filter((e) => e.startsWith('mig_')).sort().pop();
  if (!latest) {
    throw new Error(`No backup snapshots found in ${backupDir}. Run --backup first.`);
  }

  const runDir = path.join(backupDir, latest);
  const manifest = JSON.parse(await fs.readFile(path.join(runDir, 'manifest.json'), 'utf8')) as BackupManifest;
  console.log(`[migrate] Using snapshot ${manifest.runId} (dryRun=${dryRun})`);

  for (const summary of manifest.tables) {
    const rows = JSON.parse(
      await fs.readFile(path.join(runDir, `${summary.table}.json`), 'utf8')
    ) as Record<string, unknown>[];

    if (dryRun) {
      console.log(`[migrate:dry-run] Would write ${rows.length} docs to Firestore "${summary.table}"`);
      continue;
    }

    const chunkSize = 400;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const batch = db.batch();
      const slice = rows.slice(i, i + chunkSize);
      slice.forEach((row, offset) => {
        const docId = deriveDocumentId(summary.table, row, i + offset);
        const ref = db.collection(summary.table).doc(docId);
        batch.set(ref, { ...row, _migratedRunId: manifest.runId }, { merge: true });
      });
      await batch.commit();
    }
    console.log(`[migrate] Wrote ${rows.length} docs to Firestore "${summary.table}"`);
  }

  if (auth && !dryRun) {
    const usersPath = path.join(runDir, 'users.json');
    const usersRaw = await fs.readFile(usersPath, 'utf8').catch(() => '[]');
    const users = JSON.parse(usersRaw) as Array<{
      uid: string;
      email?: string;
      displayName?: string;
      emailVerified?: boolean;
    }>;

    for (const u of users) {
      if (!u.email) continue;
      try {
        await auth.getUser(u.uid);
      } catch {
        await auth.createUser({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
          emailVerified: u.emailVerified,
        });
      }
    }
    console.log(`[migrate] Synchronized ${users.length} Firebase Auth user records`);
  }

  if (!dryRun) {
    await db.collection('migration_audit').doc(manifest.runId).set({
      ...manifest,
      migratedAt: new Date().toISOString(),
      status: 'migrated_pending_validation',
    });
  }
}

async function runValidate(backupDir: string): Promise<void> {
  const db = getFirestoreAdmin();
  if (!db) throw new Error('Firebase Admin is not configured.');

  const entries = await fs.readdir(backupDir).catch(() => []);
  const latest = entries.filter((e) => e.startsWith('mig_')).sort().pop();
  if (!latest) throw new Error(`No backup snapshots found in ${backupDir}`);

  const manifest = JSON.parse(
    await fs.readFile(path.join(backupDir, latest, 'manifest.json'), 'utf8')
  ) as BackupManifest;

  let allPassed = true;
  for (const summary of manifest.tables) {
    const snap = await db.collection(summary.table).count().get();
    const actual = snap.data().count;
    const ok = actual >= summary.rowCount;
    if (!ok) allPassed = false;
    console.log(`[validate] ${summary.table}: expected >= ${summary.rowCount}, found ${actual} -> ${ok ? 'PASS' : 'FAIL'}`);
  }

  await db.collection('migration_audit').doc(manifest.runId).set(
    {
      validatedAt: new Date().toISOString(),
      status: allPassed ? 'verified' : 'validation_failed',
    },
    { merge: true }
  );

  if (!allPassed) {
    throw new Error('Validation failed: Firestore counts do not match Supabase snapshot. Keep Supabase active and investigate or run --rollback.');
  }
  console.log('[validate] All collections verified. Safe to switch traffic to Firebase.');
}

async function runRollback(runId: string): Promise<void> {
  const db = getFirestoreAdmin();
  if (!db) throw new Error('Firebase Admin is not configured.');

  for (const table of TABLES_TO_MIGRATE) {
    const snap = await db.collection(table).where('_migratedRunId', '==', runId).get();
    const chunkSize = 400;
    for (let i = 0; i < snap.docs.length; i += chunkSize) {
      const batch = db.batch();
      for (const doc of snap.docs.slice(i, i + chunkSize)) {
        batch.delete(doc.ref);
      }
      await batch.commit();
    }
    console.log(`[rollback] Removed ${snap.docs.length} docs from "${table}" for run ${runId}`);
  }

  await db.collection('migration_audit').doc(runId).set(
    { rolledBackAt: new Date().toISOString(), status: 'rolled_back' },
    { merge: true }
  );
  console.log('[rollback] Rollback complete. Supabase remains untouched as primary store.');
}

async function main() {
  const args = process.argv.slice(2);
  const backupDir = path.resolve(process.cwd(), '.migration-backups');
  const dryRun = args.includes('--dry-run');

  if (args.includes('--backup')) {
    await runBackup(backupDir);
    return;
  }
  if (args.includes('--migrate')) {
    await runMigrate(backupDir, dryRun);
    return;
  }
  if (args.includes('--validate')) {
    await runValidate(backupDir);
    return;
  }
  if (args.includes('--rollback')) {
    const runArg = args.find((a) => a.startsWith('--run-id='));
    if (!runArg) throw new Error('Pass --run-id=<mig_...> to rollback a migration run.');
    await runRollback(runArg.split('=')[1]);
    return;
  }

  console.log('Usage: tsx scripts/migrate-supabase-to-firebase.ts [--backup | --migrate [--dry-run] | --validate | --rollback --run-id=<id>]');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[migration error]', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
