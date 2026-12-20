/**
 * Privacy-first structured logger for MediRefill.
 *
 * CRITICAL HEALTH-DATA RULE:
 * Never log patient medicine names, dosage schedules, notes, medical conditions,
 * passwords, tokens, or raw personal contact details in plain text.
 */

const BLOCKED_KEYS = new Set([
  'brandname',
  'genericname',
  'medicinename',
  'medicine',
  'medicines',
  'dosageschedule',
  'dosage',
  'notes',
  'medicalnotes',
  'password',
  'passwordhash',
  'token',
  'secret',
  'authorization',
  'cookie',
  'email',
  'phone',
  'body',
  'html',
  'text',
]);

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return `[Array(${value.length})]`;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalized = k.toLowerCase().replace(/[_-]/g, '');
      if (BLOCKED_KEYS.has(normalized)) {
        out[k] = '[REDACTED_SENSITIVE]';
      } else {
        out[k] = sanitizeMeta(v, depth + 1);
      }
    }
    return out;
  }
  return '[UNSERIALIZABLE]';
}

type LogLevel = 'info' | 'warn' | 'error';

function emit(level: LogLevel, event: string, meta?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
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
  info: (event: string, meta?: Record<string, unknown>) => emit('info', event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => emit('warn', event, meta),
  error: (event: string, meta?: Record<string, unknown>) => emit('error', event, meta),
  sanitizeMeta,
};
