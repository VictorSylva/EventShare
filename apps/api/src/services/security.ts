import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '@eventshare/shared';
import { config } from '../config.js';

const secretKey = new TextEncoder().encode(config.jwtSecret);

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  customerId: string | null;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function randomToken(bytes = 18): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export async function signAccessToken(claims: JwtClaims): Promise<string> {
  return new SignJWT({
    email: claims.email,
    role: claims.role,
    customerId: claims.customerId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secretKey);
}

export async function verifyAccessToken(token: string): Promise<JwtClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (!payload.sub || !payload.email || !payload.role) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: payload.role as UserRole,
      customerId: payload.customerId ? String(payload.customerId) : null,
    };
  } catch {
    return null;
  }
}

export function verifyPaystackSignature(rawBody: Buffer, signature: string): boolean {
  if (!config.paystackWebhookSecret || !signature) return false;
  const expected = crypto
    .createHmac('sha512', config.paystackWebhookSecret)
    .update(rawBody)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const sigBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

export interface DetectedImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';
  ext: 'jpg' | 'png' | 'webp' | 'heic';
}

/**
 * Inspects file magic bytes to verify genuine image payloads regardless of
 * client-supplied Content-Type or filename extension.
 */
export function detectImageMagicBytes(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // HEIC / HEIF: ISO Base Media File Format "ftyp" at offset 4 with heic/heix/hevc/mif1/msf1
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return { mime: 'image/heic', ext: 'heic' };
    }
  }

  return null;
}

export function sanitizeFilename(filename: string): string {
  const base = filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return base.slice(0, 120) || 'photo.jpg';
}
