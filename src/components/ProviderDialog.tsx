import { useEffect, useState, type FormEvent } from 'react';
import type { ProviderDto, ProviderFormInput } from '../types';
import { Dialog } from './Dialog';

interface ProviderDialogProps {
  open: boolean;
  provider: ProviderDto | null;
  onClose: () => void;
  onSubmit: (payload: ProviderFormInput, existingId: string | null) => Promise<void>;
}

interface FieldErrors {
  name?: boolean;
  baseUrl?: boolean;
  model?: boolean;
  apiKey?: boolean;
  dailyLimit?: boolean;
}

export function ProviderDialog({
  open,
  provider,
  onClose,
  onSubmit
}: ProviderDialogProps) {
  const isEdit = Boolean(provider);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [dailyLimit, setDailyLimit] = useState('100');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(provider?.name ?? '');
    setBaseUrl(provider?.baseUrl ?? '');
    setModel(provider?.model ?? '');
    setApiKey('');
    setDailyLimit(String(provider?.dailyLimit ?? 100));
    setIsActive(provider ? provider.isActive : true);
    setErrors({});
    setErrorMsg('');
    setSubmitting(false);
  }, [open, provider]);

  const clearError = (field: keyof FieldErrors) => {
    setErrors((prev) => ({ ...prev, [field]: false }));
    setErrorMsg('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const trimmedModel = model.trim();
    const trimmedKey = apiKey.trim();
    const limitRaw = dailyLimit.trim();
    const limitNum = Number(limitRaw);

    const problems: string[] = [];
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      problems.push('nama provider minimal 2 karakter');
      nextErrors.name = true;
    }

    let urlOk = false;
    try {
      const parsed = new URL(trimmedBaseUrl);
      urlOk = parsed.protocol === 'https:';
    } catch {
      urlOk = false;
    }
    if (!urlOk) {
      problems.push('base URL harus berupa alamat https:// yang valid');
      nextErrors.baseUrl = true;
    }

    if (!trimmedModel) {
      problems.push('model wajib diisi');
      nextErrors.model = true;
    }

    if (!isEdit && !trimmedKey) {
      problems.push('API key wajib diisi untuk provider baru');
      nextErrors.apiKey = true;
    } else if (trimmedKey && trimmedKey.length < 4) {
      problems.push('API key minimal 4 karakter');
      nextErrors.apiKey = true;
    }

    if (!limitRaw || !Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100000) {
      problems.push('batas harian provider harus angka bulat 1 sampai 100000');
      nextErrors.dailyLimit = true;
    }

    if (problems.length) {
      setErrors(nextErrors);
      setErrorMsg(`Periksa kembali: ${problems.join('; ')}.`);
      return;
    }

    setSubmitting(true);
    try {
      const payload: ProviderFormInput = {
        name: trimmedName,
        baseUrl: trimmedBaseUrl,
        model: trimmedModel,
        isActive,
        dailyLimit: limitNum
      };
      if (trimmedKey) {
        payload.apiKey = trimmedKey;
      }
      await onSubmit(payload, provider?.id ?? null);
      setApiKey('');
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Gagal menyimpan provider.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      narrow
      eyebrow={isEdit ? 'UBAH PROVIDER' : 'TAMBAH PROVIDER'}
      title={isEdit && provider ? `Ubah ${provider.name}` : 'Tambah provider baru'}
    >
      <form id="provider-form" className="provider-form" onSubmit={handleSubmit} noValidate>
        <div className="dialog__body dialog-form">
          <div className="dialog-form__note">
            API key dienkripsi di server menggunakan AES-256-GCM dan tidak pernah dikirim ulang ke
            browser.
          </div>

          <div className="field">
            <label className="field__label" htmlFor="provider-name">
              Nama provider
            </label>
            <input
              className="input"
              id="provider-name"
              name="name"
              type="text"
              maxLength={60}
              required
              autoComplete="off"
              value={name}
              aria-invalid={errors.name ? 'true' : undefined}
              placeholder="Contoh: Gemini 2.5 Flash"
              onChange={(event) => {
                setName(event.target.value);
                clearError('name');
              }}
            />
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="provider-base-url">
                Base URL
              </label>
              <input
                className="input"
                id="provider-base-url"
                name="baseUrl"
                type="url"
                maxLength={240}
                required
                autoComplete="off"
                spellCheck={false}
                value={baseUrl}
                aria-invalid={errors.baseUrl ? 'true' : undefined}
                placeholder="https://api.example.com/v1"
                onChange={(event) => {
                  setBaseUrl(event.target.value);
                  clearError('baseUrl');
                }}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="provider-model">
                Model
              </label>
              <input
                className="input"
                id="provider-model"
                name="model"
                type="text"
                maxLength={100}
                required
                autoComplete="off"
                spellCheck={false}
                value={model}
                aria-invalid={errors.model ? 'true' : undefined}
                placeholder="nama-model"
                onChange={(event) => {
                  setModel(event.target.value);
                  clearError('model');
                }}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="provider-key">
                API key
              </label>
              <input
                className="input"
                id="provider-key"
                name="apiKey"
                type="password"
                maxLength={300}
                autoComplete="new-password"
                spellCheck={false}
                required={!isEdit}
                value={apiKey}
                aria-invalid={errors.apiKey ? 'true' : undefined}
                placeholder={
                  isEdit && provider
                    ? `Kosongkan untuk tetap memakai ${provider.keyMask}`
                    : 'Tempel API key provider'
                }
                onChange={(event) => {
                  setApiKey(event.target.value);
                  clearError('apiKey');
                }}
              />
              <p className="field__hint" id="provider-key-hint">
                {isEdit && provider ? `Kunci saat ini ${provider.keyMask}. ` : ''}
                Disimpan terenkripsi di server.
              </p>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="provider-limit">
                Batas harian provider
              </label>
              <input
                className="input"
                id="provider-limit"
                name="dailyLimit"
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                step={1}
                required
                value={dailyLimit}
                aria-invalid={errors.dailyLimit ? 'true' : undefined}
                onChange={(event) => {
                  setDailyLimit(event.target.value);
                  clearError('dailyLimit');
                }}
              />
              <p className="field__hint">
                Jumlah request maksimum per hari sebelum provider dilewati fallback.
              </p>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="provider-status">
              Status
            </label>
            <select
              className="select"
              id="provider-status"
              name="isActive"
              value={isActive ? '1' : '0'}
              onChange={(event) => setIsActive(event.target.value === '1')}
            >
              <option value="1">Aktif</option>
              <option value="0">Nonaktif</option>
            </select>
          </div>

          {errorMsg ? (
            <p className="form-error" id="provider-form-error" role="alert">
              {errorMsg}
            </p>
          ) : null}
        </div>

        <div className="dialog__foot">
          <button className="btn btn--ghost btn--sm" type="button" onClick={onClose}>
            Batal
          </button>
          <button
            className="btn btn--primary btn--sm"
            type="submit"
            id="provider-submit"
            disabled={submitting}
          >
            {submitting
              ? 'Menyimpan...'
              : isEdit
                ? 'Simpan perubahan'
                : 'Tambah provider'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
