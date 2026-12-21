import { useState, type ReactNode } from 'react';
import { LogOut, Menu, MapPin, Sprout, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth, roleHomePath } from '../../context/AuthContext';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Primitives';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { to: '/', label: 'Home', end: true },
    { to: '/marketplace', label: 'Marketplace' },
    { to: '/farmers', label: 'Farmers' },
    { to: '/how-it-works', label: 'How It Works' },
    { to: '/about', label: 'About' },
    { to: '/contact', label: 'Contact' },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <header className="sticky top-0 z-30 border-b border-border-soft bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-farm-green text-white shadow-sm">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold tracking-tight text-farm-green-dark">
                {t('brand.name')}
              </p>
              <p className="hidden truncate text-[11px] font-medium text-ink-muted sm:block">
                {t('brand.tagline')}
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-farm-green-light text-farm-green-dark font-semibold'
                      : 'text-ink-muted hover:bg-cream hover:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <span className="inline-flex items-center gap-1 rounded-full border border-border-soft bg-cream px-2.5 py-1 text-xs font-semibold text-ink">
              <MapPin className="h-3.5 w-3.5 text-accent-deep" aria-hidden="true" />
              Chennai
            </span>
            <LanguageSwitcher />
            {user ? (
              <>
                <Link to={roleHomePath(user.role)}>
                  <Button size="sm" variant="primary">
                    Dashboard
                  </Button>
                </Link>
                <Button size="sm" variant="ghost" onClick={handleLogout} title="Sign out">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button size="sm" variant="outline">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm" variant="primary">
                    Join Free
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-xl p-2 text-ink hover:bg-cream md:hidden"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-border-soft bg-surface px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'rounded-xl px-3 py-2 text-sm font-medium',
                      isActive ? 'bg-farm-green-light text-farm-green-dark' : 'text-ink-muted',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border-soft pt-3">
                <LanguageSwitcher />
                {user ? (
                  <Link to={roleHomePath(user.role)} onClick={() => setMenuOpen(false)}>
                    <Button size="sm">Dashboard</Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMenuOpen(false)}>
                      <Button size="sm" variant="outline">
                        Sign In
                      </Button>
                    </Link>
                    <Link to="/register" onClick={() => setMenuOpen(false)}>
                      <Button size="sm">Join Free</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>

      <footer className="border-t border-border-soft bg-surface">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-farm-green text-white">
                <Sprout className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="font-extrabold text-farm-green-dark">{t('brand.name')}</span>
            </div>
            <p className="text-sm text-ink-muted">{t('brand.tagline')}</p>
            <p className="text-xs text-ink-muted">Hyperlocal agricultural marketplace — Chennai, Tamil Nadu.</p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-bold text-ink">Marketplace</p>
            <ul className="space-y-1.5 text-ink-muted">
              <li><Link to="/marketplace" className="hover:text-farm-green-dark">Browse Produce</Link></li>
              <li><Link to="/farmers" className="hover:text-farm-green-dark">Nearby Farmers</Link></li>
              <li><Link to="/how-it-works" className="hover:text-farm-green-dark">How It Works</Link></li>
            </ul>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-bold text-ink">Join Platform</p>
            <ul className="space-y-1.5 text-ink-muted">
              <li><Link to="/register?role=FARMER" className="hover:text-farm-green-dark">Join as Farmer</Link></li>
              <li><Link to="/register?role=WHOLESALER" className="hover:text-farm-green-dark">Join as Wholesaler</Link></li>
              <li><Link to="/register?role=CONSUMER" className="hover:text-farm-green-dark">Shop Fresh Produce</Link></li>
            </ul>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-bold text-ink">Support</p>
            <ul className="space-y-1.5 text-ink-muted">
              <li><Link to="/about" className="hover:text-farm-green-dark">About Us</Link></li>
              <li><Link to="/contact" className="hover:text-farm-green-dark">Contact Us</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border-soft py-4 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} FARM2NEAR. Direct farm-to-buyer hyperlocal marketplace.
        </div>
      </footer>
    </div>
  );
}
