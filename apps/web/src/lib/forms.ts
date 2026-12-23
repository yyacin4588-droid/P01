/** Builds a session-scoped draft key that always includes tenant/project scope. */
export function scopedDraftKey(parts: readonly (string | undefined)[]): string {
  return ['p01-draft', ...parts.map((part) => part ?? 'none')].join(':');
}

/** Reads a draft restricted to keys present in the form defaults schema. */
export function readFormDraft<T extends object>(key: string, defaults: T): Partial<T> | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const allowed: Record<string, unknown> = {};
    for (const field of Object.keys(defaults as Record<string, unknown>)) {
      if (field in record) {
        allowed[field] = record[field];
      }
    }
    return Object.keys(allowed).length > 0 ? (allowed as Partial<T>) : null;
  } catch {
    return null;
  }
}

export function writeFormDraft(key: string, values: unknown): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Storage can be unavailable (private mode/quota); the form still works in memory.
  }
}

export function clearFormDraft(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Storage can be unavailable; nothing to clear.
  }
}

/**
 * Moves focus to the first invalid field after validation and keeps it visible
 * inside the dialog or mobile viewport.
 */
export function focusFirstInvalidField(
  form: HTMLFormElement | null,
  errorNames: readonly string[] = [],
): void {
  window.requestAnimationFrame(() => {
    if (!form) {
      return;
    }
    let target = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!target) {
      for (const name of errorNames) {
        const element = form.elements.namedItem(name);
        if (element instanceof HTMLElement) {
          target = element;
          break;
        }
      }
    }
    if (!target) {
      return;
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
  });
}
