import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { AuthShell } from '../components/AuthShell';
import { Icon } from '../components/Icons';
import { PasswordField } from '../components/PasswordField';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from || '/events';
  const returning = Boolean(location.state?.from);

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) return;

    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password to continue.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      kicker="Welcome back"
      title="Sign in to Eventide"
      subtitle="Your seats, bookings and event studio are waiting."
      footer={
        <>
          New to Eventide?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-semibold text-lime-300 transition hover:text-lime-200"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {returning && !error && (
          <div className="flex items-start gap-2 rounded-xl border border-aqua-400/25 bg-aqua-400/10 p-3 text-sm text-aqua-300">
            <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0" />
            Sign in to continue to the page you requested.
          </div>
        )}

        {error && (
          <div
            className="flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300"
            role="alert"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <label htmlFor="login-email" className="block">
          <span className="label">Email address</span>
          <input
            id="login-email"
            type="email"
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            autoFocus
            disabled={submitting}
            className="input"
          />
        </label>

        <PasswordField
          id="login-password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          disabled={submitting}
        />

        <button type="submit" className="btn-primary h-12 w-full" disabled={submitting}>
          {submitting ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" />
          ) : (
            <Icon name="logout" className="h-4 w-4 rotate-180" />
          )}
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="flex items-start gap-2 pt-1 text-xs leading-5 text-mist-500">
          <Icon name="shield" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-400/70" />
          Credentials are hashed with bcrypt and sign-in attempts are rate limited.
        </p>
      </form>
    </AuthShell>
  );
}
