import type {
  AuthUserDTO,
  BrandConfig,
  EventDTO,
  EventPhotoDTO,
  StorageUsageDTO,
  SubscriptionPlanDTO,
  SubscriptionSummaryDTO,
} from '@eventshare/shared';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson.error) message = errJson.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(message, res.status);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return undefined as unknown as T;
}

export const api = {
  getPublicConfig: () =>
    request<{
      brand: BrandConfig;
      plans: SubscriptionPlanDTO[];
      paymentMode: 'paystack' | 'mock';
    }>('/public/config'),

  submitContact: (data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) =>
    request<{ id: string; message: string }>('/public/contact', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  register: (data: {
    fullName: string;
    email: string;
    password: string;
    businessName?: string;
    phone?: string;
  }) =>
    request<{ token: string; user: AuthUserDTO }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: AuthUserDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  me: () =>
    request<{
      user: AuthUserDTO & { phone?: string | null };
      subscription: SubscriptionSummaryDTO | null;
      storage: StorageUsageDTO | null;
    }>('/auth/me'),

  getDashboardOverview: () =>
    request<{
      stats: {
        totalEvents: number;
        activeEvents: number;
        totalPhotos: number;
        pendingModeration: number;
      };
      subscription: SubscriptionSummaryDTO | null;
      storage: StorageUsageDTO;
      events: EventDTO[];
      recentUploads: Array<{
        id: string;
        eventId: string;
        eventTitle: string;
        guestName: string | null;
        originalFilename: string;
        fileSizeBytes: number;
        moderationStatus: string;
        thumbUrl: string;
        createdAt: string;
      }>;
    }>('/dashboard/overview'),

  getEvents: () => request<{ events: EventDTO[] }>('/events'),

  createEvent: (data: Record<string, unknown>) =>
    request<{ event: EventDTO }>('/events', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getEvent: (eventId: string) => request<{ event: EventDTO }>(`/events/${eventId}`),

  updateEvent: (eventId: string, data: Record<string, unknown>) =>
    request<{ event: EventDTO }>(`/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteEvent: (eventId: string) =>
    request<{ ok: boolean }>(`/events/${eventId}`, { method: 'DELETE' }),

  uploadEventCover: (eventId: string, file: File) => {
    const fd = new FormData();
    fd.append('cover', file);
    return request<{ event: EventDTO }>(`/events/${eventId}/cover`, {
      method: 'POST',
      body: fd,
    });
  },

  getEventPhotos: (
    eventId: string,
    params?: { status?: string; search?: string; dateFrom?: string; dateTo?: string },
  ) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ photos: EventPhotoDTO[] }>(`/events/${eventId}/photos${suffix}`);
  },

  moderatePhoto: (
    eventId: string,
    photoId: string,
    moderationStatus: 'approved' | 'pending' | 'hidden',
  ) =>
    request<{ photo: EventPhotoDTO }>(`/events/${eventId}/photos/${photoId}`, {
      method: 'PATCH',
      body: JSON.stringify({ moderationStatus }),
    }),

  deletePhoto: (eventId: string, photoId: string) =>
    request<{ ok: boolean }>(`/events/${eventId}/photos/${photoId}`, {
      method: 'DELETE',
    }),

  downloadZip: async (eventId: string, photoIds?: string[]) => {
    const res = await fetch(`/api/events/${eventId}/photos/download-zip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ photoIds }),
    });
    if (!res.ok) {
      let msg = 'Failed to prepare ZIP download';
      try {
        const j = (await res.json()) as { error?: string };
        if (j.error) msg = j.error;
      } catch {
        // ignore
      }
      throw new ApiError(msg, res.status);
    }
    return res.blob();
  },

  // Guest endpoints
  getPublicEvent: (uploadToken: string) =>
    request<{
      event: {
        title: string;
        eventType: string;
        eventDate: string;
        location: string;
        welcomeMessage: string;
        coverPhotoUrl: string | null;
        allowGuestNames: boolean;
        canUpload: boolean;
        disabledReason: string | null;
        accentColor: string;
        brandName: string;
      };
    }>(`/public/events/${uploadToken}`),

  uploadGuestPhotos: (
    uploadToken: string,
    files: File[],
    guestName: string,
    onProgress: (pct: number) => void,
  ): Promise<{
    uploadBatchId: string;
    uploaded: Array<{ id: string; filename: string; size: number; moderationStatus: string }>;
    rejected: Array<{ filename: string; reason: string }>;
    requireModeration: boolean;
  }> =>
    new Promise((resolve, reject) => {
      const fd = new FormData();
      if (guestName.trim()) fd.append('guestName', guestName.trim());
      for (const f of files) {
        fd.append('photos', f);
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/public/events/${encodeURIComponent(uploadToken)}/uploads`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new ApiError(parsed.error || 'Upload failed.', xhr.status));
          }
        } catch {
          reject(new ApiError('Invalid response from server.', xhr.status));
        }
      };
      xhr.onerror = () => reject(new ApiError('Network error during upload.', 0));
      xhr.send(fd);
    }),

  // Slideshow
  getSlideshow: (slideshowToken: string) =>
    request<{
      slideshow: {
        title: string;
        eventType: string;
        eventDate: string;
        location: string;
        uploadToken: string;
        transition: 'fade' | 'slide' | 'zoom';
        intervalSec: number;
        accentColor: string;
        brandName: string;
      };
      photos: EventPhotoDTO[];
    }>(`/slideshow/${slideshowToken}`),

  // Billing
  getBillingStatus: () =>
    request<{
      subscription: SubscriptionSummaryDTO | null;
      storage: StorageUsageDTO;
      plans: SubscriptionPlanDTO[];
      transactions: Array<{
        id: string;
        reference: string;
        amount_kobo: number;
        currency: string;
        status: string;
        provider: string;
        channel: string | null;
        paid_at: string | null;
        created_at: string;
        plan_name: string;
        plan_slug: string;
      }>;
      paymentMode: 'paystack' | 'mock';
    }>('/billing/status'),

  initializeCheckout: (planId: string) =>
    request<{
      reference: string;
      authorizationUrl: string;
      provider: 'paystack' | 'mock';
      amountKobo: number;
      currency: string;
    }>('/billing/checkout', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    }),

  verifyCheckout: (reference: string) =>
    request<{
      verified: boolean;
      status: string;
      subscription: SubscriptionSummaryDTO;
    }>('/billing/verify', {
      method: 'POST',
      body: JSON.stringify({ reference }),
    }),

  // Super Admin
  adminOverview: () =>
    request<{
      metrics: {
        totalCustomers: number;
        activeSubscriptions: number;
        totalRevenueKobo: number;
        successfulTransactions: number;
        totalEvents: number;
        activeEvents: number;
        totalPhotos: number;
        totalStorageBytes: number;
        estimatedMonthlyCostNgn: number;
        opsCosts: { costPerGbNgn: number; bandwidthPerGbNgn: number };
      };
      recentLogs: Array<{
        id: string;
        actor_role: string | null;
        action: string;
        target_type: string | null;
        target_id: string | null;
        details_json: string | null;
        created_at: string;
      }>;
      contactMessages: Array<{
        id: string;
        name: string;
        email: string;
        subject: string;
        message: string;
        created_at: string;
      }>;
    }>('/admin/overview'),

  adminCustomers: () =>
    request<{
      customers: Array<{
        customer_id: string;
        business_name: string | null;
        phone: string | null;
        user_id: string;
        email: string;
        full_name: string;
        user_status: 'active' | 'suspended';
        used_bytes: number;
        photo_count: number;
        event_count: number;
        plan_name: string | null;
        subscription_status: string | null;
        created_at: string;
      }>;
    }>('/admin/customers'),

  adminUpdateCustomer: (
    customerId: string,
    data: { status?: 'active' | 'suspended'; assignPlanId?: string },
  ) =>
    request<{ ok: boolean }>(`/admin/customers/${customerId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  adminEvents: () =>
    request<{
      events: Array<{
        id: string;
        title: string;
        event_type: string;
        event_date: string;
        status: string;
        owner_email: string;
        business_name: string | null;
        photo_count: number;
        total_bytes: number;
        created_at: string;
      }>;
    }>('/admin/events'),

  adminUpdateEvent: (eventId: string, status: string) =>
    request<{ ok: boolean }>(`/admin/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  adminPlans: () => request<{ plans: SubscriptionPlanDTO[] }>('/admin/plans'),

  adminCreatePlan: (data: Record<string, unknown>) =>
    request<{ plan: SubscriptionPlanDTO }>('/admin/plans', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  adminUpdatePlan: (planId: string, data: Record<string, unknown>) =>
    request<{ plan: SubscriptionPlanDTO }>(`/admin/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  adminPayments: () =>
    request<{
      transactions: Array<{
        id: string;
        reference: string;
        amount_kobo: number;
        currency: string;
        status: string;
        provider: string;
        channel: string | null;
        plan_name: string;
        customer_email: string;
        business_name: string | null;
        created_at: string;
      }>;
      webhooks: Array<{
        id: string;
        provider: string;
        event_type: string;
        reference: string | null;
        signature_valid: number;
        processed_at: string | null;
        created_at: string;
      }>;
    }>('/admin/payments'),

  adminAuditLogs: () =>
    request<{
      logs: Array<{
        id: string;
        actor_user_id: string | null;
        actor_role: string | null;
        customer_id: string | null;
        action: string;
        target_type: string | null;
        target_id: string | null;
        details_json: string | null;
        ip_address: string | null;
        created_at: string;
      }>;
    }>('/admin/audit-logs'),

  adminGetSettings: () =>
    request<{
      brand: BrandConfig;
      opsCosts: { costPerGbNgn: number; bandwidthPerGbNgn: number };
    }>('/admin/settings'),

  adminUpdateSettings: (data: {
    brand?: Partial<BrandConfig>;
    opsCosts?: { costPerGbNgn: number; bandwidthPerGbNgn: number };
  }) =>
    request<{ brand: BrandConfig }>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
};
