import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { sanitizeClarifyAnswerUpdate } from '../lib/audit-helpers';
import { cloneSections } from '../lib/export-builders';
import { stripEmTags, truncate, uid } from '../lib/formatters';
import { PROJECT_TYPES, QUESTIONS, QUICK_PICKS } from '../lib/project-data';
import { ApiError, requestGeneratePrd } from '../services/api';
import { saveNewPrdToFirestore } from '../services/firestore';
import type { DraftState, PrdDocument } from '../types';

const PROCESSING_STEPS = [
  'Membaca ide dan jawaban klarifikasi.',
  'Menyusun tujuan, persona, dan daftar fitur.',
  'Menyiapkan bagian teknis, out of scope, dan risiko.',
  'Menyimpan Versi 1 ke Riwayat.'
];

export function Klarifikasi() {
  const navigate = useNavigate();
  const { ensureAnonymous } = useAuth();
  const { showToast } = useToast();
  const {
    draft,
    quota,
    setDraft,
    clearDraft,
    upsertPrd,
    setQuotaFromServer
  } = usePrdStore();

  const [answerText, setAnswerText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [phase, setPhase] = useState<'question' | 'processing' | 'failed'>('question');
  const [stepIdx, setStepIdx] = useState(0);
  const [generateError, setGenerateError] = useState('');
  const [pendingSavePrd, setPendingSavePrd] = useState<PrdDocument | null>(null);

  const answerRef = useRef<HTMLTextAreaElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const busyRef = useRef(false);
  const pendingSavePrdRef = useRef<PrdDocument | null>(null);

  const type = draft
    ? PROJECT_TYPES[draft.projectType] ?? PROJECT_TYPES['web-crud']
    : PROJECT_TYPES['web-crud'];
  const questions =
    draft && Array.isArray(draft.questions) && draft.questions.length >= 5
      ? draft.questions
      : QUESTIONS[type.id];
  const total = questions.length;
  const index = draft ? Math.max(0, Math.min(total - 1, Number(draft.index) || 0)) : 0;
  const currentQuestion = questions[index];

  useEffect(() => {
    if (!draft || !currentQuestion) return;
    const saved = draft.answers?.[currentQuestion.id];
    setAnswerText(typeof saved === 'string' ? saved : '');
    setErrorMsg('');
  }, [draft?.startedAt, index, currentQuestion?.id]);

  useEffect(() => {
    if (phase !== 'processing') return;
    const interval = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % PROCESSING_STEPS.length);
    }, 900);
    return () => window.clearInterval(interval);
  }, [phase]);

  if (!draft || !draft.idea) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="KLARIFIKASI" step={2} meta="BELUM ADA IDE" />
          <StatePanel
            eyebrow="BELUM ADA IDE"
            title={
              <>
                Tulis idemu dulu, lalu <em>kami</em> tanyakan sisanya.
              </>
            }
            copy="Halaman klarifikasi membutuhkan ide dan jenis proyek dari langkah sebelumnya. Belum ada pertanyaan untuk ditampilkan."
            actions={
              <>
                <Link className="btn btn--primary" to="/buat">
                  Tulis ide <span aria-hidden="true">→</span>
                </Link>
                <Link className="btn btn--outline" to="/editor?sample=1">
                  Lihat contoh PRD
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const startProcessing = async (finalDraft: DraftState) => {
    if (busyRef.current) return;
    setErrorMsg('');
    setGenerateError('');

    const existingPendingPrd = pendingSavePrdRef.current ?? pendingSavePrd;
    if (!existingPendingPrd && quota.remaining <= 0) {
      const exhaustedMessage = `Kuota generate harian habis (0 dari ${quota.limit}). Kuota direset pukul 00.00 WIB.`;
      setErrorMsg(exhaustedMessage);
      setGenerateError(exhaustedMessage);
      showToast(exhaustedMessage, 'error');
      return;
    }

    busyRef.current = true;
    setPhase('processing');
    setStepIdx(existingPendingPrd ? PROCESSING_STEPS.length - 1 : 0);

    try {
      await ensureAnonymous();
      let prdToSave = existingPendingPrd;

      if (!prdToSave) {
        const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
        const res = await requestGeneratePrd({
          idea: finalDraft.idea,
          projectType: finalDraft.projectType,
          answers: finalDraft.answers || {},
          slotId: activeSlotId
        });

        if (res.quota) {
          setQuotaFromServer(res.quota);
        }

        const now = new Date().toISOString();
        const generated = res.prd;
        const cleanTechStack =
          typeof finalDraft.techStack === 'string'
            ? finalDraft.techStack.replace(/\s+/g, ' ').trim().slice(0, 240)
            : '';
        prdToSave = {
          id: uid('prd'),
          title: generated.title,
          projectType: generated.projectType,
          idea: generated.idea,
          ...(cleanTechStack ? { techStack: cleanTechStack } : {}),
          answers: generated.answers || {},
          skipped: finalDraft.skipped || {},
          sections: generated.sections,
          currentVersion: 1,
          versions: [
            {
              n: 1,
              label: 'Versi 1',
              note: 'PRD pertama dari ide dan klarifikasi',
              createdAt: now,
              sections: cloneSections(generated.sections)
            }
          ],
          createdAt: now,
          updatedAt: now,
          versionsLoaded: true
        };

        pendingSavePrdRef.current = prdToSave;
        setPendingSavePrd(prdToSave);
      }

      await saveNewPrdToFirestore(prdToSave);
      upsertPrd(prdToSave);
      pendingSavePrdRef.current = null;
      setPendingSavePrd(null);
      clearDraft();
      navigate(`/editor?id=${encodeURIComponent(prdToSave.id)}`);
    } catch (error) {
      if (error instanceof ApiError && error.data?.quota) {
        setQuotaFromServer(error.data.quota);
      }
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk. Coba lagi sebentar lagi.';
      setGenerateError(message);
      setPhase('failed');
      showToast(message, 'error');
    } finally {
      busyRef.current = false;
    }
  };

  if (phase === 'processing') {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="KLARIFIKASI" step={3} meta={`${type.label} · MENYUSUN PRD`} />
          <ProcessingCard
            statusLabel="MENYUSUN PRD"
            rightMeta="TAHAP 3 DARI 3"
            grid={4}
            autoCycle
            cyclePatterns={['sweep', 'pulse', 'rain']}
            title={
              <>
                Menyusun <em>PRD</em> pertamamu.
              </>
            }
            copy={PROCESSING_STEPS[stepIdx]}
            secondaryCopy="PRD disusun dan disimpan sebagai Versi 1 di Riwayat."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (phase === 'failed') {
    const quotaDepletedWithoutSave = quota.remaining <= 0 && !pendingSavePrd;
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="KLARIFIKASI" step={3} meta="GAGAL MENYUSUN PRD" />
          <StatePanel
            eyebrow="TERJADI KENDALA"
            title={
              <>
                PRD belum berhasil <em>disusun.</em>
              </>
            }
            copy={generateError || 'Server sedang sibuk. Coba lagi sebentar lagi.'}
            actions={
              <>
                {quotaDepletedWithoutSave ? (
                  <Link className="btn btn--primary" to="/harga">
                    Lihat Paket &amp; Kuota <span aria-hidden="true">→</span>
                  </Link>
                ) : (
                  <button
                    className="btn btn--primary"
                    type="button"
                    onClick={() => {
                      void startProcessing(draft);
                    }}
                  >
                    {pendingSavePrd ? 'Simpan ulang PRD' : 'Coba lagi'}
                  </button>
                )}
                <button
                  className="btn btn--outline"
                  type="button"
                  onClick={() => {
                    setGenerateError('');
                    setErrorMsg('');
                    setPhase('question');
                  }}
                >
                  Kembali ke pertanyaan
                </button>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const quickPicks =
    Array.isArray(currentQuestion.quickPicks) && currentQuestion.quickPicks.length
      ? currentQuestion.quickPicks
      : QUICK_PICKS[type.id]?.[currentQuestion.id] ?? [];

  const commitAndBuildDraft = (allowEmpty: boolean): DraftState | null => {
    const trimmed = answerText.trim();
    if (!allowEmpty && !trimmed) {
      setErrorMsg(
        'Tulis jawaban singkat terlebih dahulu, atau tekan Lewati pertanyaan jika belum yakin.'
      );
      answerRef.current?.focus();
      return null;
    }

    const { answers: nextAnswers, skipped: nextSkipped } = sanitizeClarifyAnswerUpdate(
      draft.answers,
      draft.skipped,
      currentQuestion.id,
      answerText,
      { markSkippedWhenEmpty: allowEmpty }
    );

    return {
      ...draft,
      answers: nextAnswers,
      skipped: nextSkipped
    };
  };

  const jumpToQuestion = (targetIdx: number) => {
    if (targetIdx === index || targetIdx < 0 || targetIdx >= total) return;
    const { answers: nextAnswers, skipped: nextSkipped } = sanitizeClarifyAnswerUpdate(
      draft.answers,
      draft.skipped,
      currentQuestion.id,
      answerText
    );
    setErrorMsg('');
    setDraft({
      ...draft,
      answers: nextAnswers,
      skipped: nextSkipped,
      index: targetIdx
    });
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  };

  const advance = (allowEmpty: boolean) => {
    setErrorMsg('');
    const updated = commitAndBuildDraft(allowEmpty);
    if (!updated) return;

    if (index === total - 1) {
      const finalDraft: DraftState = { ...updated, index };
      setDraft(finalDraft);
      void startProcessing(finalDraft);
      return;
    }

    const nextDraft: DraftState = { ...updated, index: index + 1 };
    setDraft(nextDraft);
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    advance(false);
  };

  const handleAnswerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      advance(false);
    }
  };

  const handlePrev = () => {
    jumpToQuestion(Math.max(0, index - 1));
  };

  const handleQuickPick = (pick: string) => {
    const current = answerText.trim();
    const separator = current ? '\n\n' : '';
    pendingSavePrdRef.current = null;
    if (pendingSavePrd) setPendingSavePrd(null);
    setAnswerText(`${current}${separator}${pick}`);
    setErrorMsg('');
    answerRef.current?.focus({ preventScroll: true });
  };

  const answeredCount = questions.filter((q) => {
    if (q.id === currentQuestion.id) return answerText.trim().length > 0;
    return Boolean(draft.answers?.[q.id]?.trim());
  }).length;

  return (
    <div className="app-main">
      <div className="app-wrap app-wrap--narrow">
        <AppTopline label="KLARIFIKASI" step={2} meta={type.label.toUpperCase()} />

        <div className="q-stage">
          <div className="q-context-bar">
            <div className="q-context-bar__copy">
              <span className="mono q-context-bar__eyebrow">IDE PROYEK</span>
              <p className="q-context-bar__idea">{truncate(draft.idea, 140)}</p>
            </div>
            <Link
              className="btn btn--outline btn--xs"
              to="/buat"
              state={{ initialIdea: draft.idea, initialProjectType: draft.projectType }}
            >
              Ubah ide
            </Link>
          </div>

          <nav className="q-step-nav" aria-label="Navigasi pertanyaan klarifikasi">
            {questions.map((item, i) => {
              const hasAnswer =
                i === index
                  ? answerText.trim().length > 0
                  : Boolean(draft.answers?.[item.id]?.trim());
              const wasSkipped = Boolean(draft.skipped?.[item.id]);
              const visited = i <= index || hasAnswer || wasSkipped;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!visited}
                  aria-current={i === index ? 'step' : undefined}
                  className={`q-step-btn${
                    i === index ? ' is-current' : hasAnswer ? ' is-done' : ''
                  }`}
                  onClick={() => jumpToQuestion(i)}
                  title={`${i + 1}. ${item.tag}`}
                >
                  <span className="mono">0{i + 1}</span>
                  <span className="q-step-btn__tag">{item.tag}</span>
                </button>
              );
            })}
          </nav>

          <article className="q-card" aria-labelledby="q-title">
            <div className="q-meta">
              <span className="mono">
                PERTANYAAN 0{index + 1} / 0{total} · {answeredCount} TERJAWAB
              </span>
              <span className="mono q-tag">{currentQuestion.tag}</span>
            </div>

            <h1 className="q-question" id="q-title" tabIndex={-1} ref={titleRef}>
              {stripEmTags(currentQuestion.question)}
            </h1>
            <p className="q-help">{currentQuestion.help}</p>

            <form className="q-form" id="clarify-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <div className="idea-head">
                  <label className="field__label" htmlFor="q-answer">
                    Jawabanmu
                  </label>
                  <span className="idea-count tabular-nums">{answerText.length} / 600</span>
                </div>
                <textarea
                  ref={answerRef}
                  className="textarea q-answer"
                  id="q-answer"
                  name="answer"
                  maxLength={600}
                  value={answerText}
                  aria-invalid={errorMsg ? 'true' : undefined}
                  aria-describedby="q-error"
                  placeholder={currentQuestion.placeholder}
                  onKeyDown={handleAnswerKeyDown}
                  onChange={(event) => {
                    pendingSavePrdRef.current = null;
                    if (pendingSavePrd) setPendingSavePrd(null);
                    setAnswerText(event.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                />
              </div>

              {quickPicks.length ? (
                <div className="q-picks" role="group" aria-label="Pilihan jawaban cepat">
                  {quickPicks.map((pick) => (
                    <button
                      key={pick}
                      className="q-pick"
                      type="button"
                      onClick={() => handleQuickPick(pick)}
                    >
                      + {pick}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="q-actions">
                {index > 0 ? (
                  <button
                    className="btn btn--ghost btn--sm q-prev"
                    type="button"
                    id="q-prev"
                    onClick={handlePrev}
                  >
                    <span aria-hidden="true">←</span> Sebelumnya
                  </button>
                ) : null}
                <button
                  className="btn btn--outline btn--sm q-skip"
                  type="button"
                  id="q-skip"
                  onClick={() => advance(true)}
                >
                  Lewati pertanyaan
                </button>
                <button className="btn btn--primary btn--sm q-next" type="submit" id="q-next">
                  {index === total - 1 ? 'Susun PRD Sekarang' : 'Lanjut'}{' '}
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              <p className="form-error" id="q-error" role="alert" hidden={!errorMsg}>
                {errorMsg}
              </p>
            </form>
          </article>
        </div>

        <AppFooter />
      </div>
    </div>
  );
}
