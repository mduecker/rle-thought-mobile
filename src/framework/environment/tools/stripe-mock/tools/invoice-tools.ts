import { tool } from 'ai';
import { z } from 'zod';
import { uid } from 'radash';
import type { StripeMockState } from '../types';
import type { Invoice, InvoiceLineItem } from '../schema';
import { InvoiceCreateSchema, createError, createSuccess, ERROR_CODES } from '../schema';

export const createInvoiceTools = (state: StripeMockState) => {
  const { customers, invoices } = state;

  return {
    createInvoice: tool({
      description: 'Create a new invoice with line items. Invoice starts in draft status.',
      inputSchema: InvoiceCreateSchema,
      execute: async params => {
        // Validate customer exists
        const customer = customers.get(params.customer);
        if (!customer) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such customer: ${params.customer}`, 'customer');
        }

        // Generate line item IDs and calculate amounts
        const lines: InvoiceLineItem[] = params.lines.map(line => {
          const quantity = line.quantity ?? 1;
          const amount = quantity * line.unit_amount;
          return {
            id: `li_${uid(16)}`,
            description: line.description,
            quantity,
            unit_amount: line.unit_amount,
            amount,
          };
        });

        // Calculate totals
        const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
        const tax = params.tax || 0;
        const total = subtotal + tax;

        // Create invoice
        const invoice: Invoice = {
          id: `in_${uid(16)}`,
          customer: params.customer,
          status: 'draft',
          currency: params.currency || customer.currency,
          lines,
          subtotal,
          tax,
          total,
          amount_paid: 0,
          amount_due: total,
          created: Date.now(),
          due_date: params.due_date || null,
          finalized_at: null,
          paid_at: null,
          metadata: params.metadata || {},
        };

        invoices.set(invoice.id, invoice);

        return createSuccess(invoice);
      },
    }),

    getInvoice: tool({
      description: 'Retrieve an invoice by ID.',
      inputSchema: z.object({
        invoice: z.string().regex(/^in_/, 'Invalid invoice ID format'),
      }),
      execute: async ({ invoice: invoiceId }) => {
        const invoice = invoices.get(invoiceId);

        if (!invoice) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such invoice: ${invoiceId}`, 'invoice');
        }

        return createSuccess(invoice);
      },
    }),

    finalizeInvoice: tool({
      description: 'Finalize an invoice, changing status from draft to open. Once finalized, the invoice cannot be edited.',
      inputSchema: z.object({
        invoice: z.string().regex(/^in_/, 'Invalid invoice ID format'),
      }),
      execute: async ({ invoice: invoiceId }) => {
        const invoice = invoices.get(invoiceId);

        if (!invoice) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such invoice: ${invoiceId}`, 'invoice');
        }

        if (invoice.status !== 'draft') {
          return createError(
            ERROR_CODES.INVALID_STATE,
            `Invoice must be in draft status to finalize. Current status: ${invoice.status}`,
            'invoice'
          );
        }

        // Update status and set finalized timestamp
        invoice.status = 'open';
        invoice.finalized_at = Date.now();

        return createSuccess(invoice);
      },
    }),

    voidInvoice: tool({
      description: 'Void an invoice, marking it as canceled. Only draft or open invoices with no payments can be voided.',
      inputSchema: z.object({
        invoice: z.string().regex(/^in_/, 'Invalid invoice ID format'),
      }),
      execute: async ({ invoice: invoiceId }) => {
        const invoice = invoices.get(invoiceId);

        if (!invoice) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such invoice: ${invoiceId}`, 'invoice');
        }

        if (invoice.status !== 'draft' && invoice.status !== 'open') {
          return createError(
            ERROR_CODES.INVALID_STATE,
            `Invoice cannot be voided. Current status: ${invoice.status}`,
            'invoice'
          );
        }

        if (invoice.amount_paid > 0) {
          return createError(
            ERROR_CODES.INVALID_STATE,
            'Cannot void invoice with payments. Invoice has been partially or fully paid.',
            'invoice'
          );
        }

        // Update status to void
        invoice.status = 'void';

        return createSuccess(invoice);
      },
    }),
  };
};
