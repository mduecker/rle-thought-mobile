import type { SpanProcessor } from '@opentelemetry/sdk-trace-base';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { logger } from '@packages/telemetry';
import { BraintrustSpanProcessor } from 'braintrust';

/**
 * Initialize OpenTelemetry with Braintrust exporter
 * This captures AI SDK telemetry and sends it to Braintrust for observability
 */
const initializeInstrumentation = () => {
  // Only initialize Braintrust if API key is configured
  if (!process.env.BRAINTRUST_API_KEY) {
    logger.info('Braintrust API key not configured - skipping instrumentation');
    return null;
  }

  try {
    const sdk = new NodeSDK({
      spanProcessors: [
        new BraintrustSpanProcessor({
          parent: 'project_name:hai-rle',
          filterAISpans: true,
        }) as unknown as SpanProcessor,
      ],
    });

    sdk.start();

    // Handle graceful shutdown
    const shutdown = async () => {
      try {
        await sdk.shutdown();
        logger.info('OpenTelemetry SDK shut down successfully');
      } catch (error) {
        logger.error('Error shutting down OpenTelemetry SDK', error);
      }
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

    return sdk;
  } catch (error) {
    logger.warn('Failed to initialize Braintrust instrumentation - continuing without it');
    logger.error('Instrumentation error:', error);
    return null;
  }
};

// Initialize and export the SDK
export const sdk = initializeInstrumentation();
