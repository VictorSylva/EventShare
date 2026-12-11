import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(repoRoot, '.env') });

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 4000),
  appOrigin: process.env.APP_ORIGIN ?? 'http://localhost:5173',
  apiOrigin: process.env.API_ORIGIN ?? 'http://localhost:4000',
  jwtSecret:
    process.env.JWT_SECRET ??
    'dev-only-eventshare-secret-change-in-production-min-32-chars',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  dbPath: path.resolve(repoRoot, process.env.DB_PATH ?? './data/eventshare.sqlite'),
  storageProvider: (process.env.STORAGE_PROVIDER ?? 'local') as 'local' | 's3',
  storageRoot: path.resolve(repoRoot, process.env.STORAGE_ROOT ?? './storage'),
  s3: {
    bucket: process.env.S3_BUCKET ?? '',
    region: process.env.S3_REGION ?? 'us-east-1',
    endpoint: process.env.S3_ENDPOINT || undefined,
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
  },
  paymentMode: (process.env.PAYMENT_PROVIDER_MODE ??
    (process.env.PAYSTACK_SECRET_KEY ? 'paystack' : 'mock')) as 'paystack' | 'mock',
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ?? '',
  paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY ?? '',
  paystackWebhookSecret:
    process.env.PAYSTACK_WEBHOOK_SECRET ?? process.env.PAYSTACK_SECRET_KEY ?? '',
  adminSeed: {
    email: process.env.ADMIN_SEED_EMAIL ?? 'admin@eventshare.app',
    password: process.env.ADMIN_SEED_PASSWORD ?? 'ChangeMeAdmin123!',
    fullName: process.env.ADMIN_SEED_NAME ?? 'EventShare Platform Owner',
  },
  defaultBrand: {
    brandName: process.env.DEFAULT_BRAND_NAME ?? 'EventShare',
    tagline:
      process.env.DEFAULT_BRAND_TAGLINE ??
      'Every guest perspective, collected effortlessly.',
    supportEmail: process.env.DEFAULT_SUPPORT_EMAIL ?? 'support@eventshare.app',
  },
};

export function resolvePublicOrigin(req: {
  protocol?: string;
  get?: (name: string) => string | undefined;
}): string {
  const configured = process.env.APP_ORIGIN;
  const host = req.get?.('host');
  if (configured && !configured.includes('localhost')) {
    return configured.replace(/\/+$/, '');
  }
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    const proto = req.protocol || 'https';
    return `${proto}://${host}`;
  }
  return config.appOrigin.replace(/\/+$/, '');
}
