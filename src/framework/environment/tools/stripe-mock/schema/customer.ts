import { z } from 'zod';

/**
 * Represents a business or individual customer
 */
export interface Customer {
  id: string; // Format: "cus_xxxxx"
  name: string; // Customer name (required)
  email: string; // Email address (required, unique)
  balance: number; // Current balance in cents (negative = owes money)
  currency: string; // ISO currency code (default: "usd")
  metadata: Record<string, any>; // Custom key-value data
  created: number; // Unix timestamp (milliseconds)
}

/**
 * Zod schema for validating customer creation
 */
export const CustomerCreateSchema = z.object({
  name: z.string().min(1, { message: 'Name is required' }).max(200, { message: 'Name too long' }),
  email: z.string().email({ message: 'Invalid email format' }),
  currency: z.enum(['usd', 'eur', 'gbp']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

/**
 * Zod schema for validating customer updates
 */
export const CustomerUpdateSchema = z.object({
  customer: z.string().regex(/^cus_/, { message: 'Invalid customer ID format' }),
  name: z.string().min(1).max(200).optional(),
  email: z.string().email().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type CustomerCreateInput = z.infer<typeof CustomerCreateSchema>;
export type CustomerUpdateInput = z.infer<typeof CustomerUpdateSchema>;
