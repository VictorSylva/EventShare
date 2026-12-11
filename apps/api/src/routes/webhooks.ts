import express, { Router } from 'express';
import { getDb } from '../db/database.js';
import { writeAuditLog } from '../services/audit.js';
import { newId, verifyPaystackSignature } from '../services/security.js';
import { activateSubscriptionForCustomer } from '../services/subscription.js';

export const webhooksRouter = Router();

/**
 * Paystack sends HMAC-SHA512 signed JSON webhooks using raw body bytes.
 * Never trust webhook payloads without cryptographic signature validation.
 */
webhooksRouter.post(
  '/webhooks/paystack',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const signature = String(req.headers['x-paystack-signature'] ?? '');
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body ?? {}));

    const signatureValid = verifyPaystackSignature(rawBody, signature);
    const rawText = rawBody.toString('utf8');

    let payload: {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        currency?: string;
        channel?: string;
        paid_at?: string;
        status?: string;
      };
    } = {};

    try {
      payload = JSON.parse(rawText);
    } catch {
      res.status(400).json({ error: 'Malformed JSON payload' });
      return;
    }

    const db = getDb();
    const webhookId = newId();
    const eventType = payload.event ?? 'unknown';
    const reference = payload.data?.reference ?? null;

    db.prepare(
      `INSERT INTO webhook_events (
        id, provider, event_type, reference, signature_valid, payload_json, processed_at, created_at
      ) VALUES (?, 'paystack', ?, ?, ?, ?, NULL, ?)`,
    ).run(
      webhookId,
      eventType,
      reference,
      signatureValid ? 1 : 0,
      rawText,
      new Date().toISOString(),
    );

    if (!signatureValid) {
      writeAuditLog({
        action: 'webhook.paystack_invalid_signature',
        targetType: 'webhook_event',
        targetId: webhookId,
        details: { eventType, reference },
        ipAddress: req.ip,
      });
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    if (eventType === 'charge.success' && reference) {
      const tx = db
        .prepare(`SELECT * FROM payment_transactions WHERE reference = ?`)
        .get(reference) as
        | {
            id: string;
            customer_id: string;
            subscription_id: string | null;
            plan_id: string;
            provider: string;
            amount_kobo: number;
            currency: string;
            status: string;
          }
        | undefined;

      if (tx && tx.status !== 'success') {
        const paidAmount = payload.data?.amount ?? 0;
        const currency = (payload.data?.currency ?? 'NGN').toUpperCase();
        if (paidAmount >= tx.amount_kobo && currency === tx.currency.toUpperCase()) {
          db.exec('BEGIN');
          try {
            const sub = activateSubscriptionForCustomer({
              customerId: tx.customer_id,
              planId: tx.plan_id,
              provider: tx.provider,
              providerRef: reference,
            });
            db.prepare(
              `UPDATE payment_transactions
               SET status = 'success', subscription_id = ?, channel = ?, paid_at = ?, raw_response_json = ?
               WHERE id = ?`,
            ).run(
              sub.id,
              payload.data?.channel ?? 'paystack_webhook',
              payload.data?.paid_at ?? new Date().toISOString(),
              rawText,
              tx.id,
            );
            db.exec('COMMIT');

            writeAuditLog({
              customerId: tx.customer_id,
              action: 'subscription.activated_via_webhook',
              targetType: 'subscription',
              targetId: sub.id,
              details: { reference },
            });
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      }
    } else if (eventType === 'invoice.payment_failed' && reference) {
      db.prepare(
        `UPDATE payment_transactions SET status = 'failed', raw_response_json = ? WHERE reference = ? AND status = 'initialized'`,
      ).run(rawText, reference);
    }

    db.prepare(`UPDATE webhook_events SET processed_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      webhookId,
    );

    res.json({ received: true });
  },
);
