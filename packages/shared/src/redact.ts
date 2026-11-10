const SENSITIVE_KEY_PATTERN = /password|secret|token|backup|authorization|api[-_]?key|cookie/i;

export function redactRecord(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redactRecord(entry));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : redactRecord(entry);
    }
    return result;
  }
  return value;
}
