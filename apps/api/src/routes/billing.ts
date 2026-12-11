import { Router } from 'express';
import { z } from 'zod';
import { config, resolvePublicOrigin } from '../config.js';
import { getDb } from '../db/database.js';
import { requireAuth, requireCustomer } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import { getPaymentProvider } from '../services/paystack.js';
import { newId, randomToken } from '../services/security.js';
import {
  activateSubscriptionForCustomer,
  getActiveSubscriptionForCustomer,
  getStorageUsageForCustomer,
  mapPlanRow,
} from '../services/subscription.js';

export const billingRouter = Router();

billingRouter.use('/billing', requireAuth, requireCustomer);

billingRouter.get('/billing/status', (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();

  const subscription = getActiveSubscriptionForCustomer(customerId);
  const storage = getStorageUsageForCustomer(customerId, subscription);

  const plans = (
    db
      .prepare(
        `SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC, price_kobo ASC`,
      )
      .all() as unknown as Parameters<typeof mapPlanRow>[0][]
  ).map(mapPlanRow);

  const transactions = db
    .prepare(
      `SELECT t.id, t.reference, t.amount_kobo, t.currency, t.status, t.provider,
              t.channel, t.paid_at, t.created_at, p.name as plan_name, p.slug as plan_slug
       FROM payment_transactions t
       JOIN subscription_plans p ON p.id = t.plan_id
       WHERE t.customer_id = ?
       ORDER BY t.created_at DESC
       LIMIT 30`,
    )
    .all(customerId);

  res.json({
    subscription,
    storage,
    plans,
    transactions,
    paymentMode: config.paymentMode,
  });
});

const checkoutSchema = z.object({
  planId: z.string().min(1),
});

billingRouter.post('/billing/checkout', async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A valid planId is required.' });
    return;
  }

  const db = getDb();
  const customerId = req.auth!.customerId!;
  const plan = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1`)
    .get(parsed.data.planId) as Parameters<typeof mapPlanRow>[0] | undefined;

  if (!plan) {
    res.status(404).json({ error: 'Selected subscription plan is unavailable.' });
    return;
  }

  const reference = `ES_${Date.now()}_${randomToken(6).replace(/[^a-zA-Z0-9]/g, '')}`;
  const now = new Date().toISOString();
  const txId = newId();

  db.prepare(
    `INSERT INTO payment_transactions (
      id, customer_id, subscription_id, plan_id, provider, reference,
      amount_kobo, currency, status, metadata_json, created_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'initialized', ?, ?)`,
  ).run(
    txId,
    customerId,
    plan.id,
    getPaymentProvider().name,
    reference,
    plan.price_kobo,
    plan.currency,
    JSON.stringify({ customerId, planId: plan.id, planSlug: plan.slug }),
    now,
  );

  const callbackUrl = `${resolvePublicOrigin(req)}/dashboard/billing/callback`;
  const initResult = await getPaymentProvider().initializeTransaction({
    email: req.auth!.email,
    amountKobo: plan.price_kobo,
    currency: plan.currency,
    reference,
    callbackUrl,
    metadata: {
      customerId,
      planId: plan.id,
      planSlug: plan.slug,
      txId,
    },
  });

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'customer',
    customerId,
    action: 'billing.checkout_initialized',
    targetType: 'payment_transaction',
    targetId: txId,
    details: { reference, planSlug: plan.slug, amountKobo: plan.price_kobo },
    ipAddress: req.ip,
  });

  res.status(201).json({
    reference: initResult.reference,
    authorizationUrl: initResult.authorizationUrl,
    provider: initResult.provider,
    amountKobo: plan.price_kobo,
    currency: plan.currency,
  });
});

const verifySchema = z.object({
  reference: z.string().trim().min(4).max(160),
});

billingRouter.post('/billing/verify', async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payment reference is required.' });
    return;
  }

  const db = getDb();
  const customerId = req.auth!.customerId!;
  const tx = db
    .prepare(
      `SELECT * FROM payment_transactions WHERE reference = ? AND customer_id = ?`,
    )
    .get(parsed.data.reference, customerId) as
    | {
        id: string;
        customer_id: string;
        subscription_id: string | null;
        plan_id: string;
        provider: string;
        reference: string;
        amount_kobo: number;
        currency: string;
        status: string;
      }
    | undefined;

  if (!tx) {
    res.status(404).json({ error: 'Payment transaction not found for your account.' });
    return;
  }

  // Idempotent return if already verified and activated
  if (tx.status === 'success' && tx.subscription_id) {
    const subscription = getActiveSubscriptionForCustomer(customerId);
    res.json({
      verified: true,
      status: 'success',
      subscription,
    });
    return;
  }

  const verification = await getPaymentProvider().verifyTransaction(
    tx.reference,
    tx.amount_kobo,
    tx.currency,
  );

  // Strict server-side integrity check: amount & currency must match initialized transaction
  const amountMatches = verification.amountKobo >= tx.amount_kobo;
  const currencyMatches =
    verification.currency.toUpperCase() === tx.currency.toUpperCase();

  if (!verification.verified || !amountMatches || !currencyMatches) {
    db.prepare(
      `UPDATE payment_transactions
       SET status = 'failed', channel = ?, raw_response_json = ?
       WHERE id = ?`,
    ).run(
      verification.channel,
      JSON.stringify(verification.raw),
      tx.id,
    );

    writeAuditLog({
      actorUserId: req.auth!.userId,
      actorRole: 'customer',
      customerId,
      action: 'billing.verification_failed',
      targetType: 'payment_transaction',
      targetId: tx.id,
      details: {
        reference: tx.reference,
        reason: !verification.verified
          ? 'gateway_failed'
          : 'amount_or_currency_mismatch',
      },
      ipAddress: req.ip,
    });

    res.status(402).json({
      verified: false,
      status: verification.status,
      error: 'Payment verification failed or was not completed.',
    });
    return;
  }

  db.exec('BEGIN');
  let subscription;
  try {
    subscription = activateSubscriptionForCustomer({
      customerId,
      planId: tx.plan_id,
      provider: tx.provider,
      providerRef: tx.reference,
    });

    db.prepare(
      `UPDATE payment_transactions
       SET status = 'success',
           subscription_id = ?,
           channel = ?,
           paid_at = ?,
           raw_response_json = ?
       WHERE id = ?`,
    ).run(
      subscription.id,
      verification.channel,
      verification.paidAt ?? new Date().toISOString(),
      JSON.stringify(verification.raw),
      tx.id,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'customer',
    customerId,
    action: 'subscription.activated',
    targetType: 'subscription',
    targetId: subscription.id,
    details: { reference: tx.reference, planId: tx.plan_id },
    ipAddress: req.ip,
  });

  res.json({
    verified: true,
    status: 'success',
    subscription,
  });
});
