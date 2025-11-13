import { z } from 'zod';

export type PaymentStatus = 'succeeded' | 'failed' | 'pending';

/**
 * Represents a payment toward an invoice
 */
export interface Payment {
  id: string; // Format: "pay_xxxxx"
  invoice: string; // Invoice ID
  customer: string; // Customer ID
  amount: number; // Amount in cents
  currency: string; // ISO currency code
  status: PaymentStatus; // Payment status
  payment_method: string | null; // Payment method ID (if used)
  created: number; // Unix timestamp (milliseconds)
  metadata: Record<string, any>;
}

export const PaymentCreateSchema = z.object({
  invoice: z.string().regex(/^in_/, { message: 'Invalid invoice ID format' }),
  amount: z.number().int().positive({ message: 'Amount must be positive' }),
  payment_method: z.string().regex(/^pm_/).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type PaymentCreateInput = z.infer<typeof PaymentCreateSchema>;
