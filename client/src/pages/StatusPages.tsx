import { ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { roleHomePath, useAuth } from '../context/AuthContext';
import { Button, Card } from '../components/ui/Primitives';

export function UnauthorizedPage() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <Card className="max-w-md text-center p-8">
        <ShieldX className="mx-auto h-12 w-12 text-accent-deep" />
        <h1 className="mt-4 text-2xl font-extrabold text-ink">Access Restricted</h1>
        <p className="mt-2 text-sm text-ink-muted">
          You don&apos;t have permission to view this page with your current account role.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to={user ? roleHomePath(user.role) : '/'}>
            <Button>Go to Dashboard</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <Card className="max-w-md text-center p-8">
        <p className="text-5xl font-extrabold text-farm-green">404</p>
        <h1 className="mt-2 text-xl font-bold text-ink">Page not found</h1>
        <p className="mt-1 text-sm text-ink-muted">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Return Home</Button>
        </Link>
      </Card>
    </div>
  );
}
