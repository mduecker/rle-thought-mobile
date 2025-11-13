import type { Customer, Invoice, Payment, PaymentMethod } from './schema';

/**
 * Configuration for creating a Stripe mock tool instance
 */
export interface StripeMockConfig {
  /** Unique episode identifier for state isolation */
  episodeId: string;

  /** Optional seed data to initialize the tool with */
  seedData?: StripeMockSeedData;

  /** Default currency (defaults to 'usd') */
  currency?: 'usd' | 'eur' | 'gbp';

  /** Optional feature flags */
  features?: {
    enablePaymentMethods?: boolean; // Default: true
    enableTax?: boolean; // Default: true
  };
}

/**
 * Seed data structure for initializing tool state
 */
export interface StripeMockSeedData {
  customers?: Customer[];
  invoices?: Invoice[];
  payments?: Payment[];
  paymentMethods?: PaymentMethod[];
}

/**
 * Internal state maintained by the tool
 */
export interface StripeMockState {
  customers: Map<string, Customer>;
  invoices: Map<string, Invoice>;
  payments: Map<string, Payment>;
  paymentMethods: Map<string, PaymentMethod>;
  config: StripeMockConfig;
}
