import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { Dialog } from '../components/Dialog';
import { ExportDialog } from '../components/ExportDialog';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { LatticeLoader } from '../components/ui/LatticeLoader';
import {
  loadSubChecklist,
  saveSubChecklist,
  subtaskStorageKey,
  TaskSubtasksList
} from '../components/TaskSubtasksList';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { buildTaskCodePreview, formatTaskDoneToast } from '../lib/audit-helpers';
import { copyText } from '../lib/clipboard';
import { buildSampleTaskPrompts, getSamplePrd } from '../lib/export-builders';
import { PROJECT_TYPES } from '../lib/project-data';
import {
  filterTasksByStatusAndSubtasks,
  formatSubtasksMarkdownChecklist,
  getOverallSubtaskTotals,
  type SubtaskStatusFilter,
  type TaskStatusFilter
} from '../lib/task-checklist';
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
  const [subChecklist, setSubChecklist] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<TaskStatusFilter>('all');
  const [subtaskFilter, setSubtaskFilter] = useState<SubtaskStatusFilter>('all');
  const [exportOpen, setExportOpen] = useState(false);
  const [codeModalTask, setCodeModalTask] = useState<TaskPromptItem | null>(null);
  const [codeContent, setCodeContent] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const codeTimerRef = useRef<number | null>(null);
  const codeRequestIdRef = useRef(0);

  const clearCodePreviewTimer = () => {
    if (codeTimerRef.current !== null) {
      window.clearTimeout(codeTimerRef.current);
      codeTimerRef.current = null;
    }
  };

  useEffect(() => clearCodePreviewTimer, []);

  const closeCodeModal = () => {
    clearCodePreviewTimer();
    codeRequestIdRef.current += 1;
    setLoadingCode(false);
    setCodeModalTask(null);
  };

  const handlePreviewCode = (task: TaskPromptItem) => {
    clearCodePreviewTimer();
    const requestId = ++codeRequestIdRef.current;
    setCodeModalTask(task);
    setLoadingCode(true);
    setCodeContent('');
    const currentPrdTitle = prd?.title;
    codeTimerRef.current = window.setTimeout(() => {
      codeTimerRef.current = null;
      if (codeRequestIdRef.current !== requestId) return;
      setCodeContent(buildTaskCodePreview(task, currentPrdTitle));
      setLoadingCode(false);
    }, 350);
  };

  const prd = isSample ? getSamplePrd() : queryId ? findPrd(queryId) : null;
  const prdStorageKey = isSample ? 'sample' : prd?.id || 'sample';

  useEffect(() => {
    setChecklist(loadChecklist(prdStorageKey));
    setSubChecklist(loadSubChecklist(prdStorageKey));
    setFilter('all');
    setSubtaskFilter('all');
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
  const chatContextId = prd.sample ? 'sample' : prd.id;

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
  const todoCount = tasks.length - doneCount;
  const subTotals = getOverallSubtaskTotals(tasks, subChecklist);
  const nextTask = tasks.find((t) => !checklist[t.n]) ?? null;
  const visibleTasks = filterTasksByStatusAndSubtasks(
    tasks,
    checklist,
    subChecklist,
    filter,
    subtaskFilter
  );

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
        showToast(`Task ${task.num} disalin ke papan klip.`);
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
        showToast(`${tasks.length} task prompt disalin ke papan klip.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Salin task satu per satu secara manual.');
      });
  };

  const handleCopyMarkdownChecklist = () => {
    const markdown = formatSubtasksMarkdownChecklist(prd.title, tasks, checklist, subChecklist);
    copyText(markdown)
      .then(() => {
        markCopied('checklist');
        showToast('Checklist sub-task Markdown disalin ke papan klip.');
      })
      .catch(() => {
        showToast('Gagal menyalin checklist otomatis.');
      });
  };

  const handleToggleDone = (taskNum: number, checked: boolean) => {
    const next = { ...checklist, [taskNum]: checked };
    setChecklist(next);
    saveChecklist(prdStorageKey, next);
    if (checked) {
      showToast(formatTaskDoneToast(taskNum, tasks.map((item) => item.n), next));
    }
  };

  const handleToggleSubtask = (taskNum: number, subId: string, checked: boolean) => {
    const key = subtaskStorageKey(taskNum, subId);
    const next = { ...subChecklist, [key]: checked };
    setSubChecklist(next);
    saveSubChecklist(prdStorageKey, next);
  };

  const hasSubProgress = Object.values(subChecklist).some(Boolean);

  const handleResetChecklist = () => {
    setChecklist({});
    setSubChecklist({});
    saveChecklist(prdStorageKey, {});
    saveSubChecklist(prdStorageKey, {});
    setFilter('all');
    setSubtaskFilter('all');
    showToast('Progres checklist direset.');
  };

  return (
    <div className="app-main">
      <div className="app-wrap">
        <AppTopline
          label="TASK PROMPT"
          meta={`${type.label} · ${tasks.length} TASK BERURUTAN`}
        />

        <header className="page-head">
          <h1 className="page-title">
            Langkah kecil berurutan, <em>satu per satu.</em>
          </h1>
          <p className="page-lede">
            Salin satu per satu ke AI coding tool secara berurutan, lalu periksa hasilnya sebelum
            lanjut.
          </p>
        </header>

        <div className="task-toolbar">
          <div className="task-source">
            <strong>{prd.title}</strong>
            <span>· V{prd.currentVersion}</span>
            {prd.sample ? <span>· Contoh</span> : null}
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
              className={`btn btn--outline btn--sm${copiedKey === 'checklist' ? ' is-copied' : ''}`}
              type="button"
              id="copy-subtasks-md"
              onClick={handleCopyMarkdownChecklist}
              title="Salin seluruh sub-task sebagai daftar checklist Markdown"
            >
              {copiedKey === 'checklist' ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {copiedKey === 'checklist' ? 'Checklist tersalin' : 'Checklist .md'}
              </span>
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

        <div className="task-progress-row">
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
              <strong className="tabular-nums">
                {doneCount} dari {tasks.length} task selesai
                {subTotals.totalSubtasks > 0
                  ? ` · ${subTotals.doneSubtasks}/${subTotals.totalSubtasks} sub-task`
                  : ''}
              </strong>
            </span>
            <div className="task-progress__bar">
              <span
                className="task-progress__fill"
                style={{
                  transform: `scaleX(${tasks.length > 0 ? doneCount / tasks.length : 0})`
                }}
              />
            </div>
          </div>

          <div className="task-filter-bar">
            <div className="task-filter-groups">
              <div className="analytics-segmented" role="tablist" aria-label="Filter status task">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'all'}
                  className={`analytics-seg-btn${filter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  Semua ({tasks.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'todo'}
                  className={`analytics-seg-btn${filter === 'todo' ? ' is-active' : ''}`}
                  onClick={() => setFilter('todo')}
                >
                  Belum ({todoCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'done'}
                  className={`analytics-seg-btn${filter === 'done' ? ' is-active' : ''}`}
                  onClick={() => setFilter('done')}
                >
                  Selesai ({doneCount})
                </button>
              </div>

              {subTotals.totalSubtasks > 0 ? (
                <div className="task-subfilter-wrap">
                  <span className="task-filter-label mono">SUB-TASK</span>
                  <div
                    className="analytics-segmented"
                    role="tablist"
                    aria-label="Filter task berdasarkan status sub-task"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={subtaskFilter === 'all'}
                      className={`analytics-seg-btn${subtaskFilter === 'all' ? ' is-active' : ''}`}
                      onClick={() => setSubtaskFilter('all')}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={subtaskFilter === 'pending'}
                      className={`analytics-seg-btn${
                        subtaskFilter === 'pending' ? ' is-active' : ''
                      }`}
                      onClick={() => setSubtaskFilter('pending')}
                    >
                      Tertunda ({subTotals.tasksWithPendingSubtasks})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={subtaskFilter === 'completed'}
                      className={`analytics-seg-btn${
                        subtaskFilter === 'completed' ? ' is-active' : ''
                      }`}
                      onClick={() => setSubtaskFilter('completed')}
                    >
                      Tuntas ({subTotals.tasksWithCompletedSubtasks})
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {doneCount > 0 || hasSubProgress ? (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={handleResetChecklist}
              >
                Reset progres
              </button>
            ) : null}
          </div>
        </div>

        {visibleTasks.length === 0 ? (
          <div
            key={`empty-${filter}-${subtaskFilter}`}
            className="task-empty-filter tab-panel-enter"
          >
            <p>
              {subtaskFilter === 'pending'
                ? 'Tidak ada task dengan sub-task tertunda pada filter ini.'
                : subtaskFilter === 'completed'
                  ? 'Belum ada task dengan seluruh sub-task tuntas pada filter ini.'
                  : filter === 'todo'
                    ? 'Semua task sudah ditandai selesai.'
                    : 'Belum ada task yang ditandai selesai.'}
            </p>
            <button
              type="button"
              className="btn btn--outline btn--xs"
              onClick={() => {
                setFilter('all');
                setSubtaskFilter('all');
              }}
            >
              Tampilkan semua task
            </button>
          </div>
        ) : (
          <ol key={`list-${filter}-${subtaskFilter}`} className="task-list tab-panel-enter">
            {visibleTasks.map((task) => {
              const done = Boolean(checklist[task.n]);
              const isNext = Boolean(nextTask && nextTask.n === task.n);
              const isCopied = copiedKey === `task-${task.n}`;
              return (
                <li
                  key={task.n}
                  className={`task-card${done ? ' is-done' : ''}${isNext ? ' is-next' : ''}`}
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
                      <span aria-hidden="true">·</span>
                      <span className="mono task-card__tag">{task.tag}</span>
                      {isNext ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="mono task-card__next-label">
                            PRIORITAS BERIKUTNYA
                          </span>
                        </>
                      ) : null}
                    </div>
                    <h2 className="task-card__title">{task.title}</h2>
                    <p className="task-card__text">{task.text}</p>
                    <TaskSubtasksList
                      task={task}
                      subChecklist={subChecklist}
                      onToggle={handleToggleSubtask}
                    />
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
                    <button
                      className="btn btn--outline btn--xs"
                      type="button"
                      onClick={() => handlePreviewCode(task)}
                    >
                      Pratinjau Kode
                    </button>
                    <Link
                      className="btn btn--ghost btn--xs"
                      to="/chat"
                      state={{
                        initialPrdId: chatContextId,
                        initialRoleId: 'reasoning',
                        initialMessage: `Bantu jelaskan rincian file, validasi, dan kasus tepi untuk mengerjakan Task ${task.num} (${task.title}):\n\n${task.text}`
                      }}
                    >
                      Tanya Pomi
                    </Link>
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
        )}

        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          prd={prd}
          sections={prd.sections}
          versionNumber={prd.currentVersion || 1}
          initialTab="design"
        />

        <Dialog
          open={Boolean(codeModalTask)}
          onClose={closeCodeModal}
          eyebrow="CONTOH KERANGKA ILUSTRATIF"
          title={codeModalTask ? `Contoh Kerangka: ${codeModalTask.title}` : 'Contoh Kerangka Kode'}
          footer={
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', width: '100%' }}>
              <button className="btn btn--ghost btn--sm" type="button" onClick={closeCodeModal}>
                Tutup
              </button>
              <button
                className="btn btn--primary btn--sm"
                type="button"
                disabled={loadingCode || !codeContent}
                onClick={() => {
                  copyText(codeContent).then(() => showToast('Contoh kerangka disalin ke papan klip.'));
                }}
              >
                Salin Kerangka
              </button>
            </div>
          }
        >
          <div className="dialog__body">
            {loadingCode ? (
              <div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}>
                <LatticeLoader
                  grid={3}
                  pattern="arrow"
                  shape="round"
                  color="#4338ca"
                  cellSize={5}
                  gap={2}
                  fontSize={13}
                  label="Menyiapkan contoh kerangka ilustratif…"
                />
              </div>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-[#525252] mb-3">
                  Ini adalah contoh kerangka komponen ilustratif untuk gambaran struktur UI, bukan kode produksi yang dibuat otomatis oleh AI.
                </p>
                <pre className="export-preview" tabIndex={0}>
                  {codeContent}
                </pre>
              </>
            )}
          </div>
        </Dialog>

        <AppFooter />
      </div>
    </div>
  );
}
