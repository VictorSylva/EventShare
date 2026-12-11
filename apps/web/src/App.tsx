import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoadingScreen, ToastProvider } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandProvider } from './context/BrandContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import {
  BillingCallbackPage,
  BillingPage,
  SandboxCheckoutPage,
} from './pages/BillingPage';
import { ContactPage } from './pages/ContactPage';
import { DashboardOverview } from './pages/DashboardOverview';
import { EventDetailPage } from './pages/EventDetailPage';
import { GuestUploadPage } from './pages/GuestUploadPage';
import { LandingPage } from './pages/LandingPage';
import { LiveSlideshowPage } from './pages/LiveSlideshowPage';

function CustomerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'super_admin') return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <BrandProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Marketing & Auth */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />

              {/* Guest Zero-Signup QR Upload & Live TV Slideshow */}
              <Route path="/u/:uploadToken" element={<GuestUploadPage />} />
              <Route path="/live/:slideshowToken" element={<LiveSlideshowPage />} />

              {/* Local Paystack Sandbox Checkout */}
              <Route path="/billing/sandbox-checkout" element={<SandboxCheckoutPage />} />

              {/* Organiser Dashboard */}
              <Route
                path="/dashboard"
                element={
                  <CustomerRoute>
                    <DashboardOverview />
                  </CustomerRoute>
                }
              />
              <Route
                path="/dashboard/events/:eventId"
                element={
                  <CustomerRoute>
                    <EventDetailPage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/dashboard/billing"
                element={
                  <CustomerRoute>
                    <BillingPage />
                  </CustomerRoute>
                }
              />
              <Route
                path="/dashboard/billing/callback"
                element={
                  <CustomerRoute>
                    <BillingCallbackPage />
                  </CustomerRoute>
                }
              />

              {/* Platform Super-Admin Console */}
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboardPage />
                  </AdminRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </BrandProvider>
  );
}
export default App;
