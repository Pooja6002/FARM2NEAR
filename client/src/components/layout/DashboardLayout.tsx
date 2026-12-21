import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Tags,
  Compass,
  Handshake,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Scale,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Store,
  UserCheck,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import type { Role } from '@farm2near/shared';
import { useAuth } from '../../context/AuthContext';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { Badge } from '../ui/Primitives';
import { cn } from '../../lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

const ROLE_NAV: Record<Role, NavItem[]> = {
  FARMER: [
    { to: '/farmer/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/farmer/products', label: 'My Products', icon: <Package className="h-4 w-4" /> },
    { to: '/farmer/products/new', label: 'Add Product', icon: <PlusCircle className="h-4 w-4" /> },
    { to: '/farmer/inventory', label: 'Inventory', icon: <Boxes className="h-4 w-4" /> },
    { to: '/farmer/orders', label: 'Orders', icon: <ShoppingBag className="h-4 w-4" /> },
    { to: '/farmer/earnings', label: 'Earnings', icon: <Wallet className="h-4 w-4" /> },
    { to: '/farmer/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { to: '/farmer/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ],
  WHOLESALER: [
    { to: '/wholesaler/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/wholesaler/farmers', label: 'Discover Farmers', icon: <Compass className="h-4 w-4" /> },
    { to: '/wholesaler/marketplace', label: 'Bulk Marketplace', icon: <Store className="h-4 w-4" /> },
    { to: '/wholesaler/compare', label: 'Compare Prices', icon: <Scale className="h-4 w-4" /> },
    { to: '/wholesaler/negotiations', label: 'Negotiations', icon: <Handshake className="h-4 w-4" /> },
    { to: '/wholesaler/orders', label: 'My Orders', icon: <ShoppingBag className="h-4 w-4" /> },
    { to: '/wholesaler/history', label: 'Purchase History', icon: <BarChart3 className="h-4 w-4" /> },
    { to: '/wholesaler/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ],
  CONSUMER: [
    { to: '/consumer/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/consumer/shop', label: 'Shop Produce', icon: <Store className="h-4 w-4" /> },
    { to: '/consumer/cart', label: 'Cart', icon: <ShoppingCart className="h-4 w-4" /> },
    { to: '/consumer/orders', label: 'My Orders', icon: <ShoppingBag className="h-4 w-4" /> },
    { to: '/consumer/wishlist', label: 'Wishlist', icon: <Heart className="h-4 w-4" /> },
    { to: '/consumer/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ],
  ADMIN: [
    { to: '/admin/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/admin/users', label: 'Users', icon: <Users className="h-4 w-4" /> },
    { to: '/admin/verifications', label: 'Verifications', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/admin/categories', label: 'Categories', icon: <Tags className="h-4 w-4" /> },
    { to: '/admin/products', label: 'Products', icon: <Package className="h-4 w-4" /> },
    { to: '/admin/orders', label: 'Orders', icon: <ShoppingBag className="h-4 w-4" /> },
    { to: '/admin/disputes', label: 'Disputes & Reports', icon: <ShieldAlert className="h-4 w-4" /> },
    { to: '/admin/analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
  ],
};

export function DashboardLayout({ title, children }: { title: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;
  const items = ROLE_NAV[user.role];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navContent = (
    <div className="flex h-full flex-col">
      <Link to="/" className="flex items-center gap-2.5 border-b border-border-soft px-4 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-farm-green text-white">
          <Sprout className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-extrabold text-farm-green-dark">FARM2NEAR</p>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-deep">
            {user.role}
          </p>
        </div>
      </Link>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-farm-green text-white shadow-sm'
                  : 'text-ink-muted hover:bg-cream hover:text-ink',
              )
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border-soft p-3 space-y-1">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-muted hover:bg-cream hover:text-ink"
        >
          <Home className="h-4 w-4" />
          Back to Home
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-cream text-ink">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border-soft bg-surface lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-ink/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-50 w-64 bg-surface shadow-xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-ink-muted hover:bg-cream"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border-soft bg-surface/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-ink hover:bg-cream lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-extrabold text-ink sm:text-xl">{title}</h1>
            {user.role === 'FARMER' && user.farmerProfile && (
              <Badge
                tone={
                  user.farmerProfile.verificationStatus === 'APPROVED'
                    ? 'green'
                    : user.farmerProfile.verificationStatus === 'REJECTED'
                      ? 'red'
                      : 'amber'
                }
              >
                {user.farmerProfile.verificationStatus}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            <Link to="/notifications" className="rounded-xl p-2 text-ink-muted hover:bg-cream hover:text-ink" title="Notifications">
              <Bell className="h-4 w-4" />
            </Link>
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-ink">{user.fullName}</p>
              <p className="text-[11px] text-ink-muted">{user.email}</p>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
