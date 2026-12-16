import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ExportDialog } from '../components/ExportDialog';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import { buildSampleTaskPrompts, getSamplePrd } from '../lib/export-builders';
import { PROJECT_TYPES } from '../lib/project-data';
import { requestTaskPrompts } from '../services/api';
import { loadPrdByIdFromFirestore } from '../services/firestore';
import type { TaskPromptItem } from '../types';

function loadChecklist(prdId: string): Record<number, boolean> {
  try {
    const raw = window.localStorage.getItem(`task-checklist-${prdId || 'sample'}`);
    if (raw) return JSON.parse(raw) as Record<number, boolean>;
  } catch {
    // Ignore storage error
  }
  return {};
}

function saveChecklist(prdId: string, checklist: Record<number, boolean>): void {
  try {
    window.localStorage.setItem(
      `task-checklist-${prdId || 'sample'}`,
      JSON.stringify(checklist)
    );
  } catch {
    // Ignore storage error
  }
}

export function TaskPrompt() {
  const [searchParams] = useSearchParams();
  const isSample = searchParams.get('sample') === '1';
  const queryId = searchParams.get('id') || '';

  const { prds, findPrd, upsertPrd } = usePrdStore();
  const { showToast } = useToast();

  const [tasksByKey, setTasksByKey] = useState<Record<string, TaskPromptItem[]>>({});
  const [errorByKey, setErrorByKey] = useState<Record<string, string>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [loadingPrd, setLoadingPrd] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});
  const [exportOpen, setExportOpen] = useState(false);

  const prd = isSample ? getSamplePrd() : queryId ? findPrd(queryId) : null;
  const prdStorageKey = isSample ? 'sample' : prd?.id || 'sample';

  useEffect(() => {
    setChecklist(loadChecklist(prdStorageKey));
  }, [prdStorageKey]);

  useEffect(() => {
    if (isSample || !queryId || prd) return;
    let cancelled = false;
    setLoadingPrd(true);
    loadPrdByIdFromFirestore(queryId)
      .then((loaded) => {
        if (!cancelled && loaded) {
          upsertPrd(loaded);
        }
      })
      .catch(() => {
        // Handled cleanly by empty state below
      })
      .finally(() => {
        if (!cancelled) setLoadingPrd(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSample, queryId, prd, upsertPrd]);

  const cacheKey = prd ? `${prd.id || 'sample'}:v${prd.currentVersion || 1}` : '';

  const fetchTasks = async () => {
    if (!prd || prd.sample || !cacheKey) return;
    if (loadingKey === cacheKey) return;

    setLoadingKey(cacheKey);
    setErrorByKey((prev) => {
      const next = { ...prev };
      delete next[cacheKey];
      return next;
    });

    try {
      const res = await requestTaskPrompts({
        title: prd.title,
        projectType: prd.projectType,
        sections: prd.sections
      });
      if (Array.isArray(res.tasks) && res.tasks.length) {
        setTasksByKey((prev) => ({ ...prev, [cacheKey]: res.tasks }));
      } else {
        setErrorByKey((prev) => ({
          ...prev,
          [cacheKey]: 'Server sedang sibuk, coba lagi sebentar.'
        }));
      }
    } catch (error) {
      setErrorByKey((prev) => ({
        ...prev,
        [cacheKey]:
          error instanceof Error && error.message
            ? error.message
            : 'Server sedang sibuk, coba lagi sebentar.'
      }));
    } finally {
      setLoadingKey((prev) => (prev === cacheKey ? null : prev));
    }
  };

  useEffect(() => {
    if (!prd || prd.sample || !cacheKey) return;
    if (tasksByKey[cacheKey] || errorByKey[cacheKey]) return;
    void fetchTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prd?.id, prd?.currentVersion, prd?.sample, cacheKey]);

  if (loadingPrd && !prd) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="TASK PROMPT" meta="MEMUAT PRD" />
          <ProcessingCard
            statusLabel="MEMUAT PRD"
            title={
              <>
                Membuka data <em>PRD</em>.
              </>
            }
            copy="Mengambil dokumen PRD dari Firestore untuk menyusun task prompt."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (!prd) {
    const latest = prds
      .slice()
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0];

    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="TASK PROMPT" meta="BELUM ADA SUMBER" />
          <StatePanel
            eyebrow="TASK PROMPT"
            title={
              <>
                Buka task prompt dari <em>Editor PRD.</em>
              </>
            }
            copy="Task prompt disusun dari satu PRD. Pilih PRD yang sudah ada, mulai dari ide baru, atau coba contoh task prompt untuk melihat langkah-langkahnya."
            actions={
              <>
                {latest ? (
                  <>
                    <Link
                      className="btn btn--primary"
                      to={`/editor?id=${encodeURIComponent(latest.id)}`}
                    >
                      Buka PRD terbaru <span aria-hidden="true">→</span>
                    </Link>
                    <Link className="btn btn--outline" to="/riwayat">
                      Lihat Riwayat
                    </Link>
                  </>
                ) : (
                  <Link className="btn btn--primary" to="/buat">
                    Mulai Buat PRD <span aria-hidden="true">→</span>
                  </Link>
                )}
                <Link className="btn btn--outline" to="/task-prompt?sample=1">
                  Coba contoh task prompt
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const type = PROJECT_TYPES[prd.projectType] ?? PROJECT_TYPES['web-crud'];
  const editorHref = prd.sample
    ? '/editor?sample=1'
    : `/editor?id=${encodeURIComponent(prd.id)}`;

  const tasks = prd.sample ? buildSampleTaskPrompts(prd) : tasksByKey[cacheKey];
  const errMsg = !prd.sample ? errorByKey[cacheKey] : undefined;

  if (!tasks) {
    if (errMsg) {
      return (
        <div className="app-main">
          <div className="app-wrap app-wrap--narrow">
            <AppTopline label="TASK PROMPT" meta={`${type.label} · GAGAL MEMUAT`} />
            <StatePanel
              eyebrow="TASK PROMPT"
              title={
                <>
                  Task prompt belum berhasil <em>disusun.</em>
                </>
              }
              copy={errMsg}
              actions={
                <>
                  <button
                    className="btn btn--primary"
                    type="button"
                    id="retry-tasks"
                    onClick={() => {
                      void fetchTasks();
                    }}
                  >
                    Coba lagi
                  </button>
                  <Link className="btn btn--outline" to={editorHref}>
                    Kembali ke Editor
                  </Link>
                </>
              }
            />
            <AppFooter />
          </div>
        </div>
      );
    }

    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="TASK PROMPT" meta={`${type.label} · MENYUSUN TASK`} />
          <ProcessingCard
            statusLabel="MEMECAH PRD"
            rightMeta={type.label}
            title={
              <>
                Menyusun urutan <em>task prompt.</em>
              </>
            }
            copy={`Memecah "${prd.title}" menjadi langkah kerja kecil yang siap disalin satu per satu ke AI coding tool.`}
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const doneCount = tasks.filter((t) => Boolean(checklist[t.n])).length;

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2300);
  };

  const handleCopySingle = (task: TaskPromptItem) => {
    copyText(task.text)
      .then(() => {
        markCopied(`task-${task.n}`);
        showToast(`Task ${task.num} disalin. Tempel ke AI coding tool.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks task lalu salin manual.');
      });
  };

  const handleCopyAll = () => {
    const combined = tasks
      .map(
        (task) => `TASK ${task.num} DARI ${tasks.length}: ${task.title}\n\n${task.text}`
      )
      .join('\n\n========================================\n\n');
    copyText(combined)
      .then(() => {
        markCopied('all');
        showToast(`${tasks.length} task prompt disalin berurutan.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Salin task satu per satu secara manual.');
      });
  };

  const handleToggleDone = (taskNum: number, checked: boolean) => {
    const next = { ...checklist, [taskNum]: checked };
    setChecklist(next);
    saveChecklist(prdStorageKey, next);
    if (checked) {
      showToast(`Task ${taskNum} ditandai selesai. Lanjut ke task berikutnya!`);
    }
  };

  return (
    <div className="app-main">
      <div className="app-wrap">
        <AppTopline
          label="TASK PROMPT"
          meta={`${type.label} · ${tasks.length} TASK BERURUTAN`}
        />

        <header className="page-head">
          <span className="mono eyebrow">TASK PROMPT</span>
          <h1 className="page-title">
            Langkah kecil berurutan, <em>satu per satu.</em>
          </h1>
          <p className="page-lede">
            Salin setiap task ke AI coding tool secara berurutan. Periksa hasil tiap task sebelum
            lanjut, dan jangan menggabungkan beberapa task dalam satu permintaan.
          </p>
        </header>

        <div className="editor-notices">
          <div className="notice">
            <span className="notice__mark" aria-hidden="true" />
            <div>
              Urutan task di bawah disusun AI dari PRD dan jawabanmu. Kamu bisa menyalin tiap task
              satu per satu dan menandai progres pengerjaan.
            </div>
          </div>
        </div>

        <div className="task-toolbar">
          <div className="task-source">
            <span className="mono">SUMBER</span>
            <strong>{prd.title}</strong>
            <span>· Versi {prd.currentVersion}</span>
            {prd.sample ? <span className="tag tag--indigo">Contoh</span> : null}
          </div>
          <div className="task-toolbar__actions">
            <button
              className={`btn btn--primary btn--sm${copiedKey === 'all' ? ' is-copied' : ''}`}
              type="button"
              id="copy-all-tasks"
              onClick={handleCopyAll}
            >
              {copiedKey === 'all' ? 'Semua tersalin' : 'Salin semua'}
            </button>
            <button
              className="btn btn--outline btn--sm"
              type="button"
              id="open-task-design-export"
              onClick={() => setExportOpen(true)}
            >
              DESIGN.md
            </button>
            <Link className="btn btn--outline btn--sm" to={editorHref}>
              Kembali ke Editor
            </Link>
          </div>
        </div>

        <div
          className="task-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={tasks.length}
          aria-valuenow={doneCount}
          aria-label="Kemajuan task"
        >
          <span className="task-progress__label">
            <span className="mono">KEMAJUAN</span>{' '}
            <strong>
              {doneCount} dari {tasks.length}
            </strong>{' '}
            task selesai
          </span>
          <div className="task-progress__bar">
            <span
              className="task-progress__fill"
              style={{ width: `${Math.round((doneCount / tasks.length) * 100)}%` }}
            />
          </div>
        </div>

        <ol className="task-list">
          {tasks.map((task) => {
            const done = Boolean(checklist[task.n]);
            const isCopied = copiedKey === `task-${task.n}`;
            return (
              <li
                key={task.n}
                className={`task-card${done ? ' is-done' : ''}`}
                data-task={task.n}
              >
                <span className="task-card__num" aria-hidden="true">
                  {task.num}
                </span>
                <div className="task-card__body">
                  <div className="task-card__meta">
                    <span className="mono">
                      URUTAN {task.n} DARI {tasks.length}
                    </span>
                    <span className="mono task-card__tag">{task.tag}</span>
                  </div>
                  <h2 className="task-card__title">{task.title}</h2>
                  <p className="task-card__text">{task.text}</p>
                </div>
                <div className="task-card__actions">
                  <button
                    className={`btn btn--outline btn--xs task-card__copy${
                      isCopied ? ' is-copied' : ''
                    }`}
                    type="button"
                    aria-label={
                      isCopied
                        ? 'Tersalin ke papan klip'
                        : `Salin Task ${task.num}: ${task.title}`
                    }
                    onClick={() => handleCopySingle(task)}
                  >
                    {isCopied ? 'Tersalin' : 'Salin'}
                  </button>
                  <label className="task-checkbox" title="Tandai selesai">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={done}
                      aria-label={`Tandai Task ${task.num} sebagai selesai`}
                      onChange={(event) => handleToggleDone(task.n, event.target.checked)}
                    />
                    <span className="task-checkbox__box" aria-hidden="true" />
                    <span className="task-checkbox__label">Selesai</span>
                  </label>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="task-note">
          Tip: tempel satu task per percakapan. Setelah AI coding selesai, minta ringkasan berkas
          yang diubah dan hasil pengujian sebelum memberi task berikutnya.
        </p>

        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          prd={prd}
          sections={prd.sections}
          versionNumber={prd.currentVersion || 1}
          initialTab="design"
        />

        <AppFooter />
      </div>
    </div>
  );
}
