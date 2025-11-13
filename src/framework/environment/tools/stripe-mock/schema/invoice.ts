import { z } from 'zod';

export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'void';

export interface InvoiceLineItem {
  id: string; // Format: "li_xxxxx"
  description: string; // Line item description
  quantity: number; // Quantity (default: 1)
  unit_amount: number; // Price per unit in cents
  amount: number; // quantity × unit_amount
}

/**
 * Represents a bill sent to a customer
 */
export interface Invoice {
  id: string; // Format: "in_xxxxx"
  customer: string; // Customer ID
  status: InvoiceStatus; // Current status
  currency: string; // ISO currency code

  // Line items
  lines: InvoiceLineItem[];

  // Amounts (all in cents)
  subtotal: number; // Sum of line items
  tax: number; // Tax amount
  total: number; // Subtotal + tax
  amount_paid: number; // Amount paid so far
  amount_due: number; // Remaining balance

  // Dates (Unix timestamps in milliseconds)
  created: number;
  due_date: number | null;
  finalized_at: number | null; // When moved from draft to open
  paid_at: number | null; // When fully paid

  metadata: Record<string, any>;
}

/**
 * Status transition rules:
 * - draft → open (finalize)
 * - draft → void (cancel)
 * - open → paid (when amount_due reaches 0)
 * - open → void (cancel)
 */

export const InvoiceLineItemSchema = z.object({
  description: z.string().min(1, { message: 'Description required' }).max(500, { message: 'Description too long' }),
  quantity: z.number().int().positive({ message: 'Quantity must be positive' }).optional(),
  unit_amount: z.number().int().positive({ message: 'Unit amount must be positive' }),
});

export const InvoiceCreateSchema = z.object({
  customer: z.string().regex(/^cus_/, { message: 'Invalid customer ID format' }),
  lines: z.array(InvoiceLineItemSchema).min(1, { message: 'At least one line item required' }),
  tax: z.number().int().nonnegative({ message: 'Tax cannot be negative' }).optional(),
  due_date: z.number().int().positive().optional(),
  currency: z.enum(['usd', 'eur', 'gbp']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type InvoiceCreateInput = z.infer<typeof InvoiceCreateSchema>;
