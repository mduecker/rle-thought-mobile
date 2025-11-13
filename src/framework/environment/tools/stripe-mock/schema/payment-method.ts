import { z } from 'zod';

export type PaymentMethodType = 'card' | 'bank_account' | 'cash';

export interface PaymentMethod {
  id: string; // Format: "pm_xxxxx"
  customer: string; // Customer ID
  type: PaymentMethodType; // Payment method type

  // Type-specific details
  card?: {
    last4: string; // Last 4 digits
    brand: string; // visa, mastercard, amex
    exp_month: number; // 1-12
    exp_year: number; // YYYY
  };

  bank_account?: {
    last4: string;
    bank_name: string;
  };

  created: number;
  metadata: Record<string, any>;
}

const CardSchema = z.object({
  last4: z
    .string()
    .length(4, { message: 'last4 must be exactly 4 digits' })
    .regex(/^\d+$/, { message: 'last4 must be numeric' }),
  brand: z.enum(['visa', 'mastercard', 'amex', 'discover']),
  exp_month: z.number().int().min(1).max(12),
  exp_year: z.number().int().min(new Date().getFullYear()),
});

const BankAccountSchema = z.object({
  last4: z.string().length(4).regex(/^\d+$/),
  bank_name: z.string().min(1),
});

export const PaymentMethodCreateSchema = z
  .object({
    customer: z.string().regex(/^cus_/),
    type: z.enum(['card', 'bank_account', 'cash']),
    card: CardSchema.optional(),
    bank_account: BankAccountSchema.optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  .refine(
    data => {
      if (data.type === 'card') return !!data.card;
      if (data.type === 'bank_account') return !!data.bank_account;
      return true;
    },
    { message: 'card details required when type is card' }
  );

export type PaymentMethodCreateInput = z.infer<typeof PaymentMethodCreateSchema>;
