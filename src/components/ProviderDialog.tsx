import { Check, Download, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { buildProviderNameForModel, filterModelIds } from '../lib/model-import';
import { fetchAdminProviderModels } from '../services/api';
import type { ProviderDto, ProviderFormInput } from '../types';
import { Dialog } from './Dialog';

interface ProviderDialogProps {
  open: boolean;
  provider: ProviderDto | null;
  onClose: () => void;
  onSubmit: (payload: ProviderFormInput, existingId: string | null) => Promise<void>;
  onCreateBatch?: (items: ProviderFormInput[]) => Promise<void>;
}

interface FieldErrors {
  name?: boolean;
  baseUrl?: boolean;
  model?: boolean;
  apiKey?: boolean;
  dailyLimit?: boolean;
}

type PresetId = 'gemini' | 'nvidia' | 'custom';

interface BaseUrlPreset {
  id: PresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  defaultName: string;
  hint: string;
}

const BASE_URL_PRESETS: ReadonlyArray<BaseUrlPreset> = [
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    defaultName: 'Gemini',
    hint: 'Endpoint OpenAI-compatible resmi Google Gemini'
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    defaultName: 'NVIDIA NIM',
    hint: 'NVIDIA NIM OpenAI-compatible inference API'
  },
  {
    id: 'custom',
    label: 'Custom',
    baseUrl: '',
    defaultModel: '',
    defaultName: '',
    hint: 'Gunakan endpoint OpenAI-compatible HTTPS lainnya'
  }
];

