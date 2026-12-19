import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileText,
  ListChecks,
  MessageSquare,
  Pencil,
  Plug,
  RotateCcw,
  X
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatedHeading } from '../components/AnimatedHeading';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ExportDialog } from '../components/ExportDialog';
import { MarkdownView } from '../components/MarkdownView';
import { PrdCompletionChart } from '../components/PrdCompletionChart';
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
import { useReveal } from '../hooks/useReveal';
import { useToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { WorkspaceModeSwitcher } from '../components/WorkspaceModeSwitcher';
import { copyText } from '../lib/clipboard';
import {
  buildSampleTaskPrompts,
  cloneSections,
  getSamplePrd,
  regenerateSampleSectionContent
} from '../lib/export-builders';
import { formatRelative } from '../lib/formatters';
import { PROJECT_TYPES, QUESTIONS } from '../lib/project-data';
import {
  filterTasksByStatusAndSubtasks,
  formatSubtasksMarkdownChecklist,
  getOverallSubtaskTotals,
  type SubtaskStatusFilter,
  type TaskStatusFilter
} from '../lib/task-checklist';
import { requestRegenerateSection, requestTaskPrompts } from '../services/api';
import {
  addPrdVersionToFirestore,
  loadPrdByIdFromFirestore,
  updatePrdTechStackInFirestore,
  updatePrdTitleInFirestore
} from '../services/firestore';
import type {
  ExportKind,
  PrdDocument,
  PrdSection,
  PrdSectionId,
  TaskPromptItem
} from '../types';

type WorkspaceTab = 'summary' | 'prd' | 'tasks';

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

export function EditorPRD() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isSample = searchParams.get('sample') === '1';
  const queryId = searchParams.get('id') || '';
  const initialTabParam = searchParams.get('tab');

  const { findPrd, upsertPrd } = usePrdStore();
  const { showToast } = useToast();
  const { isDeveloperMode } = useWorkspaceMode();

  const [samplePrd, setSamplePrd] = useState<PrdDocument>(() => getSamplePrd());
  const [loadingById, setLoadingById] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() =>
    initialTabParam === 'prd' || initialTabParam === 'tasks' ? initialTabParam : 'summary'
  );

  // Inline title & tech stack edit state
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [techStackDraft, setTechStackDraft] = useState('');
  const [savingTechStack, setSavingTechStack] = useState(false);

  // Document editing & versioning state
  const [viewVersion, setViewVersion] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<PrdSectionId | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [regenOpenId, setRegenOpenId] = useState<PrdSectionId | null>(null);
  const [regenInstructions, setRegenInstructions] = useState<Record<string, string>>({});
  const [busySectionId, setBusySectionId] = useState<PrdSectionId | null>(null);
  const [copiedSectionId, setCopiedSectionId] = useState<PrdSectionId | null>(null);
  const [activeJumpId, setActiveJumpId] = useState<PrdSectionId | null>(null);

  const [sideOpen, setSideOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<ExportKind>('prd');

  // Embedded Task Prompt state
  const [tasksByKey, setTasksByKey] = useState<Record<string, TaskPromptItem[]>>({});
  const [taskErrorByKey, setTaskErrorByKey] = useState<Record<string, string>>({});
  const [taskLoadingKey, setTaskLoadingKey] = useState<string | null>(null);
  const [taskCopiedKey, setTaskCopiedKey] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});
  const [subChecklist, setSubChecklist] = useState<Record<string, boolean>>({});
  const [taskFilter, setTaskFilter] = useState<TaskStatusFilter>('all');
  const [subtaskFilter, setSubtaskFilter] = useState<SubtaskStatusFilter>('all');

  // Bottom sticky chat composer state
  const [chatFollowUp, setChatFollowUp] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef<HTMLElement | null>(null);
  const hasPlacedIndicatorRef = useRef(false);
  const [tabIndicator, setTabIndicator] = useState<{
    left: number;
    top: number;
    width: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, ready: false });
  const [tabIndicatorAnimated, setTabIndicatorAnimated] = useState(false);

  const storePrd = !isSample && queryId ? findPrd(queryId) : null;
  const prd = isSample ? samplePrd : storePrd;
  const prdStorageKey = isSample ? 'sample' : prd?.id || 'sample';

  useEffect(() => {
    setViewVersion(null);
    setEditingId(null);
    setRegenOpenId(null);
    setBusySectionId(null);
    setCopiedSectionId(null);
    setSideOpen(false);
    setTitleEditing(false);
    setLoadError(null);
    setActiveTab(
      initialTabParam === 'prd' || initialTabParam === 'tasks' ? initialTabParam : 'summary'
    );
    if (isSample) {
      setSamplePrd(getSamplePrd());
    }
  }, [isSample, queryId, initialTabParam]);

  useEffect(() => {
    setChecklist(loadChecklist(prdStorageKey));
    setSubChecklist(loadSubChecklist(prdStorageKey));
    setTaskFilter('all');
    setSubtaskFilter('all');
  }, [prdStorageKey]);

  useEffect(() => {
    setTechStackDraft(prd?.techStack || '');
  }, [prd?.id, prd?.techStack]);

  useEffect(() => {
    if (isSample || !queryId) return;
    if (storePrd && storePrd.versionsLoaded) return;

    let cancelled = false;
    setLoadingById(!storePrd);
    setLoadError(null);

    loadPrdByIdFromFirestore(queryId)
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) {
          upsertPrd(loaded);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        if (!storePrd) {
          setLoadError(error instanceof Error ? error.message : 'Gagal memuat PRD.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingById(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSample, queryId, storePrd?.versionsLoaded, upsertPrd]);

  useReveal(rootRef, [prd?.id, prd?.currentVersion, viewVersion, activeTab], { instant: true });

  useEffect(() => {
    if (activeTab !== 'prd' || !prd || typeof IntersectionObserver === 'undefined') return;
    const container = rootRef.current;
    if (!container) return;

    const sectionEls = Array.from(
      container.querySelectorAll<HTMLElement>('.prd-section[data-section]')
    );
    if (!sectionEls.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const secId = visible[0].target.getAttribute('data-section') as PrdSectionId | null;
          if (secId) setActiveJumpId(secId);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );

    for (const el of sectionEls) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [activeTab, prd?.id, prd?.currentVersion, viewVersion]);

  const currentVersionNumForTasks = prd ? Number(prd.currentVersion) || 1 : 1;
  const viewedVersionForTasks =
    prd && viewVersion !== null && viewVersion !== currentVersionNumForTasks
      ? prd.versions.find((v) => Number(v.n) === viewVersion) ?? null
      : null;
  const displayVersionForTasks = viewedVersionForTasks
    ? Number(viewedVersionForTasks.n)
    : currentVersionNumForTasks;
  const taskCacheKey = prd ? `${prd.id || 'sample'}:v${displayVersionForTasks}` : '';

  const loadTasksForCurrentPrd = async () => {
    if (!prd || prd.sample || !taskCacheKey) return;
    if (taskLoadingKey === taskCacheKey) return;

    const sectionsForTasks = viewedVersionForTasks ? viewedVersionForTasks.sections : prd.sections;

    setTaskLoadingKey(taskCacheKey);
    setTaskErrorByKey((prev) => {
      const next = { ...prev };
      delete next[taskCacheKey];
      return next;
    });

    try {
      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestTaskPrompts({
        title: prd.title,
        projectType: prd.projectType,
        sections: sectionsForTasks,
        slotId: activeSlotId
      });
      if (Array.isArray(res.tasks) && res.tasks.length) {
        setTasksByKey((prev) => ({ ...prev, [taskCacheKey]: res.tasks }));
      } else {
        setTaskErrorByKey((prev) => ({
          ...prev,
          [taskCacheKey]: 'Server sedang sibuk, coba lagi sebentar.'
        }));
      }
    } catch (error) {
      setTaskErrorByKey((prev) => ({
        ...prev,
        [taskCacheKey]:
          error instanceof Error && error.message
            ? error.message
            : 'Server sedang sibuk, coba lagi sebentar.'
      }));
    } finally {
      setTaskLoadingKey((prev) => (prev === taskCacheKey ? null : prev));
    }
  };

  useEffect(() => {
    if (activeTab !== 'tasks' || !prd || prd.sample || !taskCacheKey) return;
    if (tasksByKey[taskCacheKey] || taskErrorByKey[taskCacheKey]) return;
    void loadTasksForCurrentPrd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, prd?.id, taskCacheKey]);

  const tasksCountForTabs = prd
    ? prd.sample
      ? buildSampleTaskPrompts(prd).length
      : tasksByKey[taskCacheKey]?.length ?? 0
    : 0;
  const displaySectionsLenForTabs = prd
    ? (viewedVersionForTasks ? viewedVersionForTasks.sections : prd.sections).length
    : 0;

  useLayoutEffect(() => {
    const navEl = tabsRef.current;
    if (!navEl) {
      hasPlacedIndicatorRef.current = false;
      setTabIndicatorAnimated(false);
      return;
    }

    const measure = () => {
      const activeEl = navEl.querySelector<HTMLElement>('.prd-tab.is-active');
      if (!activeEl) return;
      const nextLeft = activeEl.offsetLeft;
      const nextTop = activeEl.offsetTop + activeEl.offsetHeight - 2;
      const nextWidth = activeEl.offsetWidth;
      setTabIndicator((prev) =>
        prev.ready && prev.left === nextLeft && prev.top === nextTop && prev.width === nextWidth
          ? prev
          : {
              left: nextLeft,
              top: nextTop,
              width: nextWidth,
              ready: true
            }
      );
      if (!hasPlacedIndicatorRef.current) {
        hasPlacedIndicatorRef.current = true;
        window.requestAnimationFrame(() => {
          setTabIndicatorAnimated(true);
        });
      }
    };

    measure();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(navEl);
      const activeEl = navEl.querySelector<HTMLElement>('.prd-tab.is-active');
      if (activeEl) observer.observe(activeEl);
    }

    window.addEventListener('resize', measure);
    let cancelled = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [activeTab, prd?.id, tasksCountForTabs, displaySectionsLenForTabs]);

  if (loadingById && !prd) {
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="MEMUAT PRD" />
          <ProcessingCard
            statusLabel="MEMUAT PRD"
            title={
              <>
                Membuka <em>PRD</em> dari riwayat.
              </>
            }
            copy="Mengambil dokumen PRD dan riwayat versinya dari Firestore."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (loadError && !prd) {
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="GAGAL MEMUAT" />
          <StatePanel
            eyebrow="TERJADI KENDALA"
            title={
              <>
                PRD belum berhasil <em>dimuat.</em>
              </>
            }
            copy={loadError}
            actions={
              <>
                <Link className="btn btn--primary" to="/riwayat">
                  Buka Riwayat
                </Link>
                <Link className="btn btn--outline" to="/buat">
                  Buat PRD baru
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (!prd) {
    const hasId = Boolean(queryId);
    return (
      <div className="app-main" ref={rootRef}>
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="EDITOR PRD" step={3} meta="PRD TIDAK DITEMUKAN" />
          <StatePanel
            eyebrow={hasId ? 'PRD TIDAK DITEMUKAN' : 'BELUM ADA PRD DIBUKA'}
            title={
              hasId ? (
                <>
                  PRD itu tidak ada di <em>riwayat</em> sesi ini.
                </>
              ) : (
                <>
                  Pilih PRD dari riwayat atau <em>mulai</em> dari ide baru.
                </>
              )
            }
            copy={
              hasId
                ? 'Mungkin tautannya berasal dari perangkat lain atau sesi anonim yang berbeda.'
                : 'Editor membutuhkan PRD yang sudah dibuat. Kamu juga bisa membuka contoh PRD untuk melihat kesepuluh bagiannya.'
            }
            actions={
              <>
                <Link className="btn btn--primary" to="/buat">
                  Buat PRD <span aria-hidden="true">→</span>
                </Link>
                <Link className="btn btn--outline" to="/editor?sample=1">
                  Lihat contoh PRD
                </Link>
                {hasId ? (
                  <Link className="btn btn--ghost" to="/riwayat">
                    Buka Riwayat
                  </Link>
                ) : null}
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const type = PROJECT_TYPES[prd.projectType] ?? PROJECT_TYPES['web-crud'];
  const currentVersionNum = Number(prd.currentVersion) || 1;
  const viewedVersionObj =
    viewVersion !== null && viewVersion !== currentVersionNum
      ? prd.versions.find((v) => Number(v.n) === viewVersion) ?? null
      : null;

  const displayVersion = viewedVersionObj ? Number(viewedVersionObj.n) : currentVersionNum;
  const displaySections = viewedVersionObj ? viewedVersionObj.sections : prd.sections;
  const visibleSections = isDeveloperMode
    ? displaySections
    : displaySections.filter((s) => s.id === 'ringkasan' || s.id === 'fitur');
  const archived = displayVersion !== currentVersionNum;
  const busyAny = busySectionId !== null || savingEdit;
  const nextVersionNumber =
    prd.versions.reduce((max, v) => Math.max(max, Number(v.n) || 0), 0) + 1;

  const chatContextId = prd.sample ? 'sample' : prd.id;
  const timeText = archived
    ? `Diarsipkan ${formatRelative(viewedVersionObj?.createdAt || prd.updatedAt)}`
    : `Diperbarui ${formatRelative(prd.updatedAt)}`;

  const sortedVersions = prd.versions.slice().sort((a, b) => Number(b.n) - Number(a.n));
  const clarifyQuestions = QUESTIONS[prd.projectType] ?? QUESTIONS['web-crud'];

  const isSectionEdited = (sectionId: PrdSectionId, currentContent: string): boolean => {
    if (!prd.versions || prd.versions.length <= 1) return false;
    const original = prd.versions[0]?.sections.find((s) => s.id === sectionId);
    return Boolean(original && original.content !== currentContent);
  };

  const handleStartTitleEdit = () => {
    setTitleDraft(prd.title);
    setTitleEditing(true);
  };

  const handleCancelTitleEdit = () => {
    setTitleEditing(false);
    setTitleDraft(prd.title);
  };

  const handleSaveTitle = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    const cleaned = titleDraft.trim().slice(0, 200);
    if (!cleaned) {
      showToast('Judul PRD tidak boleh kosong.');
      return;
    }
    if (cleaned === prd.title) {
      setTitleEditing(false);
      return;
    }

    if (prd.sample) {
      setSamplePrd((prev) => ({
        ...prev,
        title: cleaned,
        updatedAt: new Date().toISOString()
      }));
      setTitleEditing(false);
      showToast('Judul contoh PRD diperbarui.');
      return;
    }

    setSavingTitle(true);
    try {
      await updatePrdTitleInFirestore(prd.id, cleaned);
      upsertPrd({
        ...prd,
        title: cleaned,
        updatedAt: new Date().toISOString()
      });
      setTitleEditing(false);
      showToast('Judul PRD disimpan.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan judul PRD.');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancelTitleEdit();
    }
  };

  const handleSaveTechStack = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    const cleaned = techStackDraft.replace(/\s+/g, ' ').trim().slice(0, 240);
    if (cleaned === (prd.techStack || '')) {
      return;
    }

    if (prd.sample) {
      setSamplePrd((prev) => ({
        ...prev,
        techStack: cleaned,
        updatedAt: new Date().toISOString()
      }));
      setTechStackDraft(cleaned);
      showToast('Tech stack contoh diperbarui.');
      return;
    }

    setSavingTechStack(true);
    try {
      const saved = await updatePrdTechStackInFirestore(prd.id, cleaned);
      upsertPrd({
        ...prd,
        techStack: saved,
        updatedAt: new Date().toISOString()
      });
      setTechStackDraft(saved);
      showToast('Tech stack proyek disimpan.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan tech stack.');
    } finally {
      setSavingTechStack(false);
    }
  };

  const commitNewVersion = async (newSections: PrdSection[], note: string): Promise<number> => {
    if (prd.sample) {
      const now = new Date().toISOString();
      const nextN = nextVersionNumber;
      const cloned = cloneSections(newSections);
      setSamplePrd((prev) => ({
        ...prev,
        sections: cloned,
        currentVersion: nextN,
        updatedAt: now,
        versions: [
          ...prev.versions,
          {
            n: nextN,
            label: `Versi ${nextN}`,
            note,
            createdAt: now,
            sections: cloneSections(cloned)
          }
        ]
      }));
      return nextN;
    }

    const savedVersion = await addPrdVersionToFirestore(prd, newSections, note);
    const updated: PrdDocument = {
      ...prd,
      sections: cloneSections(newSections),
      currentVersion: savedVersion.n,
      updatedAt: savedVersion.createdAt,
      versions: [...prd.versions, savedVersion]
    };
    upsertPrd(updated);
    return savedVersion.n;
  };

  const handleToggleEdit = (section: PrdSection) => {
    if (busyAny) return;
    if (editingId === section.id) {
      setEditingId(null);
      setEditError('');
      return;
    }
    setEditingId(section.id);
    setEditDraft(section.content);
    setEditError('');
    setRegenOpenId(null);
  };

  const handleToggleRegen = (sectionId: PrdSectionId) => {
    if (busyAny) return;
    setRegenOpenId((prev) => (prev === sectionId ? null : sectionId));
    setEditingId(null);
  };

  const handleCopySection = (section: PrdSection) => {
    const formatted = `## ${section.title}\n\n${section.content}`;
    copyText(formatted)
      .then(() => {
        setCopiedSectionId(section.id);
        showToast(`Bagian "${section.title}" disalin ke papan klip.`);
        window.setTimeout(() => {
          setCopiedSectionId((prev) => (prev === section.id ? null : prev));
        }, 2000);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks bagian lalu salin manual.');
      });
  };

  const handleSaveEdit = async (event: FormEvent, section: PrdSection) => {
    event.preventDefault();
    if (busyAny) return;
    const cleaned = editDraft.replace(/\s+$/, '');
    if (!cleaned.trim()) {
      setEditError('Isi bagian tidak boleh kosong. Tekan Batal untuk menutup tanpa menyimpan.');
      return;
    }
    if (section.content === cleaned) {
      setEditingId(null);
      setEditError('');
      showToast('Tidak ada perubahan pada bagian ini.');
      return;
    }

    const newSections = prd.sections.map((s) =>
      s.id === section.id ? { ...s, content: cleaned } : { ...s }
    );
    setSavingEdit(true);
    try {
      const nextN = await commitNewVersion(newSections, `Edit manual: ${section.title}`);
      setEditingId(null);
      setRegenOpenId(null);
      setViewVersion(null);
      setEditError('');
      showToast(`Bagian "${section.title}" disimpan sebagai Versi ${nextN}.`);
    } catch {
      setEditError('Gagal menyimpan perubahan ke Firestore. Coba lagi sebentar.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRegenerate = async (event: FormEvent, section: PrdSection) => {
    event.preventDefault();
    if (busyAny) return;
    const instruction = (regenInstructions[section.id] || '').trim();

    setEditingId(null);
    setRegenOpenId(null);
    setBusySectionId(section.id);

    try {
      let newContent = '';
      if (prd.sample) {
        newContent = regenerateSampleSectionContent(prd, section.id, instruction);
      } else {
        const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
        const res = await requestRegenerateSection({
          title: prd.title,
          projectType: prd.projectType,
          idea: prd.idea || '',
          answers: prd.answers || {},
          sectionId: section.id,
          currentContent: section.content,
          instruction,
          slotId: activeSlotId
        });
        newContent = res?.content || '';
      }

      if (!newContent) {
        throw new Error('Konten baru kosong.');
      }

      const newSections = prd.sections.map((s) =>
        s.id === section.id ? { ...s, content: newContent } : { ...s }
      );
      const nextN = await commitNewVersion(newSections, `Regenerate: ${section.title}`);
      setViewVersion(null);
      showToast(`Bagian "${section.title}" dibuat ulang sebagai Versi ${nextN}.`);
    } catch (error) {
      showToast(
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk, coba lagi sebentar.'
      );
    } finally {
      setBusySectionId(null);
    }
  };

  const handleRestoreVersion = async () => {
    if (busyAny || !viewedVersionObj) return;
    const oldVersion = displayVersion;
    const newSections = cloneSections(viewedVersionObj.sections);
    setSavingEdit(true);
    try {
      const nextN = await commitNewVersion(newSections, `Pulihkan dari Versi ${oldVersion}`);
      setViewVersion(null);
      setEditingId(null);
      setRegenOpenId(null);
      showToast(`Versi ${oldVersion} dipulihkan sebagai Versi ${nextN}.`);
    } catch {
      showToast('Gagal memulihkan versi. Coba lagi sebentar.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSendFollowUp = (event: FormEvent) => {
    event.preventDefault();
    const message = chatFollowUp.trim();
    if (!message) {
      chatInputRef.current?.focus();
      return;
    }
    navigate('/chat', {
      state: {
        initialPrdId: chatContextId,
        initialMessage: message
      }
    });
  };

  // Task prompt derived state
  const tasks = prd.sample ? buildSampleTaskPrompts(prd) : tasksByKey[taskCacheKey];
  const taskErrMsg = !prd.sample ? taskErrorByKey[taskCacheKey] : undefined;
  const doneCount = tasks ? tasks.filter((t) => Boolean(checklist[t.n])).length : 0;
  const todoCount = tasks ? tasks.length - doneCount : 0;
  const subTotals = tasks
    ? getOverallSubtaskTotals(tasks, subChecklist)
    : {
        totalSubtasks: 0,
        doneSubtasks: 0,
        tasksWithPendingSubtasks: 0,
        tasksWithCompletedSubtasks: 0
      };
  const nextTask = tasks ? tasks.find((t) => !checklist[t.n]) ?? null : null;
  const visibleTasks = tasks
    ? filterTasksByStatusAndSubtasks(tasks, checklist, subChecklist, taskFilter, subtaskFilter)
    : [];

  const markTaskCopied = (key: string) => {
    setTaskCopiedKey(key);
    window.setTimeout(() => {
      setTaskCopiedKey((prev) => (prev === key ? null : prev));
    }, 2300);
  };

  const handleCopySingleTask = (task: TaskPromptItem) => {
    copyText(task.text)
      .then(() => {
        markTaskCopied(`task-${task.n}`);
        showToast(`Task ${task.num} disalin ke papan klip.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks task lalu salin manual.');
      });
  };

  const handleCopyAllTasks = () => {
    if (!tasks?.length) return;
    const combined = tasks
      .map((task) => `TASK ${task.num} DARI ${tasks.length}: ${task.title}\n\n${task.text}`)
      .join('\n\n========================================\n\n');
    copyText(combined)
      .then(() => {
        markTaskCopied('all');
        showToast(`${tasks.length} task prompt disalin ke papan klip.`);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Salin task satu per satu secara manual.');
      });
  };

  const handleCopyMarkdownChecklist = () => {
    if (!tasks?.length) return;
    const markdown = formatSubtasksMarkdownChecklist(prd.title, tasks, checklist, subChecklist);
    copyText(markdown)
      .then(() => {
        markTaskCopied('checklist');
        showToast('Checklist sub-task Markdown disalin ke papan klip.');
      })
      .catch(() => {
        showToast('Gagal menyalin checklist otomatis.');
      });
  };

  const handleToggleTaskDone = (taskNum: number, checked: boolean) => {
    const next = { ...checklist, [taskNum]: checked };
    setChecklist(next);
    saveChecklist(prdStorageKey, next);
    if (checked) {
      showToast(`Task ${taskNum} ditandai selesai.`);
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
    setTaskFilter('all');
    setSubtaskFilter('all');
    showToast('Progres checklist direset.');
  };

  const handleSelectSectionFromChart = (sectionId: PrdSectionId) => {
    setActiveJumpId(sectionId);
    setActiveTab('prd');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = rootRef.current?.querySelector<HTMLElement>(`#sec-${sectionId}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          target.focus({ preventScroll: true });
        }
      });
    });
  };

  return (
    <div className="app-main prd-workspace-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline label="WORKSPACE PRD" step={3} />

        {/* Compact Project Top Bar */}
        <header className="prd-topbar" aria-label="Header proyek PRD">
          <div className="prd-topbar__main">
            <div className="prd-topbar__title-block">
              {titleEditing ? (
                <form className="prd-title-form" onSubmit={handleSaveTitle} noValidate>
                  <label className="sr-only" htmlFor="prd-inline-title">
                    Ubah judul PRD
                  </label>
                  <input
                    id="prd-inline-title"
                    className="input prd-title-input"
                    type="text"
                    maxLength={200}
                    autoFocus
                    disabled={savingTitle}
                    value={titleDraft}
                    onKeyDown={handleTitleKeyDown}
                    onChange={(event) => setTitleDraft(event.target.value)}
                  />
                  <button
                    className="btn btn--primary btn--xs prd-title-icon-btn"
                    type="submit"
                    aria-label="Simpan judul PRD"
                    disabled={savingTitle}
                  >
                    <Check size={14} aria-hidden="true" />
                    <span className="sr-only">Simpan</span>
                  </button>
                  <button
                    className="btn btn--ghost btn--xs prd-title-icon-btn"
                    type="button"
                    aria-label="Batal ubah judul"
                    disabled={savingTitle}
                    onClick={handleCancelTitleEdit}
                  >
                    <X size={14} aria-hidden="true" />
                    <span className="sr-only">Batal</span>
                  </button>
                </form>
              ) : (
                <div className="prd-title-display">
                  <h1 className="prd-topbar__title">{prd.title}</h1>
                  <button
                    type="button"
                    className="prd-title-edit-btn"
                    aria-label="Edit judul PRD"
                    title="Ubah judul PRD"
                    onClick={handleStartTitleEdit}
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="prd-topbar__meta-row">
                <span className="mono prd-type-badge">
                  {type.label.toUpperCase()} · V{displayVersion}
                  {archived ? ' (ARSIP)' : ''}
                </span>
                <span className="prd-topbar__time">{timeText}</span>
                {prd.sample ? (
                  <span className="mono prd-sample-badge">CONTOH INTERAKTIF</span>
                ) : null}
              </div>
            </div>

            <div className="prd-topbar__actions">
              <WorkspaceModeSwitcher compact />
              <button
                className="btn btn--outline btn--xs"
                type="button"
                id="open-export"
                onClick={() => {
                  setExportTab('prd');
                  setExportOpen(true);
                }}
              >
                <Download size={13} aria-hidden="true" />
                Ekspor
              </button>
              <Link className="btn btn--ghost btn--xs" to="/riwayat">
                Riwayat
              </Link>
            </div>
          </div>

          <div
            className={`mode-collapse${isDeveloperMode ? ' is-open' : ''}`}
            aria-hidden={!isDeveloperMode}
            inert={!isDeveloperMode ? true : undefined}
          >
            <div className="mode-collapse__inner">
              <div className="prd-dev-strip" aria-label="Kontrol Developer Mode">
                <form className="prd-techstack-bar" onSubmit={handleSaveTechStack} noValidate>
                <label className="mono prd-techstack-bar__label" htmlFor="prd-tech-stack-input">
                  TECH STACK
                </label>
                <input
                  id="prd-tech-stack-input"
                  className="input prd-techstack-bar__input"
                  type="text"
                  maxLength={240}
                  disabled={savingTechStack}
                  value={techStackDraft}
                  onChange={(event) => setTechStackDraft(event.target.value)}
                  placeholder="Contoh: Next.js, TypeScript, Tailwind, Firestore"
                />
                <button
                  type="submit"
                  className="btn btn--outline btn--xs prd-techstack-bar__save"
                  disabled={savingTechStack || techStackDraft.trim() === (prd.techStack || '').trim()}
                >
                  {savingTechStack ? 'Menyimpan...' : 'Simpan'}
                </button>
              </form>

              <div className="prd-dev-shortcuts">
                <Link
                  className="btn btn--outline btn--xs"
                  to={`/desain/${prd.sample ? 'sample' : prd.id}`}
                >
                  Live Canvas
                </Link>
                <Link
                  className="btn btn--outline btn--xs"
                  to={`/desain/${prd.sample ? 'sample' : prd.id}?harness=1`}
                >
                  <Plug size={13} aria-hidden="true" />
                  Harness Bridge
                </Link>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    setExportTab('architecture');
                    setExportOpen(true);
                  }}
                >
                  ARCHITECTURE.md
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    setExportTab('database');
                    setExportOpen(true);
                  }}
                >
                  DATABASE.md
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    setExportTab('api-spec');
                    setExportOpen(true);
                  }}
                >
                  API_SPEC.md
                </button>
              </div>
              </div>
            </div>
          </div>

          <PrdCompletionChart
            sections={visibleSections}
            baselineSections={prd.versions[0]?.sections}
            onSelectSection={handleSelectSectionFromChart}
          />

          <nav className="prd-tabs" ref={tabsRef} role="tablist" aria-label="Tampilan proyek PRD">
            <button
              type="button"
              role="tab"
              id="prd-tab-summary"
              aria-selected={activeTab === 'summary'}
              aria-controls="prd-panel-summary"
              className={`prd-tab${activeTab === 'summary' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('summary')}
            >
              <MessageSquare size={14} aria-hidden="true" />
              <span>Ringkasan &amp; Diskusi</span>
            </button>

            <button
              type="button"
              role="tab"
              id="prd-tab-prd"
              aria-selected={activeTab === 'prd'}
              aria-controls="prd-panel-prd"
              className={`prd-tab${activeTab === 'prd' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('prd')}
            >
              <FileText size={14} aria-hidden="true" />
              <span>{isDeveloperMode ? 'Dokumen PRD' : 'Ringkasan & Fitur'}</span>
              <span className="mono prd-tab__count tabular-nums">{visibleSections.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              id="prd-tab-tasks"
              aria-selected={activeTab === 'tasks'}
              aria-controls="prd-panel-tasks"
              className={`prd-tab${activeTab === 'tasks' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('tasks')}
            >
              <ListChecks size={14} aria-hidden="true" />
              <span>{isDeveloperMode ? 'Task Prompt' : 'Prompt Siap Pakai'}</span>
              {tasks ? (
                <span className="mono prd-tab__count tabular-nums">{tasks.length}</span>
              ) : null}
            </button>

            <span
              className={`prd-tabs__indicator${tabIndicatorAnimated ? ' is-animated' : ''}`}
              aria-hidden="true"
              style={{
                width: `${tabIndicator.width}px`,
                transform: `translate3d(${tabIndicator.left}px, ${tabIndicator.top}px, 0)`,
                opacity: tabIndicator.ready ? 1 : 0
              }}
            />
          </nav>
        </header>

        {/* TAB 1: RINGKASAN & DISKUSI */}
        {activeTab === 'summary' ? (
          <section
            key="panel-summary"
            id="prd-panel-summary"
            role="tabpanel"
            aria-labelledby="prd-tab-summary"
            className="prd-conversation tab-panel-enter"
          >
            {/* User Initial Idea Bubble (Right-Aligned) */}
            <div className="prd-bubble-row prd-bubble-row--user">
              <div className="prd-idea-bubble">
                <span className="mono prd-idea-bubble__label">IDE AWAL KAMU</span>
                <p className="prd-idea-bubble__text">
                  {prd.idea?.trim() || 'Ide awal belum tercatat pada dokumen ini.'}
                </p>
              </div>
            </div>

            {/* Assistant Intro Message (Left-Aligned) */}
            <div className="prd-assistant-turn">
              <p className="prd-assistant-turn__copy">
                Menarik! Berikut ringkasan jawaban klarifikasimu sebelum PRD disusun:
              </p>

              {/* Single Structured Summary Card */}
              <article className="prd-qa-card" aria-label="Ringkasan jawaban klarifikasi">
                <div className="prd-qa-card__list">
                  {clarifyQuestions.map((questionItem) => {
                    const answerVal = prd.answers?.[questionItem.id]?.trim();
                    const isSkipped = Boolean(prd.skipped?.[questionItem.id]);

                    return (
                      <div key={questionItem.id} className="prd-qa-item">
                        <div className="prd-qa-item__meta">
                          <span className="mono prd-qa-item__tag">{questionItem.tag}</span>
                        </div>
                        <p className="prd-qa-item__question">{questionItem.question}</p>
                        {answerVal ? (
                          <p className="prd-qa-item__answer">{answerVal}</p>
                        ) : (
                          <p className="prd-qa-item__answer prd-qa-item__answer--empty">
                            {isSkipped
                              ? 'Dilewati saat klarifikasi — AI melengkapi bagian ini otomatis.'
                              : 'Belum diisi secara manual — disusun otomatis dari konteks ide.'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="prd-qa-card__foot">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => setActiveTab('prd')}
                  >
                    {isDeveloperMode
                      ? `Buka Dokumen PRD (${displaySections.length} bagian)`
                      : 'Buka Ringkasan & Fitur Utama'}
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => setActiveTab('tasks')}
                  >
                    {isDeveloperMode ? 'Lihat Task Prompt' : 'Lihat Prompt Siap Pakai'}
                  </button>
                </div>
              </article>
            </div>
          </section>
        ) : null}

        {/* TAB 2: DOKUMEN PRD */}
        {activeTab === 'prd' ? (
          <section
            key="panel-prd"
            id="prd-panel-prd"
            role="tabpanel"
            aria-labelledby="prd-tab-prd"
            className="prd-doc-tab tab-panel-enter"
          >
            <div className="editor-layout">
              <aside
                className={`editor-side${sideOpen ? ' is-open' : ''}`}
                aria-label="Riwayat versi PRD"
              >
                <button
                  className="editor-side__toggle"
                  type="button"
                  id="version-toggle"
                  aria-expanded={sideOpen ? 'true' : 'false'}
                  aria-controls="version-body"
                  onClick={() => setSideOpen((prev) => !prev)}
                >
                  <span className="editor-side__toggle-label">
                    Versi &amp; Daftar Isi <span className="mono">{prd.versions.length}</span>
                  </span>
                  <span className="editor-side__chevron" aria-hidden="true" />
                </button>

                <div className="editor-side__body" id="version-body">
                  <span className="mono editor-side__eyebrow">VERSI TERSIMPAN</span>
                  <h2 className="editor-side__title">Riwayat versi</h2>
                  <p className="editor-side__hint">
                    Pilih versi untuk melihat isinya. Memulihkan versi lama selalu membuat versi
                    baru.
                  </p>

                  <div className="version-list">
                    {sortedVersions.map((v) => {
                      const isCurrent = Number(v.n) === currentVersionNum;
                      const isViewed = Number(v.n) === displayVersion;
                      return (
                        <button
                          key={v.n}
                          className="version-item"
                          type="button"
                          aria-current={isViewed ? 'true' : 'false'}
                          disabled={busyAny}
                          onClick={() => {
                            setViewVersion(isCurrent ? null : Number(v.n));
                            setEditingId(null);
                            setRegenOpenId(null);
                          }}
                        >
                          <span className="version-item__top">
                            <span className="version-item__label">
                              {v.label || `Versi ${v.n}`}
                            </span>
                            {isCurrent ? (
                              <span className="version-item__badge">Terbaru</span>
                            ) : isViewed ? (
                              <span className="version-item__badge">Dilihat</span>
                            ) : null}
                          </span>
                          <span className="version-item__note">
                            {v.note || 'Perubahan tersimpan'}
                          </span>
                          <span className="version-item__time">{formatRelative(v.createdAt)}</span>
                        </button>
                      );
                    })}
                  </div>

                  <nav className="section-jump" aria-label="Lompat ke bagian PRD">
                    <span className="mono editor-side__eyebrow">LOMPAT KE BAGIAN</span>
                    <ul className="section-jump__list">
                      {visibleSections.map((section, index) => {
                        const edited = isSectionEdited(section.id, section.content);
                        const isActive = activeJumpId === section.id;
                        const num = String(index + 1).padStart(2, '0');
                        return (
                          <li key={section.id}>
                            <a
                              className={`section-jump__link${edited ? ' is-edited' : ''}${
                                isActive ? ' is-active' : ''
                              }`}
                              href={`#sec-${section.id}`}
                              onClick={(event) => {
                                event.preventDefault();
                                setActiveJumpId(section.id);
                                setSideOpen(false);
                                const target = rootRef.current?.querySelector<HTMLElement>(
                                  `#sec-${section.id}`
                                );
                                if (target) {
                                  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  target.focus({ preventScroll: true });
                                }
                              }}
                            >
                              <span className="mono">{num}</span>
                              <span className="section-jump__title">{section.title}</span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </nav>

                  <div className="editor-side__links">
                    <Link className="text-link" to="/riwayat">
                      Riwayat PRD{' '}
                      <span className="text-link__arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                    <Link className="text-link" to="/buat">
                      Buat PRD baru{' '}
                      <span className="text-link__arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </div>
                </div>
              </aside>

              <div className="editor-main">
                <div className="doc-bar">
                  <div className="doc-bar__info">
                    <h2 className="doc-title">
                      {isDeveloperMode ? (
                        <>
                          Sepuluh bagian <em>siap eksekusi.</em>
                        </>
                      ) : (
                        <>
                          Ringkasan &amp; <em>fitur utama.</em>
                        </>
                      )}
                    </h2>
                  </div>

                  <div className="export-group">
                    <button
                      className="btn btn--primary btn--sm"
                      type="button"
                      onClick={() => {
                        setExportTab('prd');
                        setExportOpen(true);
                      }}
                    >
                      Ekspor PRD <span aria-hidden="true">↓</span>
                    </button>
                    <button
                      className="btn btn--outline btn--sm"
                      type="button"
                      id="open-design-export"
                      onClick={() => {
                        setExportTab('design');
                        setExportOpen(true);
                      }}
                    >
                      {isDeveloperMode ? 'DESIGN.md' : 'Desain'}
                    </button>
                    {isDeveloperMode ? (
                      <Link
                        className="btn btn--outline btn--sm mode-inline-reveal"
                        to={`/desain/${prd.sample ? 'sample' : prd.id}`}
                      >
                        Live Canvas <span aria-hidden="true">→</span>
                      </Link>
                    ) : null}
                    <button
                      className="btn btn--ghost btn--sm"
                      type="button"
                      onClick={() => setActiveTab('tasks')}
                    >
                      {isDeveloperMode ? 'Task Prompt' : 'Prompt Siap Pakai'}{' '}
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>

                <div className="editor-notices">
                  {archived ? (
                    <div className="section-banner" role="status">
                      <div>
                        <strong>Kamu sedang melihat arsip Versi {displayVersion}.</strong> Versi
                        terbaru adalah Versi {currentVersionNum}. Pulihkan untuk melanjutkan edit,
                        atau kembali ke versi terbaru.
                      </div>
                      <div className="section-banner__actions">
                        <button
                          className="btn btn--primary btn--xs"
                          type="button"
                          disabled={busyAny}
                          onClick={() => {
                            void handleRestoreVersion();
                          }}
                        >
                          Pulihkan versi ini
                        </button>
                        <button
                          className="btn btn--outline btn--xs"
                          type="button"
                          disabled={busyAny}
                          onClick={() => {
                            setViewVersion(null);
                            setEditingId(null);
                            setRegenOpenId(null);
                          }}
                        >
                          Lihat versi terbaru
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="prd-sections">
                  {visibleSections.map((section, index) => {
                    const num = String(index + 1).padStart(2, '0');
                    const isBusy = busySectionId === section.id;
                    const isEditing = editingId === section.id && !archived && !isBusy;
                    const isRegenOpen =
                      regenOpenId === section.id && !archived && !isEditing && !isBusy;
                    const isEdited = isSectionEdited(section.id, section.content);
                    const isCopied = copiedSectionId === section.id;

                    return (
                      <section
                        key={section.id}
                        className={`prd-section${isBusy ? ' is-busy' : ''}`}
                        data-section={section.id}
                        aria-labelledby={`sec-${section.id}`}
                      >
                        <span className="line-draw prd-section__line" aria-hidden="true" />
                        <div className="prd-section__head">
                          <div className="prd-section__heading">
                            <span className="mono prd-section__num">{num}</span>
                            <AnimatedHeading
                              className="prd-section__title"
                              id={`sec-${section.id}`}
                              tabIndex={-1}
                              text={section.title || `Bagian ${index + 1}`}
                              staggerMs={16}
                              durationMs={560}
                            />
                            {isEdited ? (
                              <span className="mono prd-section__edited">· DISUNTING</span>
                            ) : null}
                          </div>

                          {!archived ? (
                            isBusy ? (
                              <span className="inline-loading" role="status">
                                <LatticeLoader
                                  grid={3}
                                  pattern="arrow"
                                  shape="round"
                                  color="#4338ca"
                                  cellSize={4}
                                  gap={2}
                                  fontSize={12}
                                  label="Memperbarui bagian..."
                                />
                              </span>
                            ) : (
                              <div className="prd-section__actions">
                                <button
                                  className={`btn btn--ghost btn--xs${isCopied ? ' is-copied' : ''}`}
                                  type="button"
                                  disabled={busyAny}
                                  onClick={() => handleCopySection(section)}
                                >
                                  {isCopied ? 'Tersalin' : 'Salin'}
                                </button>
                                <button
                                  className="btn btn--outline btn--xs"
                                  type="button"
                                  aria-expanded={isEditing ? 'true' : 'false'}
                                  aria-controls={`edit-${section.id}`}
                                  disabled={busyAny}
                                  onClick={() => handleToggleEdit(section)}
                                >
                                  {isEditing ? 'Tutup editor' : 'Edit'}
                                </button>
                                <button
                                  className="btn btn--ghost btn--xs"
                                  type="button"
                                  aria-expanded={isRegenOpen ? 'true' : 'false'}
                                  aria-controls={`regen-${section.id}`}
                                  disabled={busyAny}
                                  onClick={() => handleToggleRegen(section.id)}
                                >
                                  Regenerate
                                </button>
                              </div>
                            )
                          ) : null}
                        </div>

                        {isEditing ? (
                          <form
                            key={`edit-${section.id}`}
                            className="edit-form tab-panel-enter"
                            id={`edit-${section.id}`}
                            onSubmit={(event) => {
                              void handleSaveEdit(event, section);
                            }}
                            noValidate
                          >
                            <label className="field__label" htmlFor={`edit-text-${section.id}`}>
                              Edit isi bagian (Markdown sederhana)
                            </label>
                            <textarea
                              className="textarea"
                              id={`edit-text-${section.id}`}
                              value={editDraft}
                              aria-invalid={editError ? 'true' : undefined}
                              aria-describedby={`edit-hint-${section.id} edit-error-${section.id}`}
                              onChange={(event) => {
                                setEditDraft(event.target.value);
                                if (editError) setEditError('');
                              }}
                            />
                            <p className="edit-form__hint" id={`edit-hint-${section.id}`}>
                              Format Markdown · Perubahan tersimpan sebagai Versi {nextVersionNumber}.
                            </p>
                            <p
                              className="field__error"
                              id={`edit-error-${section.id}`}
                              role="alert"
                              hidden={!editError}
                            >
                              {editError}
                            </p>
                            <div className="edit-form__actions">
                              <button
                                className="btn btn--primary btn--xs"
                                type="submit"
                                disabled={savingEdit}
                              >
                                {savingEdit ? 'Menyimpan...' : 'Simpan perubahan'}
                              </button>
                              <button
                                className="btn btn--ghost btn--xs"
                                type="button"
                                disabled={savingEdit}
                                onClick={() => {
                                  setEditingId(null);
                                  setEditError('');
                                }}
                              >
                                Batal
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div key={`view-${section.id}`} className="tab-panel-enter">
                            <MarkdownView content={section.content} />
                            {isRegenOpen ? (
                              <div className="regen-panel tab-panel-enter" id={`regen-${section.id}`}>
                                <form
                                  className="regen-form"
                                  onSubmit={(event) => {
                                    void handleRegenerate(event, section);
                                  }}
                                  noValidate
                                >
                                  <label
                                    className="field__label"
                                    htmlFor={`regen-input-${section.id}`}
                                  >
                                    Arahan regenerate (opsional)
                                  </label>
                                  <input
                                    className="input"
                                    id={`regen-input-${section.id}`}
                                    type="text"
                                    maxLength={240}
                                    autoComplete="off"
                                    value={regenInstructions[section.id] ?? ''}
                                    placeholder="Contoh: buat daftar fitur lebih ringkas dan tambahkan kriteria keberhasilan."
                                    onChange={(event) => {
                                      const val = event.target.value;
                                      setRegenInstructions((prev) => ({
                                        ...prev,
                                        [section.id]: val
                                      }));
                                    }}
                                  />
                                  <p className="field__hint">
                                    Hanya menyusun ulang bagian ini tanpa mengubah bagian lain.
                                  </p>
                                  <div className="regen-form__actions">
                                    <button className="btn btn--primary btn--xs" type="submit">
                                      Buat ulang bagian
                                    </button>
                                    <button
                                      className="btn btn--ghost btn--xs"
                                      type="button"
                                      onClick={() => setRegenOpenId(null)}
                                    >
                                      Batal
                                    </button>
                                  </div>
                                </form>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* TAB 3: TASK PROMPT */}
        {activeTab === 'tasks' ? (
          <section
            key="panel-tasks"
            id="prd-panel-tasks"
            role="tabpanel"
            aria-labelledby="prd-tab-tasks"
            className="prd-tasks-tab tab-panel-enter"
          >
            {!tasks ? (
              taskErrMsg ? (
                <StatePanel
                  eyebrow="TASK PROMPT"
                  title={
                    <>
                      Task prompt belum berhasil <em>disusun.</em>
                    </>
                  }
                  copy={taskErrMsg}
                  actions={
                    <>
                      <button
                        className="btn btn--primary"
                        type="button"
                        onClick={() => {
                          void loadTasksForCurrentPrd();
                        }}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        Coba lagi
                      </button>
                      <button
                        className="btn btn--outline"
                        type="button"
                        onClick={() => setActiveTab('prd')}
                      >
                        Lihat Dokumen PRD
                      </button>
                    </>
                  }
                />
              ) : (
                <ProcessingCard
                  statusLabel="MEMECAH PRD"
                  rightMeta={type.label}
                  grid={4}
                  autoCycle
                  cyclePatterns={['sweep', 'pulse', 'rain']}
                  title={
                    <>
                      Menyusun urutan <em>task prompt.</em>
                    </>
                  }
                  copy={`Memecah "${prd.title}" menjadi langkah kerja kecil yang siap disalin satu per satu ke AI coding tool.`}
                />
              )
            ) : (
              <>
                <div className="task-toolbar">
                  <div className="task-source">
                    <strong>{tasks.length} langkah berurutan</strong>
                    <span>· Salin satu per satu ke AI coding tool</span>
                  </div>
                  <div className="task-toolbar__actions">
                    <button
                      className={`btn btn--primary btn--sm${
                        taskCopiedKey === 'all' ? ' is-copied' : ''
                      }`}
                      type="button"
                      id="copy-all-tasks"
                      onClick={handleCopyAllTasks}
                    >
                      {taskCopiedKey === 'all' ? 'Semua tersalin' : 'Salin semua'}
                    </button>
                    <button
                      className={`btn btn--outline btn--sm${
                        taskCopiedKey === 'checklist' ? ' is-copied' : ''
                      }`}
                      type="button"
                      id="copy-subtasks-md"
                      onClick={handleCopyMarkdownChecklist}
                      title="Salin seluruh sub-task sebagai daftar checklist Markdown"
                    >
                      {taskCopiedKey === 'checklist' ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                      <span>
                        {taskCopiedKey === 'checklist' ? 'Checklist tersalin' : 'Checklist .md'}
                      </span>
                    </button>
                    <button
                      className="btn btn--outline btn--sm"
                      type="button"
                      onClick={() => {
                        setExportTab('design');
                        setExportOpen(true);
                      }}
                    >
                      DESIGN.md
                    </button>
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
                      <div
                        className="analytics-segmented"
                        role="tablist"
                        aria-label="Filter status task"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={taskFilter === 'all'}
                          className={`analytics-seg-btn${
                            taskFilter === 'all' ? ' is-active' : ''
                          }`}
                          onClick={() => setTaskFilter('all')}
                        >
                          Semua ({tasks.length})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={taskFilter === 'todo'}
                          className={`analytics-seg-btn${
                            taskFilter === 'todo' ? ' is-active' : ''
                          }`}
                          onClick={() => setTaskFilter('todo')}
                        >
                          Belum ({todoCount})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={taskFilter === 'done'}
                          className={`analytics-seg-btn${
                            taskFilter === 'done' ? ' is-active' : ''
                          }`}
                          onClick={() => setTaskFilter('done')}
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
                              className={`analytics-seg-btn${
                                subtaskFilter === 'all' ? ' is-active' : ''
                              }`}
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
                    key={`empty-${taskFilter}-${subtaskFilter}`}
                    className="task-empty-filter tab-panel-enter"
                  >
                    <p>
                      {subtaskFilter === 'pending'
                        ? 'Tidak ada task dengan sub-task tertunda pada filter ini.'
                        : subtaskFilter === 'completed'
                          ? 'Belum ada task dengan seluruh sub-task tuntas pada filter ini.'
                          : taskFilter === 'todo'
                            ? 'Semua task sudah ditandai selesai.'
                            : 'Belum ada task yang ditandai selesai.'}
                    </p>
                    <button
                      type="button"
                      className="btn btn--outline btn--xs"
                      onClick={() => {
                        setTaskFilter('all');
                        setSubtaskFilter('all');
                      }}
                    >
                      Tampilkan semua task
                    </button>
                  </div>
                ) : (
                  <ol
                    key={`list-${taskFilter}-${subtaskFilter}`}
                    className="task-list tab-panel-enter"
                  >
                    {visibleTasks.map((task) => {
                      const done = Boolean(checklist[task.n]);
                      const isNext = Boolean(nextTask && nextTask.n === task.n);
                      const isCopied = taskCopiedKey === `task-${task.n}`;
                      return (
                        <li
                          key={task.n}
                          className={`task-card${done ? ' is-done' : ''}${
                            isNext ? ' is-next' : ''
                          }`}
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
                              onClick={() => handleCopySingleTask(task)}
                            >
                              {isCopied ? 'Tersalin' : 'Salin'}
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
                                onChange={(event) =>
                                  handleToggleTaskDone(task.n, event.target.checked)
                                }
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
              </>
            )}
          </section>
        ) : null}

        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          prd={prd}
          sections={displaySections}
          versionNumber={displayVersion}
          initialTab={exportTab}
        />

        <AppFooter />
      </div>

      {/* Sticky Bottom Input Bar (Light Organic Intelligence Theme) */}
      <div className="prd-sticky-dock">
        <form className="prd-sticky-bar" onSubmit={handleSendFollowUp} noValidate>
          <label className="sr-only" htmlFor="prd-sticky-chat-input">
            Ceritakan idemu lebih jauh atau tanya sesuatu tentang PRD ini
          </label>
          <input
            ref={chatInputRef}
            id="prd-sticky-chat-input"
            className="prd-sticky-bar__input"
            type="text"
            maxLength={1000}
            autoComplete="off"
            value={chatFollowUp}
            onChange={(event) => setChatFollowUp(event.target.value)}
            placeholder="Ceritakan idemu lebih jauh atau tanya sesuatu tentang PRD ini..."
          />
          <button
            type="submit"
            id="prd-sticky-chat-send"
            className="prd-sticky-bar__send"
            aria-label="Kirim ke diskusi AI dengan konteks PRD ini"
            title="Diskusikan dengan AI"
          >
            <ArrowUp size={18} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
