'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '../../lib/supabase';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function sendResetLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
      });

      if (error) throw error;
      setMessage('If an account exists for this email, a reset link has been sent.');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to send the reset link. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">SARVAM ACCOUNT</p>
        <h1>Reset your password</h1>
        <p className="muted">We will email you a secure password reset link.</p>
        <form onSubmit={sendResetLink}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button disabled={loading} type="submit">
            {loading ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        <Link href="/login">Back to sign in</Link>
      </section>
    </main>
  );
}
