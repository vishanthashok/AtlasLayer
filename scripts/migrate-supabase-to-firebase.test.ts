import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeRecordsChecksum, deriveDocumentId, TABLES_TO_MIGRATE } from './migrate-supabase-to-firebase';

describe('firebase migration & security rules verification', () => {
  it('computes deterministic SHA-256 checksums for backup validation', () => {
    const rows = [{ iso_code: 'US', name: 'United States' }];
    const h1 = computeRecordsChecksum(rows);
    const h2 = computeRecordsChecksum(rows);
    const h3 = computeRecordsChecksum([{ iso_code: 'UA', name: 'Ukraine' }]);

    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('derives stable Firestore document IDs across tables', () => {
    expect(deriveDocumentId('countries', { iso_code: 'ua' }, 0)).toBe('UA');
    expect(deriveDocumentId('news_articles', { id: 'art-123' }, 1)).toBe('art-123');
    expect(deriveDocumentId('social_signals', {}, 7)).toBe('social_signals_7');
    expect(TABLES_TO_MIGRATE).toContain('conflict_risk_scores');
  });

  it('enforces least-privilege Firestore and Storage security rules', async () => {
    const firestoreRules = await fs.readFile(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const storageRules = await fs.readFile(path.resolve(process.cwd(), 'storage.rules'), 'utf8');

    // User-owned workspaces require auth & ownership
    expect(firestoreRules).toContain('match /users/{uid}');
    expect(firestoreRules).toContain('request.auth.uid == uid');
    // Public intelligence tables disallow client writes
    expect(firestoreRules).toContain('match /conflict_risk_scores/{docId}');
    expect(firestoreRules).toContain('allow write: if false;');
    // Default deny catch-all
    expect(firestoreRules).toContain('match /{document=**}');
    // Storage rules restrict user paths & file sizes
    expect(storageRules).toContain('request.auth.uid == uid');
    expect(storageRules).toContain('request.resource.size < 15 * 1024 * 1024');
  });
});