function detectPreset(url: string): PresetId {
  const normalized = url.trim().toLowerCase().replace(/\/+$/, '');
  if (normalized === 'https://generativelanguage.googleapis.com/v1beta/openai') return 'gemini';
  if (normalized === 'https://integrate.api.nvidia.com/v1') return 'nvidia';
  return 'custom';
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ProviderDialog({
  open,
  provider,
  onClose,
  onSubmit,
  onCreateBatch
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
  const [selectedPreset, setSelectedPreset] = useState<PresetId>('gemini');

  const [importedModels, setImportedModels] = useState<string[]>([]);
  const [importingModels, setImportingModels] = useState(false);
  const [modelPanelOpen, setModelPanelOpen] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [modelImportError, setModelImportError] = useState('');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    if (provider) {
      setName(provider.name ?? '');
      setBaseUrl(provider.baseUrl ?? '');
      setModel(provider.model ?? '');
      setDailyLimit(String(provider.dailyLimit ?? 100));
      setIsActive(provider.isActive);
      setSelectedPreset(detectPreset(provider.baseUrl ?? ''));
    } else {
      const firstPreset = BASE_URL_PRESETS[0];
      setName('');
      setBaseUrl(firstPreset.baseUrl);
      setModel(firstPreset.defaultModel);
      setDailyLimit('100');
      setIsActive(true);
      setSelectedPreset('gemini');
    }
    setApiKey('');
    setErrors({});
    setErrorMsg('');
    setSubmitting(false);
    setImportedModels([]);
    setImportingModels(false);
    setModelPanelOpen(false);
    setModelFilter('');
    setModelImportError('');
    setMultiSelectMode(false);
    setSelectedModels([]);
  }, [open, provider]);

  const filteredModels = useMemo(
    () => filterModelIds(importedModels, modelFilter),
    [importedModels, modelFilter]
  );

  const clearError = (field: keyof FieldErrors) => {
    setErrors((prev) => ({ ...prev, [field]: false }));
    setErrorMsg('');
  };

  const resetImportedList = () => {
    setImportedModels([]);
    setModelPanelOpen(false);
    setModelFilter('');
    setModelImportError('');
    setMultiSelectMode(false);
    setSelectedModels([]);
  };

  const handleSelectPreset = (preset: BaseUrlPreset) => {
    setSelectedPreset(preset.id);
    if (preset.id === 'custom') {
      if (detectPreset(baseUrl) !== 'custom') {
        setBaseUrl('');
        resetImportedList();
      }
      clearError('baseUrl');
      return;
    }

    if (baseUrl.trim() !== preset.baseUrl) {
      resetImportedList();
    }
    setBaseUrl(preset.baseUrl);
    clearError('baseUrl');

    const prevPresetDefaults = BASE_URL_PRESETS.map((p) => p.defaultModel).filter(Boolean);
    if (!model.trim() || prevPresetDefaults.includes(model.trim())) {
      setModel(preset.defaultModel);
      clearError('model');
    }

    const prevNames = BASE_URL_PRESETS.map((p) => p.defaultName).filter(Boolean);
    if (!isEdit && (!name.trim() || prevNames.includes(name.trim()))) {
      setName(preset.defaultName);
      clearError('name');
    }
  };

  const handleImportModels = async () => {
    if (importingModels || submitting) return;

    const trimmedBaseUrl = baseUrl.trim();
    const trimmedKey = apiKey.trim();

    setModelImportError('');
    setErrorMsg('');

    if (!isValidHttpsUrl(trimmedBaseUrl)) {
      setErrors((prev) => ({ ...prev, baseUrl: true }));
      setModelImportError('Isi Base URL dengan alamat https:// yang valid terlebih dahulu.');
      return;
    }

    if (!isEdit && trimmedKey.length < 4) {
      setErrors((prev) => ({ ...prev, apiKey: true }));
      setModelImportError('Isi API key terlebih dahulu (min. 4 karakter) untuk mengambil daftar model.');
      return;
    }

    if (isEdit && trimmedKey && trimmedKey.length < 4) {
      setErrors((prev) => ({ ...prev, apiKey: true }));
      setModelImportError('API key minimal 4 karakter, atau kosongkan untuk memakai key tersimpan.');
      return;
    }

    setImportingModels(true);
    try {
      const res = await fetchAdminProviderModels({
        baseUrl: trimmedBaseUrl,
        apiKey: trimmedKey || undefined,
        providerId: provider?.id
      });
      const list = Array.isArray(res.models) ? res.models : [];
      setImportedModels(list);
      setModelPanelOpen(true);
      setModelFilter('');
      setSelectedModels([]);
      setMultiSelectMode(false);
    } catch (error) {
      setModelImportError(
        error instanceof Error ? error.message : 'Gagal mengambil daftar model dari provider.'
      );
    } finally {
      setImportingModels(false);
    }
  };

  const handleToggleMultiModel = (modelId: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelId) ? prev.filter((item) => item !== modelId) : [...prev, modelId]
    );
  };

  const handleBatchAddSelected = async () => {
    if (submitting || isEdit || !onCreateBatch || selectedModels.length === 0) return;

    const trimmedBaseUrl = baseUrl.trim();
    const trimmedKey = apiKey.trim();
    const limitRaw = dailyLimit.trim();
    const limitNum = Number(limitRaw);

    const problems: string[] = [];
    const nextErrors: FieldErrors = {};

    if (!isValidHttpsUrl(trimmedBaseUrl)) {
      problems.push('base URL harus berupa alamat https:// yang valid');
      nextErrors.baseUrl = true;
    }
    if (trimmedKey.length < 4) {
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
    setErrorMsg('');
    try {
      const payloads: ProviderFormInput[] = selectedModels.map((modelId) => ({
        name: buildProviderNameForModel(name, trimmedBaseUrl, modelId),
        baseUrl: trimmedBaseUrl,
        model: modelId,
        apiKey: trimmedKey,
        isActive,
        dailyLimit: limitNum
      }));
      await onCreateBatch(payloads);
      setApiKey('');
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Gagal menambahkan model terpilih.');
    } finally {
      setSubmitting(false);
    }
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

    if (!isValidHttpsUrl(trimmedBaseUrl)) {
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

  const activePresetInfo =
    BASE_URL_PRESETS.find((preset) => preset.id === selectedPreset) ?? BASE_URL_PRESETS[2];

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
            API key dienkripsi di server menggunakan AES-256-GCM, disimpan permanen di database
            server, dan hanya tampil tersamarkan di dashboard.
          </div>

          <div className="field">
            <span className="field__label">Preset cepat Base URL</span>
            <div className="preset-chips" role="group" aria-label="Pilih preset Base URL">
              {BASE_URL_PRESETS.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-chip${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleSelectPreset(preset)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <p className="field__hint">{activePresetInfo.hint}</p>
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
                const val = event.target.value;
                setBaseUrl(val);
                setSelectedPreset(detectPreset(val));
                clearError('baseUrl');
                if (importedModels.length || modelPanelOpen || modelImportError) {
                  resetImportedList();
                }
              }}
            />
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
                  if (modelImportError) setModelImportError('');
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
                Maksimum request per hari sebelum dilewati fallback.
              </p>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="provider-model">
              Model
            </label>
            <div className="model-input-row">
              <input
                className="input"
                id="provider-model"
                name="model"
                type="text"
                maxLength={120}
                required
                autoComplete="off"
                spellCheck={false}
                value={model}
                aria-invalid={errors.model ? 'true' : undefined}
                placeholder="gemini-2.5-flash"
                onChange={(event) => {
                  setModel(event.target.value);
                  clearError('model');
                }}
              />
              <button
                type="button"
                id="import-models-btn"
                className="btn btn--outline btn--sm model-import-btn"
                disabled={importingModels || submitting}
                aria-expanded={modelPanelOpen}
                onClick={() => {
                  void handleImportModels();
                }}
              >
                <Download size={13} aria-hidden="true" />
                {importingModels ? 'Mengambil...' : 'Impor Model'}
              </button>
            </div>
            <p className="field__hint">
              Ketik manual atau klik <strong>Impor Model</strong> untuk mengambil daftar langsung
              dari endpoint <code>/models</code>.
            </p>

            {modelImportError ? (
              <p className="form-error model-import-error" id="model-import-error" role="alert">
                {modelImportError}
              </p>
            ) : null}

            {modelPanelOpen ? (
              <div className="model-picker" aria-label="Pilihan model dari endpoint">
                <div className="model-picker__head">
                  <label className="model-picker__search" htmlFor="model-picker-filter">
                    <Search size={13} aria-hidden="true" />
                    <input
                      id="model-picker-filter"
                      type="search"
                      value={modelFilter}
                      placeholder="Cari ID model..."
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => setModelFilter(event.target.value)}
                    />
                  </label>

                  <div className="model-picker__tools">
                    <span className="mono model-picker__count tabular-nums">
                      {filteredModels.length}/{importedModels.length}
                    </span>
                    {!isEdit && onCreateBatch && importedModels.length > 1 ? (
                      <button
                        type="button"
                        className={`btn btn--ghost btn--xs model-picker__mode${
                          multiSelectMode ? ' is-active' : ''
                        }`}
                        onClick={() => {
                          setMultiSelectMode((prev) => !prev);
                          setSelectedModels([]);
                        }}
                      >
                        {multiSelectMode ? 'Pilih satu' : 'Pilih banyak'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="model-picker__close"
                      aria-label="Tutup daftar model"
                      onClick={() => setModelPanelOpen(false)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {importedModels.length === 0 ? (
                  <p className="model-picker__empty">
                    Endpoint merespons normal, tetapi tidak ada model yang terdaftar. Ketik ID model
                    secara manual di kolom atas.
                  </p>
                ) : filteredModels.length === 0 ? (
                  <p className="model-picker__empty">
                    Tidak ada model yang cocok dengan kata kunci &ldquo;{modelFilter}&rdquo;.
                  </p>
                ) : multiSelectMode && !isEdit ? (
                  <div
                    className="model-picker__list"
                    role="group"
                    aria-label="Pilih beberapa model untuk ditambahkan berurutan"
                  >
                    {filteredModels.map((modelId) => {
                      const checked = selectedModels.includes(modelId);
                      return (
                        <label
                          key={modelId}
                          className={`model-picker__option model-picker__option--check${
                            checked ? ' is-selected' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleMultiModel(modelId)}
                          />
                          <span className="model-picker__id">{modelId}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="model-picker__list"
                    role="listbox"
                    aria-label="Daftar model tersedia"
                  >
                    {filteredModels.map((modelId) => {
                      const isCurrent = model.trim() === modelId;
                      return (
                        <button
                          key={modelId}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          className={`model-picker__option${isCurrent ? ' is-selected' : ''}`}
                          onClick={() => {
                            setModel(modelId);
                            clearError('model');
                            setModelPanelOpen(false);
                          }}
                        >
                          <span className="model-picker__id">{modelId}</span>
                          {isCurrent ? (
                            <Check size={14} className="model-picker__check" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

                {multiSelectMode && !isEdit && onCreateBatch && importedModels.length > 0 ? (
                  <div className="model-picker__foot">
                    <span className="mono model-picker__selected-meta tabular-nums">
                      {selectedModels.length} DIPILIH
                    </span>
                    <button
                      type="button"
                      id="batch-add-models-btn"
                      className="btn btn--primary btn--xs"
                      disabled={selectedModels.length === 0 || submitting}
                      onClick={() => {
                        void handleBatchAddSelected();
                      }}
                    >
                      {submitting
                        ? 'Menambahkan...'
                        : `Tambahkan Model Terpilih (${selectedModels.length})`}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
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
