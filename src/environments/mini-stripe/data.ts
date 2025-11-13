import type { StripeMockSeedData } from '@packages/rle/framework/environment/tools/stripe-mock';

/**
 * Default seed data for mini-stripe example environment
 *
 * Provides realistic sample data for testing and demonstrations
 */
export const MINI_STRIPE_SEED_DATA: StripeMockSeedData = {
  customers: [
    {
      id: 'cus_sample001',
      name: 'Acme Corporation',
      email: 'billing@acme.com',
      balance: 0,
      currency: 'usd',
      metadata: { industry: 'technology', size: 'large' },
      created: 1640000000000,
    },
    {
      id: 'cus_sample002',
      name: 'Tech Startup Inc',
      email: 'billing@techstartup.io',
      balance: -540000, // Owes $5,400
      currency: 'usd',
      metadata: { industry: 'technology', size: 'startup' },
      created: 1640000000000,
    },
  ],

  invoices: [
    {
      id: 'in_sample001',
      customer: 'cus_sample001',
      status: 'draft',
      currency: 'usd',
      lines: [
        {
          id: 'li_sample001',
          description: 'Website Development',
          quantity: 1,
          unit_amount: 500000, // $5,000.00
          amount: 500000,
        },
      ],
      subtotal: 500000,
      tax: 40000, // 8% = $400
      total: 540000,
      amount_paid: 0,
      amount_due: 540000,
      created: 1640000000000,
      due_date: 1642592000000, // 30 days later
      finalized_at: null,
      paid_at: null,
      metadata: {},
    },
    {
      id: 'in_sample002',
      customer: 'cus_sample002',
      status: 'open', // Already finalized
      currency: 'usd',
      lines: [
        {
          id: 'li_sample002',
          description: 'Consulting Services',
          quantity: 3,
          unit_amount: 150000, // $1,500.00 each
          amount: 450000, // $4,500.00 total
        },
      ],
      subtotal: 450000,
      tax: 36000, // 8% = $360
      total: 486000,
      amount_paid: 0,
      amount_due: 486000,
      created: 1640000000000,
      due_date: 1642592000000,
      finalized_at: 1640000000000,
      paid_at: null,
      metadata: {},
    },
  ],

  paymentMethods: [
    {
      id: 'pm_sample001',
      customer: 'cus_sample001',
      type: 'card',
      card: {
        last4: '4242',
        brand: 'visa',
        exp_month: 12,
        exp_year: 2025,
      },
      created: 1640000000000,
      metadata: {},
    },
    {
      id: 'pm_sample002',
      customer: 'cus_sample002',
      type: 'card',
      card: {
        last4: '5555',
        brand: 'mastercard',
        exp_month: 6,
        exp_year: 2026,
      },
      created: 1640000000000,
      metadata: {},
    },
  ],

  payments: [],
};
