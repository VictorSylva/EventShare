import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { BrandConfig, SubscriptionPlanDTO } from '@eventshare/shared';
import { api } from '../lib/api';

const fallbackBrand: BrandConfig = {
  brandName: 'EventShare',
  tagline: 'Every guest perspective, collected effortlessly.',
  primaryColor: '#181615',
  accentColor: '#B45309',
  supportEmail: 'support@eventshare.app',
  currency: 'NGN',
  logoText: 'EventShare',
  logoUrl: null,
  footerNote: 'Crafted for unforgettable celebrations & live event galleries.',
};

interface BrandContextValue {
  brand: BrandConfig;
  plans: SubscriptionPlanDTO[];
  paymentMode: 'paystack' | 'mock';
  loading: boolean;
  refreshConfig: () => Promise<void>;
}

const BrandContext = createContext<BrandContextValue>({
  brand: fallbackBrand,
  plans: [],
  paymentMode: 'mock',
  loading: true,
  refreshConfig: async () => {},
});

export function BrandProvider({ children }: { children: React.ReactNode }) {
  const [brand, setBrand] = useState<BrandConfig>(fallbackBrand);
  const [plans, setPlans] = useState<SubscriptionPlanDTO[]>([]);
  const [paymentMode, setPaymentMode] = useState<'paystack' | 'mock'>('mock');
  const [loading, setLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await api.getPublicConfig();
      setBrand(data.brand);
      setPlans(data.plans);
      setPaymentMode(data.paymentMode);
      document.documentElement.style.setProperty('--brand-primary', data.brand.primaryColor);
      document.documentElement.style.setProperty('--brand-accent', data.brand.accentColor);
      document.title = `${data.brand.brandName} — QR Event Photo Sharing`;
    } catch {
      // Keep fallback brand if offline during initial boot
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  return (
    <BrandContext.Provider value={{ brand, plans, paymentMode, loading, refreshConfig }}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  return useContext(BrandContext);
}
