import { Plus, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatClock, formatDate } from '../lib/formatters';
import { updateAdminOutputConfig } from '../services/api';
import type { OutputConfigDto, OutputTaskId, StorageMode } from '../types';

interface AdminOutputConfigPanelProps {
  outputConfig: OutputConfigDto;
  defaultConfig: OutputConfigDto;
  onConfigChange: (next: OutputConfigDto) => void;
  onStorageMode: (mode: StorageMode) => void;
  onToast: (message: string) => void;
}

const TASK_OPTIONS: Array<{
  id: OutputTaskId;
  label: string;
  helper: string;
}> = [
  {
    id: 'clarify',
    label: 'Klarifikasi',
    helper: 'Menghasilkan 5–8 pertanyaan awal saat pengguna mulai menulis ide.'
  },
  {
    id: 'prd',
    label: 'PRD.md',
    helper: 'Menyusun dokumen PRD 10 bagian, regenerasi bagian, dan pecahan task prompt.'
  },
  {
    id: 'design',
    label: 'DESIGN.md',
    helper: 'Menyusun spesifikasi token warna, tipografi, grid, dan aturan UI.'
  },
  {
    id: 'canvas',
    label: 'Live Canvas',
    helper: 'Menghasilkan HTML5 prototipe interaktif untuk pratinjau langsung.'
  },
  {
    id: 'agents',
    label: 'AGENTS.md',
    helper: 'Menyusun panduan proyek untuk AI coding tool umum.'
  },
  {
    id: 'claude',
    label: 'CLAUDE.md',
    helper: 'Menyusun panduan proyek dengan konvensi CLAUDE.md.'
  },
  {
    id: 'chat',
    label: 'Chat',
    helper: 'Mengatur balasan Asisten AI saat berdiskusi atau meninjau PRD.'
  }
];

function cloneConfig(src: OutputConfigDto): OutputConfigDto {
  return {
    globalStyleRules: src.globalStyleRules,
    bannedPhrases: src.bannedPhrases.slice(),
    tasks: {
      clarify: { ...src.tasks.clarify },
      prd: { ...src.tasks.prd },
      design: { ...src.tasks.design },
      canvas: { ...src.tasks.canvas },
      agents: { ...src.tasks.agents },
      claude: { ...src.tasks.claude },
      chat: { ...src.tasks.chat }
    },
    ...(src.updatedAt ? { updatedAt: src.updatedAt } : {})
  };
}

