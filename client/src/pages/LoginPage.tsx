import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { ApiClientError } from '../api/client';
import { roleHomePath, useAuth } from '../context/AuthContext';
import { Button, Card, Field, Input } from '../components/ui/Primitives';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      const next = searchParams.get('next');
      if (next && next.startsWith('/')) {
        navigate(next, { replace: true });
      } else {
        navigate(roleHomePath(user.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-farm-green text-white shadow-sm">
          <Sprout className="h-6 w-6" />
        </div>
        <div>
          <p className="text-xl font-extrabold text-farm-green-dark">FARM2NEAR</p>
          <p className="text-xs text-ink-muted">Fresh From Nearby Farms. Directly To You.</p>
        </div>
      </Link>

      <Card className="w-full max-w-md p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold text-ink">Welcome back</h1>
        <p className="mt-1 text-sm text-ink-muted">Sign in to your FARM2NEAR account.</p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Field label="Email address">
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>

          <Field label="Password">
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </Field>

          <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
            Sign In
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          New to FARM2NEAR?{' '}
          <Link to="/register" className="font-semibold text-farm-green-dark hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
