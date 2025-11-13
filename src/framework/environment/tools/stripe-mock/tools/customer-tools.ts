import { tool } from 'ai';
import { z } from 'zod';
import { uid } from 'radash';
import type { StripeMockState } from '../types';
import type { Customer } from '../schema';
import { CustomerCreateSchema, CustomerUpdateSchema, createError, createSuccess, ERROR_CODES } from '../schema';

export const createCustomerTools = (state: StripeMockState) => {
  const { customers, config } = state;

  return {
    createCustomer: tool({
      description: 'Create a new customer with name and email. Returns the customer object with generated ID.',
      inputSchema: CustomerCreateSchema,
      execute: async params => {
        // Validation happens automatically via Zod schema

        // Check for duplicate email
        const existingCustomer = Array.from(customers.values()).find(
          c => c.email.toLowerCase() === params.email.toLowerCase()
        );

        if (existingCustomer) {
          return createError(ERROR_CODES.RESOURCE_CONFLICT, `Customer with email ${params.email} already exists`, 'email');
        }

        // Create customer
        const customer: Customer = {
          id: `cus_${uid(16)}`,
          name: params.name,
          email: params.email,
          balance: 0,
          currency: params.currency || config.currency || 'usd',
          metadata: params.metadata || {},
          created: Date.now(),
        };

        customers.set(customer.id, customer);

        return createSuccess(customer);
      },
    }),

    getCustomer: tool({
      description: 'Retrieve a customer by ID.',
      inputSchema: z.object({
        customer: z.string().regex(/^cus_/, 'Invalid customer ID format'),
      }),
      execute: async ({ customer: customerId }) => {
        const customer = customers.get(customerId);

        if (!customer) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such customer: ${customerId}`, 'customer');
        }

        return createSuccess(customer);
      },
    }),

    updateCustomer: tool({
      description: 'Update customer details (name, email, metadata).',
      inputSchema: CustomerUpdateSchema,
      execute: async params => {
        const customer = customers.get(params.customer);

        if (!customer) {
          return createError(ERROR_CODES.RESOURCE_MISSING, `No such customer: ${params.customer}`, 'customer');
        }

        // Check email uniqueness if changing email
        if (params.email && params.email !== customer.email) {
          const existingCustomer = Array.from(customers.values()).find(
            c => c.email.toLowerCase() === params.email!.toLowerCase()
          );

          if (existingCustomer) {
            return createError(ERROR_CODES.RESOURCE_CONFLICT, `Customer with email ${params.email} already exists`, 'email');
          }
        }

        // Update customer
        if (params.name) customer.name = params.name;
        if (params.email) customer.email = params.email;
        if (params.metadata) customer.metadata = { ...customer.metadata, ...params.metadata };

        return createSuccess(customer);
      },
    }),
  };
};
