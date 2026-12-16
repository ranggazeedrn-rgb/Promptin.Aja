import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { truncate } from '../lib/formatters';
import { PROJECT_TYPE_ORDER, PROJECT_TYPES, SAMPLE_IDEA } from '../lib/project-data';
import { requestClarifyQuestions } from '../services/api';
import type { ProjectTypeId } from '../types';

function resolveProjectType(raw: string | null): ProjectTypeId {
  if (raw && raw in PROJECT_TYPES) {
    return raw as ProjectTypeId;
  }
  return 'web-crud';
}

export function BuatPRD() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { ensureAnonymous } = useAuth();
  const { draft, quota, createDraft, setDraft, syncQuota } = usePrdStore();

  const initialType = resolveProjectType(searchParams.get('template'));
  const [projectType, setProjectType] = useState<ProjectTypeId>(initialType);
  const [idea, setIdea] = useState('');
  const [ideaError, setIdeaError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ideaInputRef = useRef<HTMLTextAreaElement | null>(null);
  const formErrorRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    setProjectType(resolveProjectType(searchParams.get('template')));
  }, [searchParams]);

  const selectedType = PROJECT_TYPES[projectType];

  const handleFillSample = () => {
    setIdea(SAMPLE_IDEA);
    setIdeaError('');
    setSubmitError('');
    ideaInputRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setIdeaError('');
    setSubmitError('');

    const trimmed = idea.trim();
    if (trimmed.length < 20) {
      setIdeaError(
        'Tulis ide minimal 20 karakter agar PRD punya cukup konteks. Contoh: aplikasi kasir sederhana untuk satu warung dengan laporan harian.'
      );
      ideaInputRef.current?.focus();
      return;
    }

    if (quota.remaining <= 0) {
      setSubmitError(
        `Kuota generate hari ini habis, sisa 0 dari ${quota.limit}. Kuota kembali tersedia pukul 00.00 WIB.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await ensureAnonymous();
      void syncQuota();
      const res = await requestClarifyQuestions(trimmed, projectType);
      const questions = Array.isArray(res.questions) ? res.questions : null;
      const nextDraft = createDraft(trimmed, projectType, questions);
      setDraft(nextDraft);
      navigate('/klarifikasi');
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : 'Server sedang sibuk, coba lagi sebentar.'
      );
      window.requestAnimationFrame(() => {
        formErrorRef.current?.scrollIntoView({ block: 'center' });
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-main">
      <div className="app-wrap app-wrap--narrow">
        <AppTopline label="BUAT PRD" step={1} meta="IDE DAN TEMPLATE" />

        <header className="create-head">
          <span className="mono eyebrow">MULAI DARI IDE</span>
          <h1 className="page-title">
            Apa yang ingin <em>kamu</em> bangun?
          </h1>
          <p className="page-lede">
            Tulis idemu dengan bahasa sendiri, lalu pilih jenis proyek. Setelah ini AI akan
            menyiapkan beberapa pertanyaan singkat sebelum PRD disusun.{' '}
            <strong>Provider AI aktif:</strong> jawabanmu jadi bahan PRD yang siap dibaca AI
            coding.
          </p>
        </header>

        {draft?.idea ? (
          <div className="create-notices">
            <div className="notice">
              <span className="notice__mark" aria-hidden="true" />
              <div>
                <strong>Ada draf klarifikasi yang belum selesai.</strong>{' '}
                {truncate(draft.idea, 96)}{' '}
                <Link className="inline-link" to="/klarifikasi">
                  Lanjutkan draf
                </Link>
                , atau mulai ide baru lewat form di bawah.
              </div>
            </div>
          </div>
        ) : null}

        <form className="create-form" id="create-form" onSubmit={handleSubmit} noValidate>
          {quota.remaining <= 0 ? (
            <div className="notice notice--warn">
              <span className="notice__mark" aria-hidden="true" />
              <div>
                <strong>Kuota generate hari ini habis.</strong> Kamu masih bisa membaca contoh PRD
                dan riwayat. Kuota kembali tersedia pukul 00.00 WIB.
                <div className="notice__actions">
                  <Link className="btn btn--outline btn--xs" to="/riwayat">
                    Buka Riwayat
                  </Link>
                  <Link className="btn btn--ghost btn--xs" to="/editor?sample=1">
                    Lihat contoh PRD
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          <fieldset className="choice-set">
            <legend className="field__label">Jenis proyek</legend>
            <p className="field__hint choice-set__hint" id="template-summary">
              Template {selectedType.label}: {selectedType.desc}
            </p>
            <div className="choice-grid">
              {PROJECT_TYPE_ORDER.map((id) => {
                const type = PROJECT_TYPES[id];
                return (
                  <label key={type.id} className="choice">
                    <input
                      className="choice__input sr-only"
                      type="radio"
                      name="projectType"
                      value={type.id}
                      checked={projectType === type.id}
                      onChange={() => {
                        setProjectType(type.id);
                        setSubmitError('');
                      }}
                    />
                    <span className="choice__box">
                      <span className="choice__top">
                        <span className="choice__name">{type.label}</span>
                        <span className="choice__mark" aria-hidden="true" />
                      </span>
                      <span className="choice__desc">{type.shortDesc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="field">
            <div className="idea-head">
              <label className="field__label" htmlFor="idea-input">
                Ide singkat
              </label>
              <div className="idea-tools">
                <button
                  className="btn btn--ghost btn--xs"
                  type="button"
                  id="idea-example"
                  onClick={handleFillSample}
                >
                  Isi contoh ide
                </button>
                <span className="idea-count" id="idea-count" aria-live="polite">
                  {idea.length} / 1200
                </span>
              </div>
            </div>
            <textarea
              ref={ideaInputRef}
              className="textarea idea-textarea"
              id="idea-input"
              name="idea"
              maxLength={1200}
              required
              value={idea}
              aria-invalid={ideaError ? 'true' : undefined}
              aria-describedby="idea-hint idea-error"
              placeholder="Contoh: Aplikasi web untuk mencatat pengeluaran harian mahasiswa. Ada kategori, batas budget bulanan, dan ringkasan mingguan yang mudah dibaca."
              onChange={(event) => {
                setIdea(event.target.value);
                if (ideaError) setIdeaError('');
                if (submitError) setSubmitError('');
              }}
            />
            <p className="field__hint" id="idea-hint">
              Ceritakan masalah yang ingin diselesaikan, siapa penggunanya, dan hasil yang kamu
              bayangkan. Minimal 20 karakter. Jangan masukkan data rahasia seperti kata sandi atau
              nomor kartu.
            </p>
            <p className="field__error" id="idea-error" role="alert" hidden={!ideaError}>
              {ideaError}
            </p>
          </div>

          <div className="form-actions">
            <button
              className="btn btn--primary"
              type="submit"
              id="create-submit"
              disabled={submitting}
            >
              {submitting ? (
                'Menyiapkan pertanyaan...'
              ) : (
                <>
                  Lanjut ke Klarifikasi <span aria-hidden="true">→</span>
                </>
              )}
            </button>
            <span className="form-actions__note">
              Pertanyaan klarifikasi disusun oleh backend AI sesuai ide dan jenis proyek.
            </span>
          </div>

          <p
            ref={formErrorRef}
            className="form-error"
            id="create-error"
            role="alert"
            hidden={!submitError}
          >
            {submitError}
          </p>
        </form>

        <AppFooter />
      </div>
    </div>
  );
}
