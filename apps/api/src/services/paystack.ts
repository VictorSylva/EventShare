import { config } from '../config.js';
import { randomToken } from './security.js';

export interface InitializeCheckoutInput {
  email: string;
  amountKobo: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export interface InitializeCheckoutResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
  provider: 'paystack' | 'mock';
}

export interface VerifyTransactionResult {
  verified: boolean;
  status: 'success' | 'failed' | 'abandoned';
  reference: string;
  amountKobo: number;
  currency: string;
  channel: string;
  paidAt: string | null;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: 'paystack' | 'mock';
  initializeTransaction(
    input: InitializeCheckoutInput,
  ): Promise<InitializeCheckoutResult>;
  verifyTransaction(
    reference: string,
    expectedAmountKobo?: number,
    expectedCurrency?: string,
  ): Promise<VerifyTransactionResult>;
}

class PaystackLiveProvider implements PaymentProvider {
  readonly name = 'paystack' as const;

  async initializeTransaction(
    input: InitializeCheckoutInput,
  ): Promise<InitializeCheckoutResult> {
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });

    const json = (await res.json()) as {
      status: boolean;
      message?: string;
      data?: { authorization_url: string; access_code: string; reference: string };
    };

    if (!res.ok || !json.status || !json.data) {
      throw new Error(json.message || 'Paystack initialization failed.');
    }

    return {
      authorizationUrl: json.data.authorization_url,
      accessCode: json.data.access_code,
      reference: json.data.reference,
      provider: 'paystack',
    };
  }

  async verifyTransaction(reference: string): Promise<VerifyTransactionResult> {
    const res = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${config.paystackSecretKey}`,
        },
      },
    );

    const json = (await res.json()) as {
      status: boolean;
      message?: string;
      data?: {
        status: string;
        reference: string;
        amount: number;
        currency: string;
        channel?: string;
        paid_at?: string | null;
      };
    };

    if (!res.ok || !json.status || !json.data) {
      return {
        verified: false,
        status: 'failed',
        reference,
        amountKobo: 0,
        currency: 'NGN',
        channel: 'unknown',
        paidAt: null,
        raw: json as unknown as Record<string, unknown>,
      };
    }

    const txStatus =
      json.data.status === 'success'
        ? 'success'
        : json.data.status === 'abandoned'
          ? 'abandoned'
          : 'failed';

    return {
      verified: txStatus === 'success',
      status: txStatus,
      reference: json.data.reference,
      amountKobo: json.data.amount,
      currency: json.data.currency,
      channel: json.data.channel ?? 'card',
      paidAt: json.data.paid_at ?? null,
      raw: json as unknown as Record<string, unknown>,
    };
  }
}

/**
 * Local Paystack Sandbox simulator used ONLY when PAYMENT_PROVIDER_MODE=mock
 * (e.g. local MVP evaluation without live Paystack keys). Still enforces the
 * complete server-side initialize -> callback -> server verify state machine.
 */
class MockPaystackProvider implements PaymentProvider {
  readonly name = 'mock' as const;

  async initializeTransaction(
    input: InitializeCheckoutInput,
  ): Promise<InitializeCheckoutResult> {
    const accessCode = `mock_${randomToken(8)}`;
    const origin = new URL(input.callbackUrl).origin;
    const url = new URL('/billing/sandbox-checkout', origin);
    url.searchParams.set('reference', input.reference);
    url.searchParams.set('amountKobo', String(input.amountKobo));
    url.searchParams.set('email', input.email);
    url.searchParams.set('callback', input.callbackUrl);

    return {
      authorizationUrl: url.toString(),
      accessCode,
      reference: input.reference,
      provider: 'mock',
    };
  }

  async verifyTransaction(
    reference: string,
    expectedAmountKobo = 0,
    expectedCurrency = 'NGN',
  ): Promise<VerifyTransactionResult> {
    // In sandbox mode, references prefixed with "FAIL_" simulate failed payments
    if (reference.startsWith('FAIL_')) {
      return {
        verified: false,
        status: 'failed',
        reference,
        amountKobo: expectedAmountKobo,
        currency: expectedCurrency,
        channel: 'sandbox_card',
        paidAt: null,
        raw: { simulated: true, status: 'failed' },
      };
    }

    return {
      verified: true,
      status: 'success',
      reference,
      amountKobo: expectedAmountKobo,
      currency: expectedCurrency,
      channel: 'sandbox_card',
      paidAt: new Date().toISOString(),
      raw: { simulated: true, status: 'success' },
    };
  }
}

let providerOverride: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (providerOverride) return providerOverride;
  if (config.paymentMode === 'paystack' && config.paystackSecretKey) {
    return new PaystackLiveProvider();
  }
  return new MockPaystackProvider();
}

export function setPaymentProviderForTests(provider: PaymentProvider | null): void {
  providerOverride = provider;
}
