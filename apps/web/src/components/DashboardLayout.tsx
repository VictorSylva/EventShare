import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { formatBytes } from '@eventshare/shared';
import { useAuth } from '../context/AuthContext';
import { Badge, BrandMark, Button } from './ui';

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, subscription, storage, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const navItems = [
    { to: '/dashboard', label: 'Events & Overview', icon: LayoutDashboard, end: true },
    { to: '/dashboard/billing', label: 'Subscription & Billing', icon: CreditCard, end: false },
  ];

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-5">
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <Link to="/" onClick={() => setMobileOpen(false)}>
            <BrandMark />
          </Link>
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:bg-stone-100"
            onClick={() => setMobileOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#181615] text-white'
                      : 'text-[#5C5752] hover:bg-[#F3EFEA] hover:text-[#181615]'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Subscription & Storage Widget */}
        <div className="rounded-2xl bg-[#FAF8F5] border border-black/8 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#5C5752]">Plan</span>
            <Badge tone={subscription?.status === 'active' ? 'success' : 'warning'}>
              {subscription ? subscription.planName : 'No Active Plan'}
            </Badge>
          </div>
          {storage && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5C5752]">
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="w-3.5 h-3.5" /> Storage
                </span>
                <span className="tabular-nums font-medium text-[#181615]">
                  {formatBytes(storage.usedBytes)} /{' '}
                  {storage.limitBytes > 0 ? formatBytes(storage.limitBytes) : '0 B'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-600 transition-all"
                  style={{ width: `${Math.min(100, storage.percentUsed)}%` }}
                />
              </div>
            </div>
          )}
          <Link to="/dashboard/billing" onClick={() => setMobileOpen(false)}>
            <Button variant="outline" size="sm" className="w-full mt-1">
              {subscription?.status === 'active' ? 'Manage Plan' : 'Subscribe Now'}
            </Button>
          </Link>
        </div>
      </div>

      <div className="pt-4 border-t border-black/8 space-y-3">
        <div className="px-1">
          <p className="text-sm font-medium text-[#181615] truncate">{user?.fullName}</p>
          <p className="text-xs text-[#5C5752] truncate">{user?.email}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="w-full justify-start text-stone-600"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 bg-white border-r border-black/8 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/40"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-72 h-full bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden h-14 bg-white border-b border-black/8 px-4 flex items-center justify-between sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-lg text-stone-700 hover:bg-stone-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandMark size="sm" />
          <div className="w-8" />
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