export function AdminOutputConfigPanel({
  outputConfig,
  defaultConfig,
  onConfigChange,
  onStorageMode,
  onToast
}: AdminOutputConfigPanelProps) {
  const [draft, setDraft] = useState<OutputConfigDto>(() => cloneConfig(outputConfig));
  const [selectedTask, setSelectedTask] = useState<OutputTaskId>('prd');
  const [phraseInput, setPhraseInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setDraft(cloneConfig(outputConfig));
  }, [outputConfig]);

  const currentTaskMeta = TASK_OPTIONS.find((item) => item.id === selectedTask) ?? TASK_OPTIONS[1];
  const currentTaskCfg = draft.tasks[selectedTask];

  const handleAddPhrase = () => {
    const clean = phraseInput.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!clean) return;
    const exists = draft.bannedPhrases.some((item) => item.toLowerCase() === clean.toLowerCase());
    if (exists) {
      setPhraseInput('');
      onToast(`Frasa "${clean}" sudah ada di daftar.`);
      return;
    }
    if (draft.bannedPhrases.length >= 50) {
      onToast('Maksimal 50 frasa larangan.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      bannedPhrases: [...prev.bannedPhrases, clean]
    }));
    setPhraseInput('');
  };

  const handleRemovePhrase = (phrase: string) => {
    setDraft((prev) => ({
      ...prev,
      bannedPhrases: prev.bannedPhrases.filter((item) => item !== phrase)
    }));
  };

  const updateTaskField = (
    field: 'systemPrompt' | 'temperature' | 'maxTokens',
    value: string | number
  ) => {
    setDraft((prev) => ({
      ...prev,
      tasks: {
        ...prev.tasks,
        [selectedTask]: {
          ...prev.tasks[selectedTask],
          [field]: value
        }
      }
    }));
  };

  const handleSave = async () => {
    if (saving || resetting) return;
    const payload = cloneConfig(draft);
    for (const opt of TASK_OPTIONS) {
      const t = payload.tasks[opt.id];
      const temp = Number(t.temperature);
      const maxTok = Number(t.maxTokens);
      if (!Number.isFinite(temp) || temp < 0 || temp > 1.2) {
        onToast(`Temperature untuk ${opt.label} harus antara 0 dan 1.2.`);
        setSelectedTask(opt.id);
        return;
      }
      if (!Number.isFinite(maxTok) || maxTok < 256 || maxTok > 8192) {
        onToast(`Max Tokens untuk ${opt.label} harus antara 256 dan 8192.`);
        setSelectedTask(opt.id);
        return;
      }
      t.temperature = Math.round(temp * 100) / 100;
      t.maxTokens = Math.round(maxTok);
    }

    setSaving(true);
    try {
      const res = await updateAdminOutputConfig(payload);
      if (res.outputConfig) {
        onConfigChange(res.outputConfig);
        setDraft(cloneConfig(res.outputConfig));
      }
      if (res.storageMode) {
        onStorageMode(res.storageMode);
      }
      onToast('Pengaturan Output AI berhasil disimpan.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Gagal menyimpan pengaturan Output AI.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (saving || resetting) return;
    setResetting(true);
    try {
      const payload = cloneConfig(defaultConfig);
      const res = await updateAdminOutputConfig(payload);
      if (res.outputConfig) {
        onConfigChange(res.outputConfig);
        setDraft(cloneConfig(res.outputConfig));
      } else {
        onConfigChange(payload);
        setDraft(payload);
      }
      if (res.storageMode) {
        onStorageMode(res.storageMode);
      }
      onToast('Pengaturan Output AI dikembalikan ke default.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Gagal mereset pengaturan Output AI.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <section
      key="tab-output"
      id="tab-panel-output"
      role="tabpanel"
      aria-labelledby="tab-btn-output"
      className="space-y-5 admin-tab-enter"
    >
      <div>
        <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171717]">
          Kontrol Hasil AI
        </h2>
        <p className="text-xs sm:text-sm text-[#666666] mt-1 max-w-2xl">
          Atur gaya bahasa global, daftar kata klise yang dilarang, serta system prompt, temperature, dan batas token untuk setiap jenis tugas AI.
        </p>
      </div>

      {/* 1. Gaya Bahasa Global */}
      <article className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#171717]">Gaya Bahasa Global</h3>
            <p className="text-xs text-[#666666] mt-0.5">
              Diterapkan ke seluruh endpoint generasi AI sebagai pedoman nada bicara dan kejelasan tulisan.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#737373] tabular-nums">
            {draft.globalStyleRules.length} / 2000
          </span>
        </div>
        <textarea
          id="output-global-style"
          rows={3}
          maxLength={2000}
          value={draft.globalStyleRules}
          onChange={(e) => setDraft((prev) => ({ ...prev, globalStyleRules: e.target.value }))}
          placeholder="Contoh: Gunakan bahasa Indonesia yang natural, lugas, jujur, dan langsung ke poin teknis."
          className="w-full rounded-xl border border-[#e5e5e5] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#171717] leading-relaxed focus:border-[#4338ca] focus:outline-none"
        />
      </article>

      {/* 2. Daftar Larangan Kata */}
      <article className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#171717]">Daftar Larangan Kata</h3>
            <p className="text-xs text-[#666666] mt-0.5">
              Kata atau frasa klise yang harus dihindari AI dalam seluruh dokumen dan percakapan.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#737373] tabular-nums">
            {draft.bannedPhrases.length} / 50 frasa
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="output-banned-input"
            type="text"
            maxLength={80}
            value={phraseInput}
            onChange={(e) => setPhraseInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddPhrase();
              }
            }}
            placeholder="Tambah kata/frasa larangan, mis. revolusioner"
            className="min-h-[42px] flex-1 min-w-0 rounded-xl border border-[#e5e5e5] bg-white px-3.5 py-2 text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddPhrase}
            disabled={!phraseInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-45 shrink-0 whitespace-nowrap"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Tambah</span>
          </button>
        </div>

        {draft.bannedPhrases.length === 0 ? (
          <p className="text-xs text-[#737373] py-2">
            Belum ada kata larangan. Tambahkan frasa klise di atas jika diperlukan.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2" aria-label="Daftar kata atau frasa yang dilarang">
            {draft.bannedPhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => handleRemovePhrase(phrase)}
                aria-label={`Hapus frasa ${phrase}`}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] font-mono text-xs text-[#171717] hover:border-[#fca5a5] hover:bg-[#fef2f2] hover:text-[#991b1b] transition"
              >
                <span>{phrase}</span>
                <X size={12} className="text-[#737373]" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </article>

      {/* 3. Konfigurasi Per Tugas */}
      <article className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-[#171717]">Pengaturan Per Tugas</h3>
          <p className="text-xs text-[#666666] mt-0.5">
            Pilih jenis tugas untuk menyesuaikan instruksi tambahan, tingkat kreativitas (temperature), dan batas token output.
          </p>
        </div>

        {/* Task Selector */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Pilih jenis tugas AI"
        >
          {TASK_OPTIONS.map((task) => {
            const active = selectedTask === task.id;
            return (
              <button
                key={task.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedTask(task.id)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'border-[#4338ca] bg-[#eef2ff] text-[#312e81]'
                    : 'border-[#e5e5e5] bg-[#fcfbf9] text-[#525252] hover:text-[#171717] hover:border-[#d4d4d4]'
                }`}
              >
                {task.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-[#f0ede6] bg-[#fcfbf9] p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece7dc] pb-2.5">
            <div>
              <p className="text-sm font-semibold text-[#171717]">{currentTaskMeta.label}</p>
              <p className="text-xs text-[#666666]">{currentTaskMeta.helper}</p>
            </div>
            <span className="font-mono text-[11px] text-[#4338ca] tabular-nums">
              {selectedTask}
            </span>
          </div>

          {/* System Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="output-task-prompt"
                className="text-xs font-semibold text-[#171717]"
              >
                System Prompt (Tambahan / Override)
              </label>
              <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                {currentTaskCfg.systemPrompt.length} / 2000
              </span>
            </div>
            <textarea
              id="output-task-prompt"
              rows={3}
              maxLength={2000}
              value={currentTaskCfg.systemPrompt}
              onChange={(e) => updateTaskField('systemPrompt', e.target.value)}
              placeholder={`Opsional: tambahkan arahan khusus untuk tugas ${currentTaskMeta.label}...`}
              className="w-full rounded-xl border border-[#e5e5e5] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#171717] leading-relaxed focus:border-[#4338ca] focus:outline-none"
            />
          </div>

          {/* Temperature & Max Tokens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 rounded-xl border border-[#e5e5e5] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="output-task-temp"
                  className="text-xs font-semibold text-[#171717]"
                >
                  Temperature
                </label>
                <input
                  type="number"
                  aria-label="Nilai Temperature"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={currentTaskCfg.temperature}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateTaskField('temperature', Number.isFinite(v) ? v : 0);
                  }}
                  className="w-20 min-h-[34px] rounded-lg border border-[#e5e5e5] px-2 py-1 text-right font-mono text-xs tabular-nums text-[#171717] focus:border-[#4338ca] focus:outline-none"
                />
              </div>
              <input
                id="output-task-temp"
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={Math.min(1.2, Math.max(0, Number(currentTaskCfg.temperature) || 0))}
                onChange={(e) => updateTaskField('temperature', Number(e.target.value))}
                className="w-full accent-[#4338ca] cursor-pointer"
              />
              <div className="flex items-center justify-between font-mono text-[10px] text-[#737373] tabular-nums">
                <span>0.0 · Fokus</span>
                <span>0.6 · Seimbang</span>
                <span>1.2 · Variatif</span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#e5e5e5] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="output-task-tokens"
                  className="text-xs font-semibold text-[#171717]"
                >
                  Max Tokens
                </label>
                <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                  256 – 8192
                </span>
              </div>
              <input
                id="output-task-tokens"
                type="number"
                inputMode="numeric"
                min={256}
                max={8192}
                step={128}
                value={currentTaskCfg.maxTokens}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateTaskField('maxTokens', Number.isFinite(v) ? v : 256);
                }}
                className="min-h-[40px] w-full rounded-xl border border-[#e5e5e5] bg-white px-3 py-2 font-mono text-xs tabular-nums text-[#171717] focus:border-[#4338ca] focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {[1024, 2048, 4096, 8192].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateTaskField('maxTokens', preset)}
                    className={`min-h-[30px] px-2.5 rounded-lg border font-mono text-[11px] tabular-nums transition ${
                      currentTaskCfg.maxTokens === preset
                        ? 'border-[#4338ca] bg-[#eef2ff] text-[#312e81]'
                        : 'border-[#e5e5e5] bg-[#fcfbf9] text-[#525252] hover:border-[#171717]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Sticky Save / Reset Bar */}
      <div className="sticky bottom-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#e5e5e5] bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_12px_32px_rgba(23,23,23,0.08)]">
        <p className="font-mono text-[11px] text-[#666666] tabular-nums">
          {outputConfig.updatedAt
            ? `Terakhir diperbarui: ${formatDate(outputConfig.updatedAt)} · ${formatClock(outputConfig.updatedAt)}`
            : 'Menggunakan pengaturan default'}
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => {
              void handleResetDefault();
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-50"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>{resetting ? 'Mereset...' : 'Reset ke Default'}</span>
          </button>

          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => {
              void handleSave();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
          >
            <Save size={14} aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
