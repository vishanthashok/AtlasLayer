'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MavenLogoLockup } from '../../components/Maven/MavenLogo';
import { getFirebaseClientAuth, isFirebaseClientConfigured } from '../../lib/firebase/client';
import styles from './page.module.css';

interface AuthState {
  email: string;
  password: string;
  name: string;
}

type Mode = 'signin' | 'signup';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [form, setForm] = useState<AuthState>({ email: '', password: '', name: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const firebaseConfigured = isFirebaseClientConfigured();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseConfigured = !!(supabaseUrl && supabaseKey);
  const authProvider = firebaseConfigured ? 'firebase' : supabaseConfigured ? 'supabase' : 'none';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (authProvider === 'none') {
      setError('Authentication is not configured. Add Firebase (NEXT_PUBLIC_FIREBASE_*) environment variables.');
      return;
    }

    if (!form.email || !form.password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);
    try {
      if (authProvider === 'firebase') {
        const auth = getFirebaseClientAuth();
        if (!auth) throw new Error('Firebase Auth could not be initialized.');
        const {
          createUserWithEmailAndPassword,
          signInWithEmailAndPassword,
          updateProfile,
        } = await import('firebase/auth');

        if (mode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, form.email, form.password);
          if (form.name.trim()) {
            await updateProfile(cred.user, { displayName: form.name.trim() });
          }
          setSuccess('Account created via Firebase Auth. Redirecting to workspace…');
          router.push('/');
        } else {
          await signInWithEmailAndPassword(auth, form.email, form.password);
          router.push('/');
        }
        return;
      }

      // Preserved Supabase Auth fallback during staged migration
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(supabaseUrl!, supabaseKey!);

      if (mode === 'signup') {
        const { error: signUpError } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: { data: { display_name: form.name } },
        });
        if (signUpError) { setError(signUpError.message); return; }
        setSuccess('Account created. Check your email to confirm, then sign in.');
        setMode('signin');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });
        if (signInError) { setError(signInError.message); return; }
        router.push('/');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logoWrap}>
          <MavenLogoLockup height={34} />
        </div>
        <div className={styles.productName}>
          {authProvider === 'firebase'
            ? 'Workspace Sign In · Firebase Auth'
            : authProvider === 'supabase'
              ? 'Workspace Sign In · Legacy Auth'
              : 'Workspace Sign In'}
        </div>

        <div className={styles.modeTabs}>
          <button
            className={`${styles.modeTab} ${mode === 'signin' ? styles.modeTabActive : ''}`}
            onClick={() => { setMode('signin'); setError(null); }}
            type="button"
          >
            Sign In
          </button>
          <button
            className={`${styles.modeTab} ${mode === 'signup' ? styles.modeTabActive : ''}`}
            onClick={() => { setMode('signup'); setError(null); }}
            type="button"
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          {mode === 'signup' && (
            <div className={styles.field}>
              <label className={styles.label}>Full Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Analyst name"
                className={styles.input}
                autoComplete="name"
              />
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="analyst@organization.com"
              className={styles.input}
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Password</label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={mode === 'signup' ? 'Minimum 8 characters' : '••••••••'}
              className={styles.input}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
            />
          </div>

          {error && <div className={styles.errorMsg}>{error}</div>}
          {success && <div className={styles.successMsg}>{success}</div>}

          {authProvider === 'none' && (
            <div className={styles.warningMsg}>
              Authentication is disabled until Firebase credentials (<code>NEXT_PUBLIC_FIREBASE_API_KEY</code>,{' '}
              <code>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>, <code>NEXT_PUBLIC_FIREBASE_PROJECT_ID</code>) are configured.
              You can still explore all public geospatial layers and live feeds without signing in.
            </div>
          )}

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading || authProvider === 'none'}
          >
            {loading ? 'Signing in…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className={styles.footer}>
          <Link href="/" className={styles.backLink}>← Map Workspace</Link>
          <Link href="/" className={styles.guestLink}>Continue without sign-in →</Link>
        </div>
      </div>

      <div className={styles.pageFooter}>
        AtlasLayer · Geospatial Intelligence Platform
      </div>
    </div>
  );
}
