import { Router } from 'express';
import { z } from 'zod';
import { getBrandConfig, getDb } from '../db/database.js';
import { config } from '../config.js';
import { newId } from '../services/security.js';
import { mapPlanRow } from '../services/subscription.js';

export const publicRouter = Router();

publicRouter.get('/health', (_req, res) => {
  const row = getDb().prepare('SELECT 1 as ok').get() as { ok: number };
  res.json({
    ok: row?.ok === 1,
    service: 'eventshare-api',
    timestamp: new Date().toISOString(),
  });
});

publicRouter.get('/public/config', (_req, res) => {
  const brand = getBrandConfig();
  const planRows = getDb()
    .prepare(
      `SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC, price_kobo ASC`,
    )
    .all() as unknown as Parameters<typeof mapPlanRow>[0][];

  res.json({
    brand,
    plans: planRows.map(mapPlanRow),
    paymentMode: config.paymentMode,
  });
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(3000),
});

publicRouter.post('/public/contact', (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all contact fields accurately.' });
    return;
  }

  const id = newId();
  getDb()
    .prepare(
      `INSERT INTO contact_messages (id, name, email, subject, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'new', ?)`,
    )
    .run(
      id,
      parsed.data.name,
      parsed.data.email,
      parsed.data.subject,
      parsed.data.message,
      new Date().toISOString(),
    );

  res.status(201).json({
    id,
    message: 'Thank you for reaching out. Our support team will reply shortly.',
  });
});
