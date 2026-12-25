import { Check, Download, Lock, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { buildProviderNameForModel, filterModelIds } from '../lib/model-import';
import { fetchAdminProviderModels } from '../services/api';
import type { ProviderDto, ProviderFormInput } from '../types';

export interface ProviderBatchResult {
  createdModels: string[];
  firstError?: string | null;
}

interface ProviderDialogProps {
  open: boolean;
  provider: ProviderDto | null;
  onClose: () => void;
  onSubmit: (payload: ProviderFormInput, existingId: string | null) => Promise<void>;
  onCreateBatch?: (items: ProviderFormInput[]) => Promise<ProviderBatchResult | void>;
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
    hint: 'Endpoint OpenAI-compatible HTTPS lainnya'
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
      setImportedModels(Array.isArray(provider.availableModels) ? provider.availableModels : []);
    } else {
      const firstPreset = BASE_URL_PRESETS[0];
      setName('');
      setBaseUrl(firstPreset.baseUrl);
      setModel(firstPreset.defaultModel);
      setDailyLimit('100');
      setIsActive(true);
      setSelectedPreset('gemini');
      setImportedModels([]);
    }
    setApiKey('');
    setErrors({});
    setErrorMsg('');
    setSubmitting(false);
    setImportingModels(false);
    setModelPanelOpen(false);
    setModelFilter('');
    setModelImportError('');
    setMultiSelectMode(false);
    setSelectedModels([]);
  }, [open, provider]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredModels = useMemo(
    () => filterModelIds(importedModels, modelFilter),
    [importedModels, modelFilter]
  );

  if (!open || typeof document === 'undefined') return null;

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
        availableModels: importedModels.length ? importedModels : undefined,
        apiKey: trimmedKey,
        isActive,
        dailyLimit: limitNum
      }));
      const result = await onCreateBatch(payloads);
      if (result && result.firstError) {
        const succeededSet = new Set(result.createdModels);
        if (succeededSet.size > 0) {
          setSelectedModels((prev) => prev.filter((item) => !succeededSet.has(item)));
        }
        setErrorMsg(
          result.createdModels.length > 0
            ? `${result.createdModels.length} model berhasil ditambahkan dan disimpan. Gagal pada sisa model: ${result.firstError}`
            : result.firstError
        );
        return;
      }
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
        ...(importedModels.length > 0 ? { availableModels: importedModels } : {}),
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

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4 bg-[#171717]/45 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-dialog-title"
        className="z-[100] w-full sm:max-w-xl h-auto max-h-[90dvh] flex flex-col bg-white border border-[#e5e5e5] rounded-t-3xl sm:rounded-3xl shadow-[0_24px_64px_rgba(23,23,23,0.18)] overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-[#e5e5e5]">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4338ca]">
              {isEdit ? 'UBAH PROVIDER' : 'TAMBAH PROVIDER'}
            </p>
            <h2
              id="provider-dialog-title"
              className="font-serif text-2xl font-normal text-[#171717] mt-0.5 [text-wrap:balance]"
            >
              {isEdit && provider ? `Ubah ${provider.name}` : 'Tambah provider baru'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-10 h-10 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-[#171717] flex items-center justify-center hover:border-[#171717] transition"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form
          id="provider-form"
          className="flex flex-col min-h-0 flex-1"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
            {/* Preset Base URL */}
            <div>
              <span className="block text-xs font-semibold text-[#171717] mb-1.5">
                Preset Base URL
              </span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilih preset Base URL">
                {BASE_URL_PRESETS.map((preset) => {
                  const active = selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectPreset(preset)}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium border transition whitespace-nowrap ${
                        active
                          ? 'bg-[#171717] text-white border-[#171717]'
                          : 'bg-[#fcfbf9] text-[#171717] border-[#e5e5e5] hover:border-[#171717]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#666666] mt-1.5">{activePresetInfo.hint}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-name">
                Nama provider
              </label>
              <input
                className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border bg-white text-sm text-[#171717] focus:outline-none focus:border-[#4338ca] ${
                  errors.name ? 'border-[#dc2626]' : 'border-[#e5e5e5]'
                }`}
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

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-base-url">
                Base URL
              </label>
              <input
                className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca] ${
                  errors.baseUrl ? 'border-[#dc2626]' : 'border-[#e5e5e5]'
                }`}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-key">
                  {isEdit ? 'Ganti API key (opsional)' : 'API key'}
                </label>
                <input
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca] ${
                    errors.apiKey ? 'border-[#dc2626]' : 'border-[#e5e5e5]'
                  }`}
                  id="provider-key"
                  name="apiKey"
                  type="password"
                  maxLength={300}
                  autoComplete="new-password"
                  spellCheck={false}
                  required={!isEdit}
                  value={apiKey}
                  aria-invalid={errors.apiKey ? 'true' : undefined}
                  placeholder={isEdit ? 'Kosongkan untuk tetap memakai key lama' : 'Tempel API key provider'}
                  onChange={(event) => {
                    setApiKey(event.target.value);
                    clearError('apiKey');
                    if (modelImportError) setModelImportError('');
                  }}
                />
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#666666]">
                  <Lock size={11} className="shrink-0 text-[#4338ca]" aria-hidden="true" />
                  <span>
                    {isEdit && provider
                      ? `Tersimpan · terenkripsi (${provider.keyMask})`
                      : 'Disimpan terenkripsi AES-256-GCM di server.'}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-limit">
                  Batas harian provider
                </label>
                <input
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border bg-white font-mono text-xs tabular-nums text-[#171717] focus:outline-none focus:border-[#4338ca] ${
                    errors.dailyLimit ? 'border-[#dc2626]' : 'border-[#e5e5e5]'
                  }`}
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
                <p className="mt-1.5 text-[11px] text-[#666666]">
                  Maks. request harian sebelum beralih fallback.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-model">
                Model utama
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={`flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border bg-white font-mono text-xs text-[#171717] focus:outline-none focus:border-[#4338ca] ${
                    errors.model ? 'border-[#dc2626]' : 'border-[#e5e5e5]'
                  }`}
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
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition shrink-0 whitespace-nowrap disabled:opacity-50"
                  disabled={importingModels || submitting}
                  aria-expanded={modelPanelOpen}
                  onClick={() => {
                    void handleImportModels();
                  }}
                >
                  <Download size={13} aria-hidden="true" />
                  <span>{importingModels ? 'Mengambil...' : 'Impor Model'}</span>
                </button>
              </div>

              {importedModels.length > 0 && !modelPanelOpen ? (
                <button
                  type="button"
                  onClick={() => setModelPanelOpen(true)}
                  className="mt-1.5 text-xs font-medium text-[#4338ca] hover:underline"
                >
                  Pilih dari {importedModels.length} model tersimpan
                </button>
              ) : null}

              {modelImportError ? (
                <p className="mt-2 text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2" role="alert">
                  {modelImportError}
                </p>
              ) : null}

              {modelPanelOpen ? (
                <div className="mt-2.5 rounded-2xl border border-[#e5e5e5] bg-[#fcfbf9] p-3 space-y-2.5" aria-label="Pilihan model dari endpoint">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 flex-1 min-w-[160px] px-2.5 min-h-[38px] rounded-xl border border-[#e5e5e5] bg-white" htmlFor="model-picker-filter">
                      <Search size={13} className="text-[#737373] shrink-0" aria-hidden="true" />
                      <input
                        id="model-picker-filter"
                        type="search"
                        className="w-full text-xs bg-transparent focus:outline-none font-mono"
                        value={modelFilter}
                        placeholder="Cari ID model..."
                        autoComplete="off"
                        spellCheck={false}
                        onChange={(event) => setModelFilter(event.target.value)}
                      />
                    </label>

                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-[#666666] tabular-nums">
                        {filteredModels.length}/{importedModels.length}
                      </span>
                      {!isEdit && onCreateBatch && importedModels.length > 1 ? (
                        <button
                          type="button"
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium border transition ${
                            multiSelectMode
                              ? 'bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]'
                              : 'bg-white text-[#171717] border-[#e5e5e5]'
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
                        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#ede9de] text-[#525252]"
                        aria-label="Tutup daftar model"
                        onClick={() => setModelPanelOpen(false)}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {importedModels.length === 0 ? (
                    <p className="text-xs text-[#666666] py-2">
                      Endpoint merespons normal, tetapi tidak ada model yang terdaftar. Ketik ID model secara manual di atas.
                    </p>
                  ) : filteredModels.length === 0 ? (
                    <p className="text-xs text-[#666666] py-2">
                      Tidak ada model yang cocok dengan &ldquo;{modelFilter}&rdquo;.
                    </p>
                  ) : multiSelectMode && !isEdit ? (
                    <div className="max-h-48 overflow-y-auto space-y-1 pr-1" role="group" aria-label="Pilih beberapa model">
                      {filteredModels.map((modelId) => {
                        const checked = selectedModels.includes(modelId);
                        return (
                          <label
                            key={modelId}
                            className={`flex items-center gap-2.5 min-h-[38px] px-2.5 py-1.5 rounded-xl cursor-pointer text-xs font-mono border transition ${
                              checked
                                ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#3730a3]'
                                : 'bg-white border-transparent hover:border-[#e5e5e5] text-[#171717]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleMultiModel(modelId)}
                              className="rounded border-[#d4d4d4] text-[#4338ca]"
                            />
                            <span className="truncate">{modelId}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1 pr-1" role="listbox" aria-label="Daftar model tersedia">
                      {filteredModels.map((modelId) => {
                        const isCurrent = model.trim() === modelId;
                        return (
                          <button
                            key={modelId}
                            type="button"
                            role="option"
                            aria-selected={isCurrent}
                            className={`w-full flex items-center justify-between gap-2 min-h-[38px] px-2.5 py-1.5 rounded-xl text-left text-xs font-mono transition ${
                              isCurrent
                                ? 'bg-[#eef2ff] text-[#3730a3] font-medium'
                                : 'bg-white text-[#171717] hover:bg-[#f3f0e8]'
                            }`}
                            onClick={() => {
                              setModel(modelId);
                              clearError('model');
                              setModelPanelOpen(false);
                            }}
                          >
                            <span className="truncate">{modelId}</span>
                            {isCurrent ? <Check size={14} className="shrink-0 text-[#4338ca]" aria-hidden="true" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {multiSelectMode && !isEdit && onCreateBatch && importedModels.length > 0 ? (
                    <div className="pt-2 border-t border-[#e5e5e5] flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#666666] tabular-nums">
                        {selectedModels.length} dipilih
                      </span>
                      <button
                        type="button"
                        id="batch-add-models-btn"
                        className="min-h-[36px] px-3.5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
                        disabled={selectedModels.length === 0 || submitting}
                        onClick={() => {
                          void handleBatchAddSelected();
                        }}
                      >
                        {submitting ? 'Menambahkan...' : `Tambah ${selectedModels.length} Model`}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5" htmlFor="provider-status">
                Status awal
              </label>
              <select
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
                id="provider-status"
                name="isActive"
                value={isActive ? '1' : '0'}
                onChange={(event) => setIsActive(event.target.value === '1')}
              >
                <option value="1">Aktif (dipakai saat fallback &amp; slot)</option>
                <option value="0">Nonaktif (dilewati sementara)</option>
              </select>
            </div>

            {errorMsg ? (
              <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5" id="provider-form-error" role="alert">
                {errorMsg}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
            <button
              className="min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition"
              type="button"
              onClick={onClose}
            >
              Batal
            </button>
            <button
              className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
              type="submit"
              id="provider-submit"
              disabled={submitting}
            >
              {submitting ? 'Menyimpan...' : isEdit ? 'Simpan perubahan' : 'Tambah provider'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
