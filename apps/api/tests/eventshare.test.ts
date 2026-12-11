import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import request from 'supertest';
import { config } from '../src/config.js';
import { closeDb, initDatabase } from '../src/db/database.js';
import { createApp } from '../src/app.js';
import { resetStorageForTests } from '../src/services/storage.js';

let tmpDir = '';
let app: ReturnType<typeof createApp>;
let realPngBuffer: Buffer;
let realJpegBuffer: Buffer;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eventshare-test-'));
  config.storageRoot = path.join(tmpDir, 'storage');
  config.paymentMode = 'mock';
  config.paystackWebhookSecret = 'test_webhook_secret_key';
  resetStorageForTests();

  initDatabase(':memory:');
  app = createApp();

  realPngBuffer = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: { r: 180, g: 83, b: 9 },
    },
  })
    .png()
    .toBuffer();

  realJpegBuffer = await sharp({
    create: {
      width: 80,
      height: 60,
      channels: 3,
      background: { r: 24, g: 22, b: 21 },
    },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
});

after(async () => {
  closeDb();
  if (tmpDir) {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Full E2E customer, guest, slideshow, admin, and security isolation flow', async () => {
  // 1. Public config & contact form
  const cfgRes = await request(app).get('/api/public/config').expect(200);
  assert.equal(cfgRes.body.brand.brandName, 'EventShare');
  assert.equal(cfgRes.body.plans.length, 3);

  const starterPlan = cfgRes.body.plans.find((p: { slug: string }) => p.slug === 'starter');
  const proPlan = cfgRes.body.plans.find((p: { slug: string }) => p.slug === 'professional');
  assert.ok(starterPlan && proPlan);

  await request(app)
    .post('/api/public/contact')
    .send({
      name: 'Adaeze',
      email: 'adaeze@example.com',
      subject: 'Wedding inquiry',
      message: 'Do you support custom table tent cards for 300 guests?',
    })
    .expect(201);

  // 2. Register Tenant A and Tenant B
  const regA = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: 'Amaka Organiser',
      email: 'amaka@example.com',
      password: 'Password123!',
      businessName: 'Amaka & Chidi',
    })
    .expect(201);
  const tokenA = regA.body.token as string;

  const regB = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: 'Tunde Other',
      email: 'tunde@example.com',
      password: 'Password123!',
    })
    .expect(201);
  const tokenB = regB.body.token as string;

  // Unauthenticated access blocked
  await request(app).get('/api/events').expect(401);

  // Cannot create event before subscribing
  await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'Amaka Wedding',
      eventType: 'wedding',
      eventDate: '2026-12-20',
    })
    .expect(402);

  // 3. Subscribe Tenant A to Starter via checkout + verify (and verify failed ref is rejected)
  const checkoutA = await request(app)
    .post('/api/billing/checkout')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ planId: starterPlan.id })
    .expect(201);

  await request(app)
    .post('/api/billing/verify')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ reference: `FAIL_${checkoutA.body.reference}` })
    .expect(404);

  const verifyA = await request(app)
    .post('/api/billing/verify')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ reference: checkoutA.body.reference })
    .expect(200);
  assert.equal(verifyA.body.verified, true);
  assert.equal(verifyA.body.subscription.planSlug, 'starter');

  // 4. Tenant B subscribes via Paystack Webhook with HMAC-SHA512 verification
  const checkoutB = await request(app)
    .post('/api/billing/checkout')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ planId: proPlan.id })
    .expect(201);

  const webhookPayload = JSON.stringify({
    event: 'charge.success',
    data: {
      reference: checkoutB.body.reference,
      amount: proPlan.priceKobo,
      currency: 'NGN',
      channel: 'card',
      status: 'success',
    },
  });

  // Invalid HMAC signature must be rejected
  await request(app)
    .post('/api/webhooks/paystack')
    .set('Content-Type', 'application/json')
    .set('x-paystack-signature', 'bad_signature')
    .send(webhookPayload)
    .expect(401);

  const validSig = crypto
    .createHmac('sha512', config.paystackWebhookSecret)
    .update(webhookPayload)
    .digest('hex');

  await request(app)
    .post('/api/webhooks/paystack')
    .set('Content-Type', 'application/json')
    .set('x-paystack-signature', validSig)
    .send(webhookPayload)
    .expect(200);

  // 5. Tenant A creates 1 event (Starter limit = 1)
  const evRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'Amaka & Chidi Wedding',
      eventType: 'wedding',
      eventDate: '2026-12-20',
      location: 'Eko Hotel, Lagos',
      requireModeration: true,
    })
    .expect(201);
  const eventA = evRes.body.event;
  assert.ok(eventA.uploadToken);
  assert.ok(eventA.slideshowToken);

  // Second active event on Starter must be blocked by plan limit
  await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      title: 'Afterparty',
      eventType: 'party',
      eventDate: '2026-12-21',
    })
    .expect(403);

  // 6. QR Code generation (PNG, SVG, PDF)
  const qrPng = await request(app)
    .get(`/api/events/${eventA.id}/qr?format=png`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(qrPng.headers['content-type'], 'image/png');
  assert.equal(qrPng.body.subarray(0, 4).toString('hex'), '89504e47');

  const qrPdf = await request(app)
    .get(`/api/events/${eventA.id}/qr?format=pdf`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(qrPdf.headers['content-type'], 'application/pdf');
  assert.equal(qrPdf.body.subarray(0, 4).toString('ascii'), '%PDF');

  // 7. Guest zero-signup portal + security checks
  const publicEv = await request(app)
    .get(`/api/public/events/${eventA.uploadToken}`)
    .expect(200);
  assert.equal(publicEv.body.event.title, 'Amaka & Chidi Wedding');
  assert.equal(publicEv.body.event.canUpload, true);
  // Ensure no owner PII leaked
  assert.equal(publicEv.body.event.email, undefined);
  assert.equal(publicEv.body.event.customerId, undefined);

  // Malicious file pretending to be JPEG must be rejected by magic-byte validator
  await request(app)
    .post(`/api/public/events/${eventA.uploadToken}/uploads`)
    .attach('photos', Buffer.from('#!/bin/sh\nrm -rf /\n'), 'evil.jpg')
    .expect(400);

  // Valid multi-photo upload by guest
  const uploadRes = await request(app)
    .post(`/api/public/events/${eventA.uploadToken}/uploads`)
    .field('guestName', 'Cousin Kemi')
    .attach('photos', realPngBuffer, 'toast.png')
    .attach('photos', realJpegBuffer, 'dance.jpg')
    .expect(201);
  assert.equal(uploadRes.body.uploaded.length, 2);
  const photoId1 = uploadRes.body.uploaded[0].id as string;
  const photoId2 = uploadRes.body.uploaded[1].id as string;

  // Since requireModeration is true, slideshow should initially have 0 approved photos
  const ssBefore = await request(app)
    .get(`/api/slideshow/${eventA.slideshowToken}`)
    .expect(200);
  assert.equal(ssBefore.body.photos.length, 0);

  // Direct fetch of unapproved photo on slideshow must be 404
  await request(app)
    .get(`/api/slideshow/${eventA.slideshowToken}/photos/${photoId1}/file`)
    .expect(404);

  // Organiser approves photo 1
  await request(app)
    .patch(`/api/events/${eventA.id}/photos/${photoId1}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ moderationStatus: 'approved' })
    .expect(200);

  const ssAfter = await request(app)
    .get(`/api/slideshow/${eventA.slideshowToken}`)
    .expect(200);
  assert.equal(ssAfter.body.photos.length, 1);
  assert.equal(ssAfter.body.photos[0].id, photoId1);

  // Download original photo 1 and verify exact byte-for-byte preservation!
  const dlOriginal = await request(app)
    .get(`/api/events/${eventA.id}/photos/${photoId1}/file?variant=original&download=1`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(Buffer.compare(dlOriginal.body, realPngBuffer), 0);

  // Starter plan blocks Bulk ZIP download
  await request(app)
    .post(`/api/events/${eventA.id}/photos/download-zip`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({})
    .expect(403);

  // Upgrade Tenant A to Professional, then Bulk ZIP works
  const upgradeCheckout = await request(app)
    .post('/api/billing/checkout')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ planId: proPlan.id })
    .expect(201);
  await request(app)
    .post('/api/billing/verify')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ reference: upgradeCheckout.body.reference })
    .expect(200);

  const zipRes = await request(app)
    .post(`/api/events/${eventA.id}/photos/download-zip`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ photoIds: [photoId1, photoId2] })
    .buffer(true)
    .parse((res, fn) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => fn(null, Buffer.concat(chunks)));
    })
    .expect(200);
  assert.equal(zipRes.headers['content-type'], 'application/zip');
  assert.equal((zipRes.body as Buffer).subarray(0, 2).toString('ascii'), 'PK');

  // 8. Cross-tenant isolation: Tenant B cannot view, moderate, download, or delete Tenant A's event/photos
  await request(app)
    .get(`/api/events/${eventA.id}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);
  await request(app)
    .get(`/api/events/${eventA.id}/photos`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);
  await request(app)
    .get(`/api/events/${eventA.id}/photos/${photoId1}/file?variant=original`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);
  await request(app)
    .delete(`/api/events/${eventA.id}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);

  // Organiser disables uploads -> guest upload blocked
  await request(app)
    .patch(`/api/events/${eventA.id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ uploadsEnabled: false })
    .expect(200);

  await request(app)
    .post(`/api/public/events/${eventA.uploadToken}/uploads`)
    .attach('photos', realPngBuffer, 'late.png')
    .expect(403);

  // 9. Privilege escalation blocked: Customer cannot access /api/admin/*
  await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(403);

  // 10. Super Admin login & platform governance
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({
      email: config.adminSeed.email,
      password: config.adminSeed.password,
    })
    .expect(200);
  const adminToken = adminLogin.body.token as string;
  assert.equal(adminLogin.body.user.role, 'super_admin');

  const adminOv = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.equal(adminOv.body.metrics.totalCustomers, 2);
  assert.equal(adminOv.body.metrics.totalPhotos, 2);

  // Update branding & verify public config reflects it
  await request(app)
    .patch('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ brand: { brandName: 'EventShare Pro', accentColor: '#9F1239' } })
    .expect(200);

  const updatedCfg = await request(app).get('/api/public/config').expect(200);
  assert.equal(updatedCfg.body.brand.brandName, 'EventShare Pro');

  // Admin suspends Tenant A -> Tenant A's existing JWT is rejected immediately
  const custList = await request(app)
    .get('/api/admin/customers')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const custA = custList.body.customers.find(
    (c: { email: string }) => c.email === 'amaka@example.com',
  );
  await request(app)
    .patch(`/api/admin/customers/${custA.customer_id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'suspended' })
    .expect(200);

  await request(app)
    .get('/api/events')
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(403);
});
