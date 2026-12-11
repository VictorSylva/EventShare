import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark, Button, Card, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await api.register({ fullName, email, password, businessName, phone });
        toast('Account created! Choose a plan to launch your first event.');
      } else {
        await api.login({ email, password });
        toast('Welcome back.');
      }
      const user = await refreshAuth();
      if (user?.role === 'super_admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center items-center px-4 py-12">
      <div className="mb-8">
        <Link to="/">
          <BrandMark size="lg" />
        </Link>
      </div>

      <Card className="w-full max-w-md p-7 sm:p-8">
        <h1 className="font-display text-3xl font-semibold text-[#181615]">
          {mode === 'register' ? 'Create your organiser account' : 'Sign in to your account'}
        </h1>
        <p className="mt-1.5 text-sm text-[#5C5752]">
          {mode === 'register'
            ? 'Start collecting guest photographs from weddings and events.'
            : 'Access your event dashboards, QR codes, and photo galleries.'}
        </p>

        {error && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Chinedu & Amaka / Luxe Events"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                    Brand / Couple Name
                  </label>
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                    Phone
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
              Email Address
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
              Password
            </label>
            <input
              required
              type="password"
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting
              ? 'Please wait...'
              : mode === 'register'
                ? 'Create Account'
                : 'Sign In'}
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-black/8 text-center text-xs text-[#5C5752]">
          {mode === 'register' ? (
            <>
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#181615] hover:underline">
                Sign in
              </Link>
            </>
          ) : (
            <>
              New to EventShare?{' '}
              <Link to="/register" className="font-semibold text-[#181615] hover:underline">
                Create an account
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
