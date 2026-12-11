export type UserRole = 'customer' | 'super_admin';
export type AccountStatus = 'active' | 'suspended';
export type EventType = 'wedding' | 'birthday' | 'corporate' | 'graduation' | 'party' | 'other';
export type EventStatus = 'active' | 'paused' | 'archived' | 'suspended';
export type ModerationStatus = 'approved' | 'pending' | 'hidden';
export type SlideshowTransition = 'fade' | 'slide' | 'zoom';
export type BillingInterval = 'monthly' | 'yearly' | 'one_time';
export type SubscriptionStatus = 'active' | 'past_due' | 'expired' | 'cancelled' | 'pending';

export interface BrandConfig {
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string;
  currency: string;
  logoText: string;
  logoUrl: string | null;
  footerNote: string;
}

export interface SubscriptionPlanDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceKobo: number;
  currency: string;
  billingInterval: BillingInterval;
  maxActiveEvents: number;
  storageLimitMb: number;
  maxPhotosPerEvent: number;
  eventDurationDays: number;
  allowBulkDownload: boolean;
  allowCustomBranding: boolean;
  allowLiveSlideshow: boolean;
  allowMultiClient: boolean;
  allowAdvancedAnalytics: boolean;
  prioritySupport: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface AuthUserDTO {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  customerId: string | null;
  businessName: string | null;
}

export interface SubscriptionSummaryDTO {
  id: string;
  planId: string;
  planSlug: string;
  planName: string;
  status: SubscriptionStatus;
  provider: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  autoRenew: boolean;
  limits: {
    maxActiveEvents: number;
    storageLimitMb: number;
    maxPhotosPerEvent: number;
    eventDurationDays: number;
    allowBulkDownload: boolean;
    allowCustomBranding: boolean;
    allowLiveSlideshow: boolean;
    allowMultiClient: boolean;
    allowAdvancedAnalytics: boolean;
    prioritySupport: boolean;
  };
}

export interface StorageUsageDTO {
  usedBytes: number;
  photoCount: number;
  limitBytes: number;
  percentUsed: number;
}

export interface EventDTO {
  id: string;
  customerId: string;
  clientName: string | null;
  title: string;
  eventType: EventType;
  eventDate: string;
  expiresAt: string;
  location: string;
  description: string;
  welcomeMessage: string;
  hasCoverPhoto: boolean;
  coverPhotoUrl: string | null;
  uploadToken: string;
  slideshowToken: string;
  status: EventStatus;
  uploadsEnabled: boolean;
  requireModeration: boolean;
  allowGuestNames: boolean;
  slideshowTransition: SlideshowTransition;
  slideshowIntervalSec: number;
  brandAccentColor: string | null;
  photoCount: number;
  approvedPhotoCount: number;
  pendingPhotoCount: number;
  totalBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventPhotoDTO {
  id: string;
  eventId: string;
  guestName: string | null;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  moderationStatus: ModerationStatus;
  thumbUrl: string;
  previewUrl: string;
  originalUrl: string;
  createdAt: string;
}

export function formatNairaFromKobo(kobo: number): string {
  const naira = kobo / 100;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(naira);
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}
