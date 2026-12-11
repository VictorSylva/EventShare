import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CreditCard,
  Layers,
  LogOut,
  Palette,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  formatBytes,
  formatNairaFromKobo,
  type BrandConfig,
  type SubscriptionPlanDTO,
} from '@eventshare/shared';
import { Badge, BrandMark, Button, Card, LoadingScreen, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useBrand } from '../context/BrandContext';
import { api } from '../lib/api';

type AdminTab =
  | 'overview'
  | 'customers'
  | 'events'
  | 'plans'
  | 'payments'
  | 'branding'
  | 'logs';

export function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const { refreshConfig } = useBrand();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<Awaited<
    ReturnType<typeof api.adminOverview>
  > | null>(null);
  const [customers, setCustomers] = useState<
    Awaited<ReturnType<typeof api.adminCustomers>>['customers']
  >([]);
  const [events, setEvents] = useState<
    Awaited<ReturnType<typeof api.adminEvents>>['events']
  >([]);
  const [plans, setPlans] = useState<SubscriptionPlanDTO[]>([]);
  const [payments, setPayments] = useState<Awaited<
    ReturnType<typeof api.adminPayments>
  > | null>(null);
  const [logs, setLogs] = useState<
    Awaited<ReturnType<typeof api.adminAuditLogs>>['logs']
  >([]);
  const [brandForm, setBrandForm] = useState<BrandConfig | null>(null);
  const [opsCosts, setOpsCosts] = useState({ costPerGbNgn: 45, bandwidthPerGbNgn: 80 });

  // New Plan modal-less inline creator
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDTO | null>(null);

  const loadTab = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, pl] = await Promise.all([api.adminOverview(), api.adminPlans()]);
      setOverview(ov);
      setPlans(pl.plans);

      if (tab === 'customers') {
        const res = await api.adminCustomers();
        setCustomers(res.customers);
      } else if (tab === 'events') {
        const res = await api.adminEvents();
        setEvents(res.events);
      } else if (tab === 'payments') {
        const res = await api.adminPayments();
        setPayments(res);
      } else if (tab === 'branding') {
        const res = await api.adminGetSettings();
        setBrandForm(res.brand);
        setOpsCosts(res.opsCosts);
      } else if (tab === 'logs') {
        const res = await api.adminAuditLogs();
        setLogs(res.logs);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load admin data', 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  async function toggleCustomerStatus(customerId: string, current: 'active' | 'suspended') {
    try {
      await api.adminUpdateCustomer(customerId, {
        status: current === 'active' ? 'suspended' : 'active',
      });
      toast('Customer status updated.');
      await loadTab();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function assignPlan(customerId: string, planId: string) {
    if (!planId) return;
    try {
      await api.adminUpdateCustomer(customerId, { assignPlanId: planId });
      toast('Plan assigned to customer.');
      await loadTab();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Assignment failed', 'error');
    }
  }

  async function updateEventStatus(eventId: string, status: string) {
    try {
      await api.adminUpdateEvent(eventId, status);
      toast(`Event marked ${status}.`);
      await loadTab();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function savePlanEdits(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan) return;
    try {
      await api.adminUpdatePlan(editingPlan.id, {
        name: editingPlan.name,
        description: editingPlan.description,
        priceKobo: editingPlan.priceKobo,
        maxActiveEvents: editingPlan.maxActiveEvents,
        storageLimitMb: editingPlan.storageLimitMb,
        maxPhotosPerEvent: editingPlan.maxPhotosPerEvent,
        eventDurationDays: editingPlan.eventDurationDays,
        allowBulkDownload: editingPlan.allowBulkDownload,
        allowCustomBranding: editingPlan.allowCustomBranding,
        allowMultiClient: editingPlan.allowMultiClient,
        prioritySupport: editingPlan.prioritySupport,
        isActive: editingPlan.isActive,
      });
      setEditingPlan(null);
      toast('Subscription plan updated.');
      await Promise.all([loadTab(), refreshConfig()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Plan save failed', 'error');
    }
  }

  async function saveBranding(e: React.FormEvent) {
    e.preventDefault();
    if (!brandForm) return;
    try {
      await api.adminUpdateSettings({ brand: brandForm, opsCosts });
      await refreshConfig();
      toast('Platform branding & operational settings updated.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Settings update failed', 'error');
    }
  }

  const nav: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Platform Overview', icon: BarChart3 },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'events', label: 'All Events', icon: Layers },
    { id: 'plans', label: 'Plans & Quotas', icon: ShieldAlert },
    { id: 'payments', label: 'Payments & Webhooks', icon: CreditCard },
    { id: 'branding', label: 'Branding & Costs', icon: Palette },
    { id: 'logs', label: 'Audit Logs', icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Dark Slate Super-Admin Sidebar */}
      <aside className="w-68 shrink-0 bg-[#181615] text-stone-200 flex flex-col justify-between p-5 sticky top-0 h-screen">
        <div className="space-y-8">
          <div>
            <Link to="/">
              <BrandMark dark />
            </Link>
            <p className="text-[11px] uppercase tracking-widest text-amber-400 font-semibold mt-2">
              Super-Admin Console
            </p>
          </div>

          <nav className="space-y-1">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-white text-[#181615]'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3">
          <div>
            <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
            <p className="text-xs text-stone-400 truncate">{user?.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start text-stone-300 hover:text-white hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-6 lg:p-8 max-w-7xl mx-auto">
        {loading ? (
          <LoadingScreen label="Loading platform telemetry..." />
        ) : (
          <div className="space-y-6 animate-fade-in">
            {tab === 'overview' && overview && (
              <>
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#181615]">
                    Platform Operations Overview
                  </h1>
                  <p className="text-sm text-[#5C5752]">
                    Monitor tenant growth, Paystack revenue, storage consumption, and
                    operational costs.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="p-5">
                    <p className="text-xs text-[#5C5752]">Customers</p>
                    <p className="text-2xl font-bold tabular-nums mt-1">
                      {overview.metrics.totalCustomers}
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      {overview.metrics.activeSubscriptions} active subscriptions
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs text-[#5C5752]">Verified Revenue</p>
                    <p className="text-2xl font-bold tabular-nums mt-1">
                      {formatNairaFromKobo(overview.metrics.totalRevenueKobo)}
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      {overview.metrics.successfulTransactions} paid transactions
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs text-[#5C5752]">Events &amp; Photos</p>
                    <p className="text-2xl font-bold tabular-nums mt-1">
                      {overview.metrics.totalEvents} / {overview.metrics.totalPhotos}
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      {overview.metrics.activeEvents} active events
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="text-xs text-[#5C5752]">Storage &amp; Est. Cost</p>
                    <p className="text-2xl font-bold tabular-nums mt-1">
                      {formatBytes(overview.metrics.totalStorageBytes)}
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      ~₦{overview.metrics.estimatedMonthlyCostNgn.toLocaleString()} / mo
                      infra est.
                    </p>
                  </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="p-5 space-y-3">
                    <h2 className="font-semibold text-sm">Recent Platform Activity</h2>
                    <div className="divide-y divide-black/6 text-xs">
                      {overview.recentLogs.slice(0, 8).map((l) => (
                        <div key={l.id} className="py-2.5 flex justify-between gap-3">
                          <span className="font-mono text-[#181615]">{l.action}</span>
                          <span className="text-stone-500">
                            {new Date(l.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card className="p-5 space-y-3">
                    <h2 className="font-semibold text-sm">Support Inquiries</h2>
                    <div className="divide-y divide-black/6 text-xs">
                      {overview.contactMessages.length === 0 ? (
                        <p className="py-4 text-stone-500">No contact inquiries yet.</p>
                      ) : (
                        overview.contactMessages.map((m) => (
                          <div key={m.id} className="py-2.5 space-y-0.5">
                            <p className="font-medium text-[#181615]">
                              {m.subject} — {m.name} ({m.email})
                            </p>
                            <p className="text-[#5C5752] line-clamp-2">{m.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                </div>
              </>
            )}

            {tab === 'customers' && (
              <div className="space-y-4">
                <h1 className="font-display text-3xl font-semibold">Customers</h1>
                <Card className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-black/8 bg-[#FAF8F5] text-xs text-[#5C5752]">
                      <tr>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Plan</th>
                        <th className="py-3 px-4">Events</th>
                        <th className="py-3 px-4">Storage</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {customers.map((c) => (
                        <tr key={c.customer_id}>
                          <td className="py-3 px-4">
                            <p className="font-medium">{c.full_name}</p>
                            <p className="text-xs text-stone-500">{c.email}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium">{c.plan_name || 'None'}</p>
                            <p className="text-xs text-stone-500">
                              {c.subscription_status || 'unsubscribed'}
                            </p>
                          </td>
                          <td className="py-3 px-4 tabular-nums">{c.event_count}</td>
                          <td className="py-3 px-4 tabular-nums">
                            {formatBytes(c.used_bytes)} ({c.photo_count})
                          </td>
                          <td className="py-3 px-4">
                            <Badge tone={c.user_status === 'active' ? 'success' : 'danger'}>
                              {c.user_status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant={
                                  c.user_status === 'active' ? 'outline' : 'primary'
                                }
                                onClick={() =>
                                  toggleCustomerStatus(c.customer_id, c.user_status)
                                }
                              >
                                {c.user_status === 'active' ? 'Suspend' : 'Activate'}
                              </Button>
                              <select
                                defaultValue=""
                                onChange={(e) => assignPlan(c.customer_id, e.target.value)}
                                className="px-2 py-1.5 rounded-lg border border-black/12 text-xs bg-white"
                              >
                                <option value="">Assign plan...</option>
                                {plans.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            )}

            {tab === 'events' && (
              <div className="space-y-4">
                <h1 className="font-display text-3xl font-semibold">All Tenant Events</h1>
                <Card className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-black/8 bg-[#FAF8F5] text-xs text-[#5C5752]">
                      <tr>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4">Owner</th>
                        <th className="py-3 px-4">Photos / Size</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {events.map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium">{ev.title}</p>
                            <p className="text-xs text-stone-500">
                              {ev.event_type} • {ev.event_date}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs">{ev.owner_email}</td>
                          <td className="py-3 px-4 tabular-nums">
                            {ev.photo_count} ({formatBytes(ev.total_bytes)})
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                ev.status === 'active'
                                  ? 'success'
                                  : ev.status === 'suspended'
                                    ? 'danger'
                                    : 'warning'
                              }
                            >
                              {ev.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            {ev.status !== 'suspended' ? (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => updateEventStatus(ev.id, 'suspended')}
                              >
                                Suspend
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateEventStatus(ev.id, 'active')}
                              >
                                Restore
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            )}

            {tab === 'plans' && (
              <div className="space-y-5">
                <h1 className="font-display text-3xl font-semibold">
                  Configurable Subscription Plans
                </h1>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {plans.map((p) => (
                    <Card key={p.id} className="p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-2xl font-semibold">{p.name}</h2>
                        <Badge tone={p.isActive ? 'success' : 'neutral'}>
                          {p.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </div>
                      <p className="text-xl font-bold tabular-nums">
                        {formatNairaFromKobo(p.priceKobo)}
                      </p>
                      <ul className="text-xs text-[#5C5752] space-y-1">
                        <li>Max active events: {p.maxActiveEvents}</li>
                        <li>Storage limit: {p.storageLimitMb} MB</li>
                        <li>Duration: {p.eventDurationDays} days</li>
                        <li>Bulk ZIP: {p.allowBulkDownload ? 'Yes' : 'No'}</li>
                        <li>Custom branding: {p.allowCustomBranding ? 'Yes' : 'No'}</li>
                        <li>Multi-client: {p.allowMultiClient ? 'Yes' : 'No'}</li>
                      </ul>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => setEditingPlan(p)}
                      >
                        Edit Limits &amp; Pricing
                      </Button>
                    </Card>
                  ))}
                </div>

                {editingPlan && (
                  <Card className="p-6">
                    <h3 className="font-semibold mb-4">
                      Editing Plan: {editingPlan.name}
                    </h3>
                    <form onSubmit={savePlanEdits} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs text-[#5C5752] mb-1">
                            Plan Name
                          </label>
                          <input
                            value={editingPlan.name}
                            onChange={(e) =>
                              setEditingPlan({ ...editingPlan, name: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#5C5752] mb-1">
                            Price (Kobo — e.g. 1200000 = ₦12,000)
                          </label>
                          <input
                            type="number"
                            value={editingPlan.priceKobo}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                priceKobo: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#5C5752] mb-1">
                            Storage Limit (MB)
                          </label>
                          <input
                            type="number"
                            value={editingPlan.storageLimitMb}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                storageLimitMb: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#5C5752] mb-1">
                            Max Active Events
                          </label>
                          <input
                            type="number"
                            value={editingPlan.maxActiveEvents}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                maxActiveEvents: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#5C5752] mb-1">
                            Event Duration (Days)
                          </label>
                          <input
                            type="number"
                            value={editingPlan.eventDurationDays}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                eventDurationDays: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                          />
                        </div>
                        <div className="flex items-end gap-4 pb-2 text-xs">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={editingPlan.allowBulkDownload}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  allowBulkDownload: e.target.checked,
                                })
                              }
                            />
                            Bulk ZIP
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={editingPlan.isActive}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  isActive: e.target.checked,
                                })
                              }
                            />
                            Plan Active
                          </label>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit">Save Plan</Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setEditingPlan(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </Card>
                )}
              </div>
            )}

            {tab === 'payments' && payments && (
              <div className="space-y-6">
                <h1 className="font-display text-3xl font-semibold">
                  Payments &amp; Paystack Webhooks
                </h1>
                <Card className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-black/8 bg-[#FAF8F5] text-xs text-[#5C5752]">
                      <tr>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Plan</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {payments.transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="py-3 px-4 font-mono text-xs">{t.reference}</td>
                          <td className="py-3 px-4">{t.customer_email}</td>
                          <td className="py-3 px-4">{t.plan_name}</td>
                          <td className="py-3 px-4 tabular-nums">
                            {formatNairaFromKobo(t.amount_kobo)}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              tone={
                                t.status === 'success'
                                  ? 'success'
                                  : t.status === 'failed'
                                    ? 'danger'
                                    : 'warning'
                              }
                            >
                              {t.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            )}

            {tab === 'branding' && brandForm && (
              <div className="space-y-5 max-w-2xl">
                <h1 className="font-display text-3xl font-semibold">
                  White-Label Branding &amp; Cost Settings
                </h1>
                <Card className="p-6">
                  <form onSubmit={saveBranding} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Product / Brand Name
                        </label>
                        <input
                          value={brandForm.brandName}
                          onChange={(e) =>
                            setBrandForm({
                              ...brandForm,
                              brandName: e.target.value,
                              logoText: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Support Email
                        </label>
                        <input
                          type="email"
                          value={brandForm.supportEmail}
                          onChange={(e) =>
                            setBrandForm({ ...brandForm, supportEmail: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#5C5752] mb-1">
                        Tagline
                      </label>
                      <input
                        value={brandForm.tagline}
                        onChange={(e) =>
                          setBrandForm({ ...brandForm, tagline: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Primary Color
                        </label>
                        <input
                          type="color"
                          value={brandForm.primaryColor}
                          onChange={(e) =>
                            setBrandForm({ ...brandForm, primaryColor: e.target.value })
                          }
                          className="w-full h-10 rounded-xl border border-black/12"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Accent Color
                        </label>
                        <input
                          type="color"
                          value={brandForm.accentColor}
                          onChange={(e) =>
                            setBrandForm({ ...brandForm, accentColor: e.target.value })
                          }
                          className="w-full h-10 rounded-xl border border-black/12"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Storage Cost / GB (₦)
                        </label>
                        <input
                          type="number"
                          value={opsCosts.costPerGbNgn}
                          onChange={(e) =>
                            setOpsCosts({
                              ...opsCosts,
                              costPerGbNgn: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5752] mb-1">
                          Bandwidth / GB (₦)
                        </label>
                        <input
                          type="number"
                          value={opsCosts.bandwidthPerGbNgn}
                          onChange={(e) =>
                            setOpsCosts({
                              ...opsCosts,
                              bandwidthPerGbNgn: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-black/12 text-sm"
                        />
                      </div>
                    </div>
                    <Button type="submit">Save Branding &amp; Cost Model</Button>
                  </form>
                </Card>
              </div>
            )}

            {tab === 'logs' && (
              <div className="space-y-4">
                <h1 className="font-display text-3xl font-semibold">Audit Logs</h1>
                <Card className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/8 bg-[#FAF8F5] text-[#5C5752]">
                      <tr>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Actor Role</th>
                        <th className="py-3 px-4">Target</th>
                        <th className="py-3 px-4">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 px-4 font-mono">{l.action}</td>
                          <td className="py-2.5 px-4">{l.actor_role || 'system'}</td>
                          <td className="py-2.5 px-4 text-stone-500">
                            {l.target_type} {l.target_id?.slice(0, 8)}
                          </td>
                          <td className="py-2.5 px-4 text-stone-500">
                            {new Date(l.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
