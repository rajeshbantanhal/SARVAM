
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '../../lib/supabase';

export default function LoginPage() {
  const router = useRouter();

  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [loading, setLoading] = useState(false);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [message, setMessage] = useState('');

  async function handleAuth() {
    setMessage('');

    if (!email || !password) {
      setMessage('Please enter your email and password.');
      return;
    }

    if (isSignup && !name.trim()) {
      setMessage('Please enter your name.');
      return;
    }

    if (password.length < 8) {
      setMessage('Password must contain at least 8 characters.');
      return;
    }

    if (isSignup && password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              name: name.trim(),
              phone: phone.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          router.replace('/');
          router.refresh();
        } else {
          setCanResendConfirmation(true);
          setMessage(
            'Check your inbox and spam folder. Supabase default email can only reach addresses on your Supabase team; use custom SMTP for other addresses.'
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        router.replace('/');
        router.refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    setLoading(true);
    setMessage('');

    try {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      setMessage(
        'The resend request was accepted, but delivery is not confirmed. Supabase default email only reaches addresses on your Supabase team; use custom SMTP for other addresses.'
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to resend the email. Please try again later.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
    }}>
      <section style={{
        width: '100%',
        maxWidth: '420px',
        padding: '32px',
        borderRadius: '18px',
        background: '#191f2b',
        border: '1px solid #30394a',
      }}>
        <p className="eyebrow">SARVAM</p>

        <h1>{isSignup ? 'Create your account' : 'Welcome back'}</h1>

        <p className="muted">
          {isSignup
            ? 'Start managing your everyday life in one place.'
            : 'Sign in to your everyday life ecosystem.'}
        </p>

        <form
          style={{ marginTop: '28px' }}
          onSubmit={(event) => {
            event.preventDefault();
            void handleAuth();
          }}
        >
          {isSignup && (
            <>
              <label htmlFor="name">Full name</label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                maxLength={100}
                required
                placeholder="Enter your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '13px',
                  marginTop: '8px',
                  marginBottom: '18px',
                  borderRadius: '8px',
                  border: '1px solid #465166',
                  background: '#101622',
                  color: 'white',
                }}
              />

              <label htmlFor="phone">Phone number (optional)</label>
              <input
                id="phone"
                type="tel"
                autoComplete="tel"
                maxLength={30}
                placeholder="Enter your phone number"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '13px',
                  marginTop: '8px',
                  marginBottom: '18px',
                  borderRadius: '8px',
                  border: '1px solid #465166',
                  background: '#101622',
                  color: 'white',
                }}
              />
            </>
          )}
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              display: 'block',
              width: '100%',
              padding: '13px',
              marginTop: '8px',
              marginBottom: '18px',
              borderRadius: '8px',
              border: '1px solid #465166',
              background: '#101622',
              color: 'white',
            }}
          />
          <label htmlFor="password">Password</label>
          <div className="password-control password-control-login">
            <input
              id="password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={8}
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                display: 'block',
                width: '100%',
                padding: '13px',
                borderRadius: '8px',
                border: '1px solid #465166',
                background: '#101622',
                color: 'white',
              }}
            />
            <button
              type="button"
              className="password-toggle"
              aria-pressed={showPasswords}
              onClick={() => setShowPasswords((shown) => !shown)}
            >
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>

          {isSignup && (
            <>
              <label htmlFor="confirmation">Confirm password</label>
              <div className="password-control password-control-login">
                <input
                  id="confirmation"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  placeholder="Enter your password again"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPasswords}
                  onClick={() => setShowPasswords((shown) => !shown)}
                >
                  {showPasswords ? 'Hide' : 'Show'}
                </button>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '14px',
              border: 'none',
              borderRadius: '8px',
              background: '#35c6b0',
              color: '#071512',
              fontWeight: 'bold',
              cursor: 'pointer',
            }}
          >
            {loading
              ? 'Please wait...'
              : isSignup
                ? 'Create Account'
                : 'Sign In'}
          </button>

          {!isSignup && (
            <p className="auth-link">
              <Link href="/forgot-password">Forgot your password?</Link>
            </p>
          )}

          {canResendConfirmation && (
            <button
              className="button-secondary"
              type="button"
              disabled={loading || !email.trim()}
              onClick={() => void resendConfirmation()}
            >
              {loading ? 'Sending…' : 'Resend confirmation email'}
            </button>
          )}

          {message && (
            <p style={{ marginTop: '18px', color: '#35c6b0' }}>
              {message}
            </p>
          )}

          <p style={{ marginTop: '24px', textAlign: 'center' }}>
            {isSignup
              ? 'Already have an account? '
              : "Don't have an account? "}

            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setCanResendConfirmation(false);
                setMessage('');
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#35c6b0',
                cursor: 'pointer',
              }}
            >
              {isSignup ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
