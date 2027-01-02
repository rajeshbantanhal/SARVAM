'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '../../lib/supabase';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyRecoverySession() {
      try {
        const { data, error } = await createClient().auth.getUser();
        if (!active) return;

        if (error || !data.user) {
          router.replace('/login');
          return;
        }

        setReady(true);
      } catch (error) {
        console.error('Password reset session verification failed:', error);
        if (active) router.replace('/login');
      }
    }

    void verifyRecoverySession();
    return () => {
      active = false;
    };
  }, [router]);

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (password.length < 8) {
      setMessage('Use at least 8 characters for your new password.');
      return;
    }

    if (password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      router.replace('/');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to update your password. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  if (!ready) {
    return <main className="auth-page">Checking your login...</main>;
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">SARVAM ACCOUNT</p>
        <h1>Choose a new password</h1>
        <form onSubmit={updatePassword}>
          <label htmlFor="password">New password</label>
          <div className="password-control">
            <input
              id="password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              className="password-toggle"
              type="button"
              aria-pressed={showPasswords}
              onClick={() => setShowPasswords((shown) => !shown)}
            >
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>
          <label htmlFor="confirmation">Confirm password</label>
          <div className="password-control">
            <input
              id="confirmation"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
            <button
              className="password-toggle"
              type="button"
              aria-pressed={showPasswords}
              onClick={() => setShowPasswords((shown) => !shown)}
            >
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>
          <button disabled={loading} type="submit">
            {loading ? 'Updating…' : 'Update password'}
          </button>
        </form>
        {message && <p role="alert">{message}</p>}
      </section>
    </main>
  );
}
