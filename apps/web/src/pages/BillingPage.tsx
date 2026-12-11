import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, CreditCard, ShieldCheck, XCircle } from 'lucide-react';
import { formatBytes, formatNairaFromKobo } from '@eventshare/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import { Badge, Button, Card, LoadingScreen, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export function BillingPage() {
  const { refreshAuth } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [startingPlanId, setStartingPlanId] = useState<string | null>(null);
  const [status, setStatus] = useState<Awaited<
    ReturnType<typeof api.getBillingStatus>
  > | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.getBillingStatus();
      setStatus(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load billing', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubscribe(planId: string) {
    setStartingPlanId(planId);
    try {
      const checkout = await api.initializeCheckout(planId);
      window.location.href = checkout.authorizationUrl;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not start payment', 'error');
      setStartingPlanId(null);
    }
  }

  return (
    <DashboardLayout>
      {loading || !status ? (
        <LoadingScreen label="Loading plans & billing..." />
      ) : (
        <div className="space-y-8 animate-fade-in">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
              Subscription &amp; Billing
            </h1>
            <p className="text-sm text-[#5C5752] mt-1">
              Manage your active EventShare plan, storage quota, and Paystack receipts.
            </p>
          </div>

          {/* Active Plan Summary */}
          <Card className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            <div className="md:col-span-2 space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Current Plan
                </span>
                <Badge tone={status.subscription?.status === 'active' ? 'success' : 'warning'}>
                  {status.subscription ? status.subscription.status : 'none'}
                </Badge>
              </div>
              <h2 className="font-display text-3xl font-semibold text-[#181615]">
                {status.subscription ? status.subscription.planName : 'No Active Subscription'}
              </h2>
              {status.subscription ? (
                <p className="text-sm text-[#5C5752]">
                  Active until{' '}
                  <span className="font-medium text-[#181615]">
                    {new Date(status.subscription.currentPeriodEnd).toLocaleDateString()}
                  </span>{' '}
                  • Up to {status.subscription.limits.maxActiveEvents} active event(s) •{' '}
                  {formatBytes(status.storage.usedBytes)} /{' '}
                  {formatBytes(status.storage.limitBytes)} used
                </p>
              ) : (
                <p className="text-sm text-[#5C5752]">
                  Select a plan below to activate your account and create events.
                </p>
              )}
            </div>
            <div className="text-left md:text-right text-xs text-[#5C5752] space-y-1">
              <p className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                <ShieldCheck className="w-4 h-4" /> Server-verified Paystack checkout
              </p>
              <p>
                Mode:{' '}
                <strong className="text-[#181615]">
                  {status.paymentMode === 'mock'
                    ? 'Local Paystack Sandbox'
                    : 'Live Paystack'}
                </strong>
              </p>
            </div>
          </Card>

          {/* Plans Grid */}
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#181615]">
              Available Plans
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {status.plans.map((plan) => {
                const isCurrent =
                  status.subscription?.planId === plan.id &&
                  status.subscription.status === 'active';
                return (
                  <Card
                    key={plan.id}
                    className={`p-6 flex flex-col justify-between ${
                      isCurrent ? 'ring-2 ring-[#181615]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-2xl font-semibold">{plan.name}</h3>
                        {isCurrent && <Badge tone="success">Active</Badge>}
                      </div>
                      <p className="text-xs text-[#5C5752] mt-1.5">{plan.description}</p>
                      <div className="mt-5 flex items-baseline gap-1">
                        <span className="text-2xl font-bold tabular-nums">
                          {formatNairaFromKobo(plan.priceKobo)}
                        </span>
                        <span className="text-xs text-[#5C5752]">
                          / {plan.billingInterval}
                        </span>
                      </div>
                      <ul className="mt-5 space-y-2 text-xs text-[#3F3A36]">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          {plan.maxActiveEvents} active event(s)
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          {formatBytes(plan.storageLimitMb * 1024 * 1024)} storage
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          {plan.eventDurationDays} days event access
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          {plan.allowBulkDownload
                            ? 'Bulk ZIP downloads'
                            : 'Individual photo downloads'}
                        </li>
                      </ul>
                    </div>

                    <Button
                      className="w-full mt-6"
                      variant={isCurrent ? 'outline' : 'primary'}
                      disabled={startingPlanId !== null}
                      onClick={() => {
                        void refreshAuth();
                        void handleSubscribe(plan.id);
                      }}
                    >
                      <CreditCard className="w-4 h-4" />
                      {startingPlanId === plan.id
                        ? 'Redirecting...'
                        : isCurrent
                          ? 'Renew Plan'
                          : `Subscribe to ${plan.name}`}
                    </Button>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Payment History */}
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#181615]">
              Payment History
            </h2>
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-black/8 bg-[#FAF8F5] text-xs text-[#5C5752]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-4 font-medium">Plan</th>
                    <th className="py-3 px-4 font-medium">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6">
                  {status.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-stone-500">
                        No payment transactions yet.
                      </td>
                    </tr>
                  ) : (
                    status.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 px-4 font-mono text-xs">{tx.reference}</td>
                        <td className="py-3 px-4">{tx.plan_name}</td>
                        <td className="py-3 px-4 tabular-nums font-medium">
                          {formatNairaFromKobo(tx.amount_kobo)}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            tone={
                              tx.status === 'success'
                                ? 'success'
                                : tx.status === 'failed'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {tx.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5C5752]">
                          {new Date(tx.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Card>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}

export function BillingCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const reference = params.get('reference') || params.get('trxref') || '';
  const [state, setState] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying transaction with Paystack...');

  useEffect(() => {
    if (!reference) {
      setState('error');
      setMessage('Missing payment reference.');
      return;
    }

    let cancelled = false;
    api
      .verifyCheckout(reference)
      .then(async (res) => {
        if (cancelled) return;
        await refreshAuth();
        setState('success');
        setMessage(`Your ${res.subscription.planName} plan is now active!`);
      })
      .catch((err) => {
        if (cancelled) return;
        setState('error');
        setMessage(
          err instanceof Error ? err.message : 'Payment could not be verified.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [reference, refreshAuth]);

  return (
    <DashboardLayout>
      <div className="max-w-md mx-auto py-16">
        <Card className="p-8 text-center space-y-4">
          {state === 'verifying' && <LoadingScreen label={message} />}
          {state === 'success' && (
            <>
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h1 className="font-display text-3xl font-semibold">Payment Verified</h1>
              <p className="text-sm text-[#5C5752]">{message}</p>
              <Button className="w-full" onClick={() => navigate('/dashboard')}>
                Continue to Dashboard
              </Button>
            </>
          )}
          {state === 'error' && (
            <>
              <XCircle className="w-12 h-12 text-red-600 mx-auto" />
              <h1 className="font-display text-3xl font-semibold">Verification Failed</h1>
              <p className="text-sm text-[#5C5752]">{message}</p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => navigate('/dashboard/billing')}
              >
                Return to Billing
              </Button>
            </>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

export function SandboxCheckoutPage() {
  const [params] = useSearchParams();
  const reference = params.get('reference') || '';
  const amountKobo = Number(params.get('amountKobo') || '0');
  const email = params.get('email') || '';
  const callback = params.get('callback') || '/dashboard/billing/callback';

  function complete(success: boolean) {
    const finalRef = success ? reference : `FAIL_${reference}`;
    const url = new URL(callback, window.location.origin);
    url.searchParams.set('reference', finalRef);
    window.location.href = url.toString();
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-white flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-7 text-[#181615] space-y-5">
        <div className="flex items-center justify-between border-b border-black/8 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Paystack Sandbox Checkout
            </p>
            <p className="text-xs text-[#5C5752] mt-0.5">{email}</p>
          </div>
          <span className="text-lg font-bold tabular-nums">
            {formatNairaFromKobo(amountKobo)}
          </span>
        </div>

        <div className="rounded-xl bg-[#FAF8F5] p-4 text-xs text-[#5C5752] space-y-1">
          <p>
            Reference: <span className="font-mono text-[#181615]">{reference}</span>
          </p>
          <p>
            No live Paystack key is configured in local mode. Choosing &ldquo;Simulate
            Success&rdquo; redirects back to EventShare, which verifies the transaction
            server-side before activating your subscription.
          </p>
        </div>

        <div className="space-y-2.5">
          <Button className="w-full" onClick={() => complete(true)}>
            Simulate Successful Payment
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => complete(false)}
          >
            Simulate Declined Card
          </Button>
        </div>
      </Card>
    </div>
  );
}
