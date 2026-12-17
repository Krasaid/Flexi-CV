export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback defensivo para entornos sin randomUUID.
  const random = Math.random().toString(16).slice(2);
  return `id-${Date.now().toString(16)}-${random}`;
}
