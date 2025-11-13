import { tool } from 'ai';
import { z } from 'zod';
import { uid } from 'radash';
import type { StripeMockState } from '../types';
import type { Payment } from '../schema';
import { PaymentCreateSchema, createError, createSuccess, ERROR_CODES } from '../schema';

export const createPaymentTools = (state: StripeMockState) => {
  const { customers, invoices, payments, paymentMethods } = state;

  return {
    createPayment: tool({
      description:
        'Create a payment toward an invoice. The payment amount is applied to the invoice, updating balances. If the invoice is fully paid, its status changes to paid.',
      inputSchema: PaymentCreateSchema,
      execute: async params => {
        // Validate invoice exists
        const invoice = invoices.get(params.invoice);
        if (!invoice) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such invoice: ${params.invoice}`, 'invoice');
        }

        // Validate invoice is open
        if (invoice.status !== 'open') {
          return createError(
            ERROR_CODES.INVALID_STATE,
            `Invoice must be open to accept payments. Current status: ${invoice.status}`,
            'invoice'
          );
        }

        // Validate amount <= amount_due
        if (params.amount > invoice.amount_due) {
          return createError(
            ERROR_CODES.INVALID_AMOUNT,
            `Payment amount (${params.amount}) exceeds amount due (${invoice.amount_due})`,
            'amount'
          );
        }

        // Validate payment method exists (if provided)
        if (params.payment_method) {
          const paymentMethod = paymentMethods.get(params.payment_method);
          if (!paymentMethod) {
            return createError(
              ERROR_CODES.RESOURCE_MISSING,
              `No such payment method: ${params.payment_method}`,
              'payment_method'
            );
          }

          // Validate payment method belongs to customer
          if (paymentMethod.customer !== invoice.customer) {
            return createError(
              ERROR_CODES.PARAMETER_INVALID,
              'Payment method does not belong to the invoice customer',
              'payment_method'
            );
          }
        }

        // Create payment
        const payment: Payment = {
          id: `pay_${uid(16)}`,
          invoice: params.invoice,
          customer: invoice.customer,
          amount: params.amount,
          currency: invoice.currency,
          status: 'succeeded',
          payment_method: params.payment_method || null,
          created: Date.now(),
          metadata: params.metadata || {},
        };

        // Update invoice
        invoice.amount_paid += payment.amount;
        invoice.amount_due -= payment.amount;

        // Mark as paid if fully paid
        if (invoice.amount_due === 0) {
          invoice.status = 'paid';
          invoice.paid_at = Date.now();
        }

        // Update customer balance (negative balance = owes money)
        const customer = customers.get(invoice.customer);
        if (customer) {
          customer.balance -= payment.amount;
        }

        // Store payment
        payments.set(payment.id, payment);

        return createSuccess(payment);
      },
    }),

    getPayment: tool({
      description: 'Retrieve a payment by ID.',
      inputSchema: z.object({
        payment: z.string().regex(/^pay_/, 'Invalid payment ID format'),
      }),
      execute: async ({ payment: paymentId }) => {
        const payment = payments.get(paymentId);

        if (!payment) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such payment: ${paymentId}`, 'payment');
        }

        return createSuccess(payment);
      },
    }),
  };
};
