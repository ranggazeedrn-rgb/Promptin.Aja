export class StorageUnavailableError extends Error {
  readonly statusCode = 503;

  constructor(message = 'Penyimpanan server sedang tidak tersedia. Coba lagi sebentar.') {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

export interface FirestoreRetryOptions {
  attempts?: number;
  baseDelayMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withFirestoreRetry<T>(
  opName: string,
  fn: () => Promise<T>,
  options: FirestoreRetryOptions = {}
): Promise<T> {
  const attempts = Math.max(1, Math.floor(options.attempts ?? 3));
  const baseDelayMs = Math.max(1, Math.round(options.baseDelayMs ?? 40));
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts) break;
      console.warn(
        `[Promptin.Aja] Firestore (${opName}) gagal pada percobaan ${attempt}/${attempts}, mencoba ulang…`
      );
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Firestore (${opName}) gagal setelah ${attempts} percobaan.`);
}
