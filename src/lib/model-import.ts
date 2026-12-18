export function filterModelIds(models: ReadonlyArray<string>, query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...models];
  return models.filter((id) => id.toLowerCase().includes(needle));
}

export function buildProviderNameForModel(
  baseName: string,
  baseUrl: string,
  modelId: string
): string {
  const cleanBase = baseName.trim();
  const shortModel = modelId.includes('/') ? modelId.split('/').pop() || modelId : modelId;

  let prefix = cleanBase;
  if (!prefix) {
    try {
      const host = new URL(baseUrl).hostname.replace(/^www\./, '');
      const mainPart = host.split('.')[0] || 'Provider';
      prefix = mainPart.charAt(0).toUpperCase() + mainPart.slice(1);
    } catch {
      prefix = 'Provider';
    }
  }

  const combined = `${prefix} · ${shortModel}`;
  if (combined.length <= 60) {
    return combined;
  }

  const maxModelLen = Math.max(12, 60 - prefix.length - 3);
  if (prefix.length <= 40) {
    return `${prefix} · ${shortModel.slice(0, maxModelLen)}`.slice(0, 60);
  }
  return shortModel.slice(0, 60);
}
