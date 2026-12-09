// Structured JSON Logger with automatic recursive PII & Secret Redaction

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'secret',
  'token',
  'authorization',
  'cookie',
  'email',
  'phone',
  'creditcard',
  'cardnumber',
  'cvv',
  'ssn',
  'apikey',
  'privatekey',
  'databaseurl',
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message.replace(/postgresql:\/\/[^\s]+/gi, 'postgresql://[REDACTED]'),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k) ? '[REDACTED]' : sanitizeValue(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') {
    return value.replace(/postgresql:\/\/[^\s]+/gi, 'postgresql://[REDACTED]');
  }
  return value;
}

export function redactPii<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return sanitizeValue(obj, 0) as Record<string, unknown>;
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  const entry: Record<string, unknown> = {
    level,
    timestamp: new Date().toISOString(),
    message,
    service: 'replate-web',
    env: process.env.NODE_ENV || 'development',
  };

  if (context && Object.keys(context).length > 0) {
    entry.context = redactPii(context);
  }

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info: (message: string, context?: Record<string, unknown>) => emit('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => emit('error', message, context),
};
