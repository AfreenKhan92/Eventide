import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { AuthShell } from '../components/AuthShell';
import { Icon } from '../components/Icons';
import { PasswordField } from '../components/PasswordField';
import { useAuth } from '../context/AuthContext';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordScore(password) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(4, score);
}

const strengthMeta = [
  { label: 'Too short', bar: 'bg-coral-400', text: 'text-coral-300' },
  { label: 'Weak', bar: 'bg-coral-400', text: 'text-coral-300' },
  { label: 'Fair', bar: 'bg-amber-400', text: 'text-amber-300' },
  { label: 'Good', bar: 'bg-aqua-400', text: 'text-aqua-300' },
  { label: 'Strong', bar: 'bg-lime-400', text: 'text-lime-300' },
];

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from || '/events';
  const score = useMemo(() => passwordScore(form.password), [form.password]);
  const meta = strengthMeta[form.password ? score : 0];
  const confirmMismatch = form.confirm.length > 0 && form.confirm !== form.password;

  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (submitting) return;

    setError(null);
    const email = form.email.trim();
    const name = form.name.trim();

    if (name && name.length < 2) {
      setError('Name must be at least 2 characters, or leave it blank.');
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (new TextEncoder().encode(form.password).length > 72) {
      setError('Password must be at most 72 bytes.');
      return;
    }
    if (form.confirm !== form.password) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ email, password: form.password, ...(name ? { name } : {}) });
      navigate(from, { replace: true });
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      kicker="Create your account"
      title="Join Eventide"
      subtitle="One account for discovering events, reserving seats and managing bookings."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-lime-300 transition hover:text-lime-200"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div
            className="flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/10 p-3 text-sm text-coral-300"
            role="alert"
          >
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <label htmlFor="register-name" className="block">
          <span className="label">
            Full name <span className="normal-case tracking-normal text-mist-500">(optional)</span>
          </span>
          <input
            id="register-name"
            type="text"
            name="name"
            value={form.name}
            onChange={(event) => set({ name: event.target.value })}
            autoComplete="name"
            placeholder="Ada Lovelace"
            maxLength={80}
            autoFocus
            disabled={submitting}
            className="input"
          />
        </label>

        <label htmlFor="register-email" className="block">
          <span className="label">Email address</span>
          <input
            id="register-email"
            type="email"
            name="email"
            value={form.email}
            onChange={(event) => set({ email: event.target.value })}
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            disabled={submitting}
            className="input"
          />
        </label>

        <div>
          <PasswordField
            id="register-password"
            value={form.password}
            onChange={(value) => set({ password: value })}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            disabled={submitting}
          />
          {form.password && (
            <div className="mt-2">
              <div className="flex gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      index < score ? meta.bar : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <p className={`mt-1.5 text-xs font-medium ${meta.text}`}>
                Password strength: {meta.label}
              </p>
            </div>
          )}
        </div>

        <div>
          <PasswordField
            id="register-confirm"
            label="Confirm password"
            value={form.confirm}
            onChange={(value) => set({ confirm: value })}
            autoComplete="new-password"
            placeholder="Repeat your password"
            disabled={submitting}
          />
          {confirmMismatch && (
            <p className="mt-1.5 text-xs font-medium text-coral-300">Passwords do not match yet.</p>
          )}
        </div>

        <button type="submit" className="btn-primary h-12 w-full" disabled={submitting}>
          {submitting ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" />
          ) : (
            <Icon name="sparkles" className="h-4 w-4" />
          )}
          {submitting ? 'Creating account…' : 'Create account'}
        </button>

        <p className="flex items-start gap-2 pt-1 text-xs leading-5 text-mist-500">
          <Icon name="shield" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-400/70" />
          Public sign-ups receive a standard member role. Admin access is provisioned separately.
        </p>
      </form>
    </AuthShell>
  );
}
