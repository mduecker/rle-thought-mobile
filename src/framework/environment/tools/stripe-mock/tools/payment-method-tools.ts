import { tool } from 'ai';
import { z } from 'zod';
import { uid } from 'radash';
import type { StripeMockState } from '../types';
import type { PaymentMethod } from '../schema';
import { PaymentMethodCreateSchema, createError, createSuccess, ERROR_CODES } from '../schema';

export const createPaymentMethodTools = (state: StripeMockState) => {
  const { customers, paymentMethods } = state;

  return {
    createPaymentMethod: tool({
      description: 'Create a payment method (card, bank account, or cash) attached to a customer.',
      inputSchema: PaymentMethodCreateSchema,
      execute: async params => {
        // Validate customer exists
        const customer = customers.get(params.customer);
        if (!customer) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such customer: ${params.customer}`, 'customer');
        }

        // Create payment method
        const paymentMethod: PaymentMethod = {
          id: `pm_${uid(16)}`,
          customer: params.customer,
          type: params.type,
          created: Date.now(),
          metadata: params.metadata || {},
        };

        // Add type-specific details
        if (params.type === 'card' && params.card) {
          paymentMethod.card = {
            last4: params.card.last4,
            brand: params.card.brand,
            exp_month: params.card.exp_month,
            exp_year: params.card.exp_year,
          };
        } else if (params.type === 'bank_account' && params.bank_account) {
          paymentMethod.bank_account = {
            last4: params.bank_account.last4,
            bank_name: params.bank_account.bank_name,
          };
        }

        paymentMethods.set(paymentMethod.id, paymentMethod);

        return createSuccess(paymentMethod);
      },
    }),

    getPaymentMethod: tool({
      description: 'Retrieve a payment method by ID.',
      inputSchema: z.object({
        payment_method: z.string().regex(/^pm_/, 'Invalid payment method ID format'),
      }),
      execute: async ({ payment_method: paymentMethodId }) => {
        const paymentMethod = paymentMethods.get(paymentMethodId);

        if (!paymentMethod) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such payment method: ${paymentMethodId}`, 'payment_method');
        }

        return createSuccess(paymentMethod);
      },
    }),
  };
};
