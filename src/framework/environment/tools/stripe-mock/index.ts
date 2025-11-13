import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { StripeMockConfig, StripeMockState } from './types';
import type { Customer, Invoice, Payment, PaymentMethod } from './schema';
import { createCustomerTools } from './tools/customer-tools';
import { createInvoiceTools } from './tools/invoice-tools';
import { createPaymentTools } from './tools/payment-tools';
import { createPaymentMethodTools } from './tools/payment-method-tools';

/**
 * Create a Stripe-inspired payment API mock tool
 *
 * This tool provides in-memory simulation of customers, invoices, payments, and payment methods
 * following Stripe's API patterns.
 *
 * @example
 * ```typescript
 * const stripeMock = createStripeMockTool({
 *   episodeId: 'ep_123',
 *   seedData: {
 *     customers: [{ id: 'cus_001', name: 'Acme Corp', ... }],
 *     invoices: [],
 *     payments: [],
 *     paymentMethods: []
 *   }
 * });
 *
 * await stripeMock.lifecycle.init();
 * // Use stripeMock.tools in your agent
 * ```
 */
export const createStripeMockTool = (config: StripeMockConfig): StatefulToolFactory<StripeMockState> => {
  // Validate config
  if (!config.episodeId) {
    throw new Error('episodeId is required');
  }

  // Initialize storage (empty until init() is called)
  const customers = new Map<string, Customer>();
  const invoices = new Map<string, Invoice>();
  const payments = new Map<string, Payment>();
  const paymentMethods = new Map<string, PaymentMethod>();

  // Create state object
  const state: StripeMockState = {
    customers,
    invoices,
    payments,
    paymentMethods,
    config,
  };

  // Load seed data into state
  const loadSeedData = () => {
    const { seedData } = config;
    if (!seedData) return;

    // Deep clone to avoid mutations to original seed data
    seedData.customers?.forEach(c => customers.set(c.id, { ...c }));
    seedData.invoices?.forEach(i =>
      invoices.set(i.id, {
        ...i,
        lines: i.lines.map(l => ({ ...l })),
      })
    );
    seedData.payments?.forEach(p => payments.set(p.id, { ...p }));
    seedData.paymentMethods?.forEach(pm => paymentMethods.set(pm.id, { ...pm }));

    console.log(
      `[StripeMock:${config.episodeId}] Loaded ${customers.size} customers, ${invoices.size} invoices, ${payments.size} payments`
    );
  };

  // Build all tools
  const customerTools = createCustomerTools(state);
  const invoiceTools = createInvoiceTools(state);
  const paymentTools = createPaymentTools(state);
  const paymentMethodTools = createPaymentMethodTools(state);

  return {
    tools: {
      ...customerTools,
      ...invoiceTools,
      ...paymentTools,
      ...paymentMethodTools,
    },
    lifecycle: {
      init: async () => {
        loadSeedData();
      },
      reset: async () => {
        customers.clear();
        invoices.clear();
        payments.clear();
        paymentMethods.clear();
        // Reload seed data for fresh state
        loadSeedData();
      },
      getState: () => state,
    },
  };
};

// Re-export types for consumers
export type { StripeMockConfig, StripeMockSeedData, StripeMockState } from './types';
export * from './schema';
