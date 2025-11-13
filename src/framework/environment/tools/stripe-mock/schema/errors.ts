/**
 * Stripe-style error structure
 */
export interface StripeError {
  error: {
    code: string; // Machine-readable error code
    message: string; // Human-readable message
    type: string; // Error category
    param?: string; // Parameter that caused error (optional)
  };
}

/**
 * Standard error codes
 */
export const ERROR_CODES = {
  RESOURCE_MISSING: 'resource_missing',
  RESOURCE_CONFLICT: 'resource_conflict',
  INVALID_STATE: 'invalid_state',
  INVALID_AMOUNT: 'invalid_amount',
  PARAMETER_INVALID: 'parameter_invalid',
  INVALID_REQUEST: 'invalid_request_error',
} as const;

/**
 * Helper to create standardized error responses
 */
export const createError = (code: string, message: string, param?: string): StripeError => ({
  error: {
    code,
    type: 'invalid_request_error',
    message,
    ...(param && { param }),
  },
});

/**
 * Helper to create success responses
 */
export const createSuccess = <T>(data: T) => ({
  success: true as const,
  data,
});
