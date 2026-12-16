import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ProcessingCard } from '../components/ProcessingCard';
import { StatePanel } from '../components/StatePanel';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { cloneSections } from '../lib/export-builders';
import { stripEmTags, uid } from '../lib/formatters';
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

  const answerRef = useRef<HTMLTextAreaElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const busyRef = useRef(false);

  const type = draft ? PROJECT_TYPES[draft.projectType] ?? PROJECT_TYPES['web-crud'] : PROJECT_TYPES['web-crud'];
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
            copy="Halaman klarifikasi membutuhkan ide dan jenis proyek dari langkah sebelumnya. Tidak ada pertanyaan yang bisa ditampilkan sebelum itu."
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
    if (quota.remaining <= 0) {
      setErrorMsg(
        `Kuota generate hari ini habis, sisa 0 dari ${quota.limit}. Kuota direset pukul 00.00 WIB.`
      );
      return;
    }

    busyRef.current = true;
    setPhase('processing');
    setStepIdx(0);
    setGenerateError('');

    try {
      await ensureAnonymous();
      const res = await requestGeneratePrd({
        idea: finalDraft.idea,
        projectType: finalDraft.projectType,
        answers: finalDraft.answers || {}
      });

      const now = new Date().toISOString();
      const generated = res.prd;
      const prd: PrdDocument = {
        id: uid('prd'),
        title: generated.title,
        projectType: generated.projectType,
        idea: generated.idea,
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

      await saveNewPrdToFirestore(prd);
      upsertPrd(prd);
      if (res.quota) {
        setQuotaFromServer(res.quota);
      }
      clearDraft();
      navigate(`/editor?id=${encodeURIComponent(prd.id)}`);
    } catch (error) {
      if (error instanceof ApiError && error.data?.quota) {
        setQuotaFromServer(error.data.quota);
      }
      setGenerateError(
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk, coba lagi sebentar.'
      );
      setPhase('failed');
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
            copy={generateError || 'Server sedang sibuk, coba lagi sebentar.'}
            actions={
              <>
                <button
                  className="btn btn--primary"
                  type="button"
                  onClick={() => {
                    void startProcessing(draft);
                  }}
                >
                  Coba lagi
                </button>
                <button
                  className="btn btn--outline"
                  type="button"
                  onClick={() => setPhase('question')}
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

    const nextAnswers = { ...(draft.answers || {}), [currentQuestion.id]: trimmed };
    const nextSkipped = { ...(draft.skipped || {}) };
    if (allowEmpty && !trimmed) {
      nextSkipped[currentQuestion.id] = true;
    } else {
      delete nextSkipped[currentQuestion.id];
    }

    return {
      ...draft,
      answers: nextAnswers,
      skipped: nextSkipped
    };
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

  const handlePrev = () => {
    const trimmed = answerText.trim();
    const nextAnswers = { ...(draft.answers || {}) };
    const nextSkipped = { ...(draft.skipped || {}) };
    if (trimmed) {
      nextAnswers[currentQuestion.id] = trimmed;
      delete nextSkipped[currentQuestion.id];
    }
    setDraft({
      ...draft,
      answers: nextAnswers,
      skipped: nextSkipped,
      index: Math.max(0, index - 1)
    });
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  };

  const handleQuickPick = (pick: string) => {
    const current = answerText.trim();
    const separator = current ? '\n\n' : '';
    setAnswerText(`${current}${separator}${pick}`);
    setErrorMsg('');
    answerRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="app-main">
      <div className="app-wrap app-wrap--narrow">
        <AppTopline
          label="KLARIFIKASI"
          step={2}
          meta={`${type.label} · PERTANYAAN ${index + 1} DARI ${total}`}
        />

        <Link className="clarify-topback" to="/buat">
          <span aria-hidden="true">←</span> Ubah ide dan template
        </Link>

        <div className="q-stage">
          <div className="notice">
            <span className="notice__mark" aria-hidden="true" />
            <div>
              Pertanyaan di bawah disusun untuk proyek {type.label}. Jawabanmu dipakai menyusun
              PRD terstruktur. Kamu boleh melewati pertanyaan yang belum yakin.
            </div>
          </div>

          <div
            className="q-progress"
            style={{ '--q-count': total } as React.CSSProperties}
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={index + 1}
            aria-label="Kemajuan pertanyaan"
          >
            {questions.map((item, i) => (
              <span
                key={item.id}
                className={i < index ? 'is-done' : i === index ? 'is-current' : ''}
              />
            ))}
          </div>

          <article className="q-card" aria-labelledby="q-title">
            <div className="q-meta">
              <span className="mono">
                PERTANYAAN 0{index + 1} / 0{total}
              </span>
              <span className="mono q-tag">{currentQuestion.tag}</span>
            </div>

            <h1 className="q-question" id="q-title" tabIndex={-1} ref={titleRef}>
              {stripEmTags(currentQuestion.question)}
            </h1>
            <p className="q-help">{currentQuestion.help}</p>

            <form className="q-form" id="clarify-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label className="field__label" htmlFor="q-answer">
                  Jawabanmu
                </label>
                <textarea
                  ref={answerRef}
                  className="textarea q-answer"
                  id="q-answer"
                  name="answer"
                  maxLength={600}
                  value={answerText}
                  aria-invalid={errorMsg ? 'true' : undefined}
                  aria-describedby="q-hint q-error"
                  placeholder={currentQuestion.placeholder}
                  onChange={(event) => {
                    setAnswerText(event.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                />
                <p className="field__hint" id="q-hint">
                  Jawaban tersimpan di draf saat kamu menekan Lanjut. Kosongkan saja jika belum
                  yakin, lalu pilih Lewati pertanyaan.
                </p>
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
                      {pick}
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
                  {index === total - 1 ? 'Buat PRD' : 'Lanjut'} <span aria-hidden="true">→</span>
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
