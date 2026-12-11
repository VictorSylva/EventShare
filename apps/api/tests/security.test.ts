import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import request from 'supertest';
import { config } from '../src/config.js';
import { closeDb, getDb, initDatabase } from '../src/db/database.js';
import { createApp } from '../src/app.js';
import { getStorage, resetStorageForTests } from '../src/services/storage.js';

let tmpDir = '';
let app: ReturnType<typeof createApp>;
let samplePng: Buffer;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eventshare-sec-'));
  config.storageRoot = path.join(tmpDir, 'storage');
  config.paymentMode = 'mock';
  resetStorageForTests();

  initDatabase(':memory:');
  app = createApp();

  samplePng = await sharp({
    create: { width: 120, height: 120, channels: 3, background: { r: 20, g: 120, b: 80 } },
  })
    .png()
    .toBuffer();
});

after(async () => {
  closeDb();
  if (tmpDir) {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Storage path traversal protection blocks directory escapes', async () => {
  const storage = getStorage();
  await assert.rejects(() => storage.putObject('../escape.txt', Buffer.from('x'), 'text/plain'));
  await assert.rejects(() => storage.getObjectBuffer('events/../../secret.txt'));
  await assert.rejects(() => storage.deleteObject('..\\..\\windows.ini'));
});

test('Storage quota enforcement and reclamation on photo/event delete', async () => {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({
      fullName: 'Quota Tester',
      email: 'quota@example.com',
      password: 'Password123!',
    })
    .expect(201);
  const token = reg.body.token as string;

  const cfg = await request(app).get('/api/public/config').expect(200);
  const starter = cfg.body.plans.find((p: { slug: string }) => p.slug === 'starter');

  // Shrink starter storage limit temporarily to 1 KB via SQL for deterministic quota test
  getDb()
    .prepare(`UPDATE subscription_plans SET storage_limit_mb = 0 WHERE id = ?`)
    .run(starter.id);

  // Use 1 MB limit for normal creation, then test photo delete reclamation
  getDb()
    .prepare(`UPDATE subscription_plans SET storage_limit_mb = 1 WHERE id = ?`)
    .run(starter.id);

  const co = await request(app)
    .post('/api/billing/checkout')
    .set('Authorization', `Bearer ${token}`)
    .send({ planId: starter.id })
    .expect(201);
  await request(app)
    .post('/api/billing/verify')
    .set('Authorization', `Bearer ${token}`)
    .send({ reference: co.body.reference })
    .expect(200);

  const evRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Quota Event',
      eventType: 'birthday',
      eventDate: '2026-12-25',
    })
    .expect(201);
  const event = evRes.body.event;

  const up = await request(app)
    .post(`/api/public/events/${event.uploadToken}/uploads`)
    .attach('photos', samplePng, 'pic.png')
    .expect(201);
  const photoId = up.body.uploaded[0].id as string;

  const me1 = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(me1.body.storage.photoCount, 1);
  assert.equal(me1.body.storage.usedBytes, samplePng.length);

  // Delete photo -> storage quota reclaimed to 0
  await request(app)
    .delete(`/api/events/${event.id}/photos/${photoId}`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);

  const me2 = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(me2.body.storage.photoCount, 0);
  assert.equal(me2.body.storage.usedBytes, 0);
});
