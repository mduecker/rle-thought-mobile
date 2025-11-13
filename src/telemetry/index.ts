import { trace } from '@opentelemetry/api';

type LogLevel = 'info' | 'warn' | 'error';

type Primitive = string | number | boolean | null | undefined;

// Only plain objects; reject primitives, arrays, and functions (have `length`)
export type DatadogLogContext = { [k: string]: unknown } & object & { length?: never };

const getDatadogTraceContext = (): { 'dd.trace_id': string; 'dd.span_id': string } => {
  const span = trace.getActiveSpan();
  if (!span) {
    return { 'dd.trace_id': '0', 'dd.span_id': '0' };
  }

  const { spanId, traceId } = span.spanContext();

  // Datadog expects decimal trace/span IDs. OTel traceId is 128-bit hex; use lower 64 bits.
  const traceIdEnd = traceId.slice(traceId.length / 2);

  // BigInt conversion must handle hex strings safely
  const toDecimal = (hex: string): string => {
    try {
      return BigInt(`0x${hex}`).toString();
    } catch {
      return '0';
    }
  };

  return {
    'dd.trace_id': toDecimal(traceIdEnd),
    'dd.span_id': toDecimal(spanId),
  };
};

const toSingleLine = (text: string): string => text.replace(/[\r\n]+/g, ' | ');

// Keys that may contain large/base64/binary data that we should not log
const TRIMMED_PLACEHOLDER = 'trimmed' as const;
const BINARY_KEYS_TO_TRIM = [
  'image',
  'image_base64',
  'imagebase64',
  'imagedata',
  'image_data',
  'imagebytes',
  'image_bytes',
  'file',
  'filecontent',
  'file_content',
  'binary',
  'blob',
  'buffer',
  'payloadbytes',
  'payload_bytes',
] as const;

const BINARY_TRIM_KEY_SET = new Set<string>(BINARY_KEYS_TO_TRIM);

const shouldTrimKey = (key: string): boolean => BINARY_TRIM_KEY_SET.has(key.toLowerCase());

const sanitizeForLogging = (input: unknown, seen = new WeakSet<object>()): unknown => {
  if (input === null || typeof input !== 'object') return input;
  if (seen.has(input as object)) return '[Circular]';
  seen.add(input as object);

  if (Array.isArray(input)) {
    return (input as unknown[]).map(v => sanitizeForLogging(v, seen));
  }

  const obj = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (shouldTrimKey(k)) {
      out[k] = TRIMMED_PLACEHOLDER;
      continue;
    }
    out[k] = sanitizeForLogging(v, seen);
  }
  return out;
};

const normalizeUnknown = (value: unknown): Record<string, Primitive> => {
  if (value instanceof Error) {
    const code = (value as unknown as { code?: Primitive }).code;
    const cause = (value as unknown as { cause?: unknown }).cause;
    const causeObj =
      cause instanceof Error
        ? {
            cause_name: cause.name,
            cause_message: cause.message,
            cause_stack: cause.stack ? toSingleLine(cause.stack) : undefined,
          }
        : undefined;

    return {
      error_name: value.name,
      error_message: value.message,
      error_code: typeof code === 'string' || typeof code === 'number' ? code : undefined,
      error_stack: value.stack ? toSingleLine(value.stack) : undefined,
      ...(causeObj || {}),
    };
  }

  if (value === null || value === undefined) {
    return { value: value as null | undefined } as Record<string, Primitive>;
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return { value } as Record<string, Primitive>;
  }

  // For non-Error objects/arrays (and everything else reaching here),
  // serialize once and store under a single primitive field to avoid
  // spreading numeric keys (arrays) or deep objects into the payload.
  try {
    const sanitized = sanitizeForLogging(value);
    const serialized = JSON.stringify(sanitized);
    return { value: serialized ? toSingleLine(serialized) : String(value) };
  } catch {
    return { value: String(value) };
  }
};

const write = (level: LogLevel, message: string, context?: DatadogLogContext, error?: unknown): void => {
  const traceContext = getDatadogTraceContext();
  const errorContext: Record<string, Primitive> | undefined = error !== undefined ? normalizeUnknown(error) : undefined;
  const normalizeContext = (ctx?: DatadogLogContext): Record<string, Primitive> => {
    if (!ctx) return {};
    const sanitized = sanitizeForLogging(ctx) as Record<string, unknown>;
    const out: Record<string, Primitive> = {};
    for (const [key, value] of Object.entries(sanitized)) {
      if (typeof value === 'string') {
        out[key] = toSingleLine(value);
        continue;
      }
      if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) {
        out[key] = value as Primitive;
        continue;
      }
      try {
        out[key] = toSingleLine(JSON.stringify(value));
      } catch {
        out[key] = String(value);
      }
    }
    return out;
  };

  const payload: Record<string, unknown> = {
    level,
    message,
    ...traceContext,
    ...normalizeContext(context),
    ...(errorContext || {}),
  };

  // Single-line JSON for Datadog ingestion
  const line = JSON.stringify(payload);

  // If running in the browser and Datadog Browser Logs is initialized, send to Datadog logs
  // Fallback to console when unavailable (SSR, tests, or not initialized)
  // We intentionally use dynamic access to avoid importing the package in Node bundles
  const isBrowser = typeof window !== 'undefined';
  if (isBrowser && process.env.NODE_ENV !== 'development') {
    try {
      type DatadogLogsLogger = {
        info?: (msg: string, ctx?: Record<string, unknown>) => void;
        warn?: (msg: string, ctx?: Record<string, unknown>) => void;
        error?: (msg: string, ctx?: Record<string, unknown>) => void;
        log?: (msg: string, ctx?: Record<string, unknown>) => void;
      };
      type DatadogLogsGlobal = { logger?: DatadogLogsLogger };
      const globalWithDdLogs = window as unknown as { DD_LOGS?: DatadogLogsGlobal };
      const dd = globalWithDdLogs.DD_LOGS;
      const ddLogger = dd?.logger;
      if (ddLogger) {
        if (level === 'error' && typeof ddLogger.error === 'function') {
          ddLogger.error(message, payload as Record<string, unknown>);
          return;
        }
        if (level === 'warn' && typeof ddLogger.warn === 'function') {
          ddLogger.warn(message, payload as Record<string, unknown>);
          return;
        }
        if (typeof ddLogger.info === 'function') {
          ddLogger.info(message, payload as Record<string, unknown>);
          return;
        }
        if (typeof ddLogger.log === 'function') {
          ddLogger.log(message, payload as Record<string, unknown>);
          return;
        }
      }
    } catch {
      // Ignore and fallback to console
    }
  }

  /* eslint-disable logger/prefer-custom-logger */
  switch (level) {
    case 'info':
      console.info(line);
      return;
    case 'warn':
      console.warn(line);
      return;
    case 'error':
      console.error(line);
  }
};
/* eslint-enable logger/prefer-custom-logger */

export const logger = {
  info: (message: string, context?: DatadogLogContext): void => write('info', message, context),
  warn: (message: string, context?: DatadogLogContext): void => write('warn', message, context),
  error: (message: string, error: unknown | undefined, context?: DatadogLogContext): void =>
    write('error', message, context, error),
};

// Reusable logger type for consumers
export type TelemetryLogger = typeof logger;
