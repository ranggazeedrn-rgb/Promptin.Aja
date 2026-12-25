import { useState } from 'react';
import { ArrowRight, Check, Sparkles, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { AuthDialog } from '../components/AuthDialog';
import { PixelCard } from '../components/ui/PixelCard';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { computeEffectiveBonusLimit } from '../lib/audit-helpers';

export function Harga() {
  const { quota } = usePrdStore();
  const { user } = useAuth();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  const [prdCount, setPrdCount] = useState<number>(5);

  const baseLimit = quota.baseLimit ?? 5;
  const bonusLimit = computeEffectiveBonusLimit(quota.bonusLimit);
  const registeredTotal = baseLimit + bonusLimit;

  const isLoggedIn = Boolean(user && !user.isAnonymous);

  // Daily equivalent for calculator
  const dailyEquivalent = period === 'daily' ? prdCount : Math.max(1, Math.round(prdCount / 30));

  let recommendedTier: 'guest' | 'registered' | 'custom' = 'guest';
  if (dailyEquivalent <= baseLimit) {
    recommendedTier = 'guest';
  } else if (dailyEquivalent <= registeredTotal) {
    recommendedTier = 'registered';
  } else {
    recommendedTier = 'custom';
  }

  const handlePeriodChange = (newPeriod: 'daily' | 'monthly') => {
    if (newPeriod === period) return;
    setPeriod(newPeriod);
    if (newPeriod === 'monthly') {
      setPrdCount(prdCount * 30);
    } else {
      setPrdCount(Math.max(1, Math.min(30, Math.round(prdCount / 30))));
    }
  };

  return (
    <div className="app-main">
      <div className="app-wrap">
        <AppTopline label="PAKET & KUOTA" meta="TRANSPARAN TANPA BIAYA TERSEMBUNYI" />

        {/* Page Header */}
        <section className="pricing-hero">
          <span className="mono eyebrow pricing-hero__eyebrow">
            PAKET &amp; KUOTA
          </span>
          <h1 className="h-display pricing-hero__title">
            Kuota harian gratis untuk <em>menyusun</em> PRD.
          </h1>
          <p className="lede pricing-hero__lede">
            Tamu mendapat {baseLimit} PRD/hari tanpa akun. Akun terdaftar mendapat total {registeredTotal} PRD/hari beserta sinkronisasi cloud lintas perangkat; kuota direset pukul 00.00 WIB.
          </p>
        </section>

        {/* 3-Card Grid */}
        <div className="pricing-grid">
          {/* Tier 1: Tamu */}
          <div className="pricing-card-shell">
            <PixelCard
              variant="default"
              theme="light"
              origin="pointer"
              intro={true}
              introDelay={0}
              clickPulse={true}
              trigger="hover"
              radius={24}
              className="h-full"
            >
              <div className="pricing-card pricing-card--guest pricing-card--in-pixel">
                <div className="pricing-card__header">
                  <span className="mono pricing-card__tag">DASAR</span>
                  <h2 className="pricing-card__title">Tamu</h2>
                  <p className="pricing-card__desc">
                    Ideal untuk mencoba merapikan satu atau dua ide produk secara instan tanpa perlu mendaftar akun.
                  </p>
                </div>

                <div className="pricing-card__price-box">
                  <div className="pricing-card__price">Rp 0</div>
                  <span className="pricing-card__cycle">Tanpa akun · Langsung pakai</span>
                </div>

                <div className="pricing-card__divider" />

                <ul className="pricing-card__features" aria-label="Fitur paket Tamu">
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>
                      <strong>{baseLimit} PRD</strong> per hari
                    </span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Generator PRD 10 bagian lengkap</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Task prompt berurutan untuk IDE &amp; agen</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Pilihan 4 gaya desain &amp; arsitektur</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Riwayat tersimpan di browser perangkat ini</span>
                  </li>
                </ul>

                <div className="pricing-card__cta relative z-10">
                  <Link className="btn btn--outline btn--block" to="/buat">
                    <span>Mulai Gratis</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </PixelCard>
          </div>

          {/* Tier 2: Akun Terdaftar (Highlighted) */}
          <div className="pricing-card-shell">
            <div className="pricing-card__badge mono">DIREKOMENDASIKAN</div>
            <PixelCard
              variant="highlight"
              theme="light"
              colors={['#312e81', '#4338ca', '#6366f1', '#a5b4fc']}
              glowColor="#6366f1"
              origin="pointer"
              intro={true}
              introDelay={120}
              clickPulse={true}
              trigger="hover"
              radius={24}
              className="h-full"
            >
              <div className="pricing-card pricing-card--featured pricing-card--in-pixel">
                <div className="pricing-card__header">
                  <span className="mono pricing-card__tag" style={{ color: 'var(--indigo)' }}>
                    BONUS EKSTRA
                  </span>
                  <h2 className="pricing-card__title">Akun Terdaftar</h2>
                  <p className="pricing-card__desc">
                    Untuk builder, founder, dan developer aktif yang butuh kuota lebih banyak setiap hari.
                  </p>
                </div>

                <div className="pricing-card__price-box">
                  <div className="pricing-card__price">
                    Rp 0{' '}
                    {bonusLimit > 0 ? (
                      <span style={{ fontSize: '1rem', fontWeight: 400, color: 'var(--indigo-deep)' }}>
                        +{bonusLimit} PRD
                      </span>
                    ) : null}
                  </div>
                  <span className="pricing-card__cycle">
                    Total <strong>{registeredTotal} PRD / hari</strong> · Gratis selamanya
                  </span>
                </div>

                <div className="pricing-card__divider" />

                <ul className="pricing-card__features" aria-label="Fitur paket Akun Terdaftar">
                  <li>
                    <Check size={16} className="pricing-card__check pricing-card__check--highlight" aria-hidden="true" />
                    <span>
                      <strong>{registeredTotal} PRD</strong> per hari
                      {bonusLimit > 0 ? ` (Bonus +${bonusLimit} PRD ekstra)` : ''}
                    </span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check pricing-card__check--highlight" aria-hidden="true" />
                    <span>
                      <strong>Simpan permanen</strong> Cloud Firestore
                    </span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check pricing-card__check--highlight" aria-hidden="true" />
                    <span>Sinkronisasi otomatis lintas perangkat &amp; browser</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check pricing-card__check--highlight" aria-hidden="true" />
                    <span>Masuk cepat via Google, GitHub, atau Email</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check pricing-card__check--highlight" aria-hidden="true" />
                    <span>Akses Pomi untuk diskusi &amp; review PRD</span>
                  </li>
                </ul>

                <div className="pricing-card__cta relative z-10">
                  {isLoggedIn ? (
                    <div style={{ display: 'grid', gap: '0.45rem' }}>
                      <div
                        className="mono"
                        style={{
                          textAlign: 'center',
                          fontSize: '0.625rem',
                          color: 'var(--indigo-deep)',
                          background: 'rgba(67, 56, 202, 0.08)',
                          padding: '0.35rem 0.65rem',
                          borderRadius: 'var(--radius-pill)'
                        }}
                      >
                        {bonusLimit > 0 ? `STATUS: AKUN AKTIF (+${bonusLimit} PRD)` : 'STATUS: AKUN AKTIF'}
                      </div>
                      <Link className="btn btn--primary btn--block" to="/buat">
                        <span>Buat PRD Sekarang</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary btn--block"
                      onClick={() => setAuthModalOpen(true)}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>
                        {bonusLimit > 0 ? `Klaim +${bonusLimit} PRD Gratis` : 'Masuk Akun Gratis'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </PixelCard>
          </div>

          {/* Tier 3: Tim & Custom */}
          <div className="pricing-card-shell">
            <PixelCard
              variant="default"
              theme="light"
              origin="pointer"
              intro={true}
              introDelay={240}
              clickPulse={true}
              trigger="hover"
              radius={24}
              className="h-full"
            >
              <div className="pricing-card pricing-card--custom pricing-card--in-pixel">
                <div className="pricing-card__header">
                  <span className="mono pricing-card__tag">ENTERPRISE</span>
                  <h2 className="pricing-card__title">Tim &amp; Custom</h2>
                  <p className="pricing-card__desc">
                    Untuk agensi, kampus, lab inkubasi, atau tim produk dengan volume pembuatan dan kolaborasi tinggi.
                  </p>
                </div>

                <div className="pricing-card__price-box">
                  <div className="pricing-card__price" style={{ fontSize: 'clamp(1.75rem, 2.5vw, 2.25rem)' }}>
                    Mari diskusi
                  </div>
                  <span className="pricing-card__cycle">Sesuai skala &amp; kebutuhan workflow tim</span>
                </div>

                <div className="pricing-card__divider" />

                <ul className="pricing-card__features" aria-label="Fitur paket Tim dan Custom">
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>
                      <strong>Batas kuota harian khusus</strong> atau tanpa batas
                    </span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Workspace bersama &amp; manajemen anggota</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Koneksi gateway AI kustom / self-deployment</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Format prompt &amp; template standar perusahaan</span>
                  </li>
                  <li>
                    <Check size={16} className="pricing-card__check" aria-hidden="true" />
                    <span>Dukungan prioritas &amp; pendampingan teknis</span>
                  </li>
                </ul>

                <div className="pricing-card__cta relative z-10">
                  <a className="btn btn--outline btn--block" href="mailto:support@promptinaja.my.id">
                    <Mail size={15} aria-hidden="true" />
                    <span>Hubungi Kami</span>
                  </a>
                </div>
              </div>
            </PixelCard>
          </div>
        </div>

        {/* Quota Estimator Calculator (Clean Light Theme) */}
        <section className="pricing-calc-section">
          <div className="pricing-calc-card">
            <div className="pricing-calc-header">
              <span className="mono eyebrow pricing-calc-header__eyebrow">
                KALKULATOR ESTIMASI
              </span>
              <h2 className="h-display pricing-calc-header__title">
                Perkirakan kebutuhan <em>PRD</em> harianmu.
              </h2>
              <p className="pricing-calc-header__copy">
                Geser jumlah PRD yang kamu rencanakan untuk melihat paket yang mencukupi kuota harianmu (direset pukul 00.00 WIB).
              </p>
            </div>

            {/* Toggle Period */}
            <div className="pricing-calc-toggle-row">
              <span className="mono" style={{ fontSize: '0.6875rem', color: 'var(--muted-strong)' }}>
                PERIODE HITUNG:
              </span>
              <div className="pricing-calc-tabs" role="tablist" aria-label="Pilih periode hitung">
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'daily'}
                  className={`pricing-calc-tab${period === 'daily' ? ' is-active' : ''}`}
                  onClick={() => handlePeriodChange('daily')}
                >
                  Harian
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'monthly'}
                  className={`pricing-calc-tab${period === 'monthly' ? ' is-active' : ''}`}
                  onClick={() => handlePeriodChange('monthly')}
                >
                  Bulanan
                </button>
              </div>
            </div>

            {/* Slider */}
            <div className="pricing-calc-slider-block">
              <div className="pricing-calc-slider-labels">
                <span className="mono">ESTIMASI KEBUTUHAN</span>
                <span className="pricing-calc-value">
                  <strong>{prdCount}</strong> PRD / {period === 'daily' ? 'hari' : 'bulan'}
                </span>
              </div>

              <input
                type="range"
                className="pricing-slider"
                min={period === 'daily' ? 1 : 30}
                max={period === 'daily' ? 30 : 900}
                step={period === 'daily' ? 1 : 15}
                value={prdCount}
                onChange={(e) => setPrdCount(Number(e.target.value))}
                aria-label="Jumlah PRD yang dibutuhkan"
              />

              <div className="pricing-calc-slider-scale">
                <span>{period === 'daily' ? '1 PRD' : '30 PRD'}</span>
                <span>{period === 'daily' ? '15 PRD' : '450 PRD'}</span>
                <span>{period === 'daily' ? '30 PRD' : '900 PRD'}</span>
              </div>
            </div>

            {/* Dynamic Recommendation Panel */}
            <div className={`pricing-recommend-box pricing-recommend-box--${recommendedTier}`}>
              <div className="pricing-recommend-info">
                <span className="mono pricing-recommend-tag">
                  {recommendedTier === 'guest'
                    ? 'REKOMENDASI: TAMU (GRATIS)'
                    : recommendedTier === 'registered'
                    ? bonusLimit > 0
                      ? `REKOMENDASI: AKUN TERDAFTAR (GRATIS +${bonusLimit} PRD)`
                      : 'REKOMENDASI: AKUN TERDAFTAR (GRATIS)'
                    : 'REKOMENDASI: TIM & CUSTOM'}
                </span>

                <h3 className="pricing-recommend-title">
                  {recommendedTier === 'guest' && (
                    <>
                      Paket <em>Tamu</em> sudah cukup untukmu.
                    </>
                  )}
                  {recommendedTier === 'registered' && (
                    <>
                      Klaim paket <em>Akun Terdaftar</em> untuk kuota ekstra.
                    </>
                  )}
                  {recommendedTier === 'custom' && (
                    <>
                      Paket <em>Tim &amp; Custom</em> paling ideal untuk skala ini.
                    </>
                  )}
                </h3>

                <p className="pricing-recommend-copy">
                  {recommendedTier === 'guest' &&
                    `Kebutuhanmu sekitar ${dailyEquivalent} PRD/hari. Batas kuota gratis paket Tamu (${baseLimit} PRD/hari) sudah memenuhi kebutuhanmu tanpa perlu registrasi.`}
                  {recommendedTier === 'registered' &&
                    `Kebutuhanmu sekitar ${dailyEquivalent} PRD/hari. Cukup masuk dengan Google, GitHub, atau Email untuk membuka kuota hingga ${registeredTotal} PRD setiap hari secara gratis!`}
                  {recommendedTier === 'custom' &&
                    `Kebutuhanmu sekitar ${dailyEquivalent} PRD/hari (${dailyEquivalent * 30} PRD/bulan). Untuk kuota besar, manajemen anggota, atau gateway AI mandiri, mari diskusikan opsi kustom.`}
                </p>
              </div>

              <div className="pricing-recommend-action">
                {recommendedTier === 'guest' && (
                  <Link className="btn btn--primary" to="/buat">
                    <span>Mulai Buat PRD</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
                {recommendedTier === 'registered' &&
                  (isLoggedIn ? (
                    <Link className="btn btn--primary" to="/buat">
                      <span>Buat PRD Sekarang</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => setAuthModalOpen(true)}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>
                        {bonusLimit > 0 ? `Klaim +${bonusLimit} Kuota Gratis` : 'Masuk Akun Gratis'}
                      </span>
                    </button>
                  ))}
                {recommendedTier === 'custom' && (
                  <a className="btn btn--primary" href="mailto:support@promptinaja.my.id">
                    <Mail size={15} aria-hidden="true" />
                    <span>Diskusikan Paket Tim</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Mini FAQ Section */}
        <section className="pricing-faq-section">
          <div className="pricing-faq-head">
            <span className="mono eyebrow pricing-faq-head__eyebrow">
              PERTANYAAN UMUM
            </span>
            <h2 className="h-display pricing-faq-head__title">
              Seputar kuota dan <em>akun.</em>
            </h2>
          </div>

          <div className="pricing-faq-grid">
            <div className="pricing-faq-item">
              <h3 className="pricing-faq-q">Kapan kuota harian direset?</h3>
              <p className="pricing-faq-a">
                Kuota generate direset otomatis setiap pukul 00.00 WIB (Waktu Indonesia Barat). Penggunaan baru akan dihitung sejak saat itu.
              </p>
            </div>

            <div className="pricing-faq-item">
              <h3 className="pricing-faq-q">Apakah ada biaya tersembunyi atau langganan otomatis?</h3>
              <p className="pricing-faq-a">
                Sama sekali tidak ada. Paket Tamu dan Akun Terdaftar sepenuhnya gratis. Kami tidak meminta kartu kredit ataupun komitmen berbayar.
              </p>
            </div>

            <div className="pricing-faq-item">
              <h3 className="pricing-faq-q">Apakah riwayat saya hilang jika saya baru mendaftar?</h3>
              <p className="pricing-faq-a">
                Tidak! Ketika kamu masuk dengan Google, GitHub, atau Email dari sesi tamu ini, sistem otomatis menautkan draf dan riwayatmu sehingga tersimpan permanen di cloud.
              </p>
            </div>

            <div className="pricing-faq-item">
              <h3 className="pricing-faq-q">Bagaimana jika kebutuhan tim saya melampaui kuota?</h3>
              <p className="pricing-faq-a">
                Kamu dapat menghubungi kami lewat{' '}
                <a className="inline-link" href="mailto:support@promptinaja.my.id">
                  support@promptinaja.my.id
                </a>
                . Kami siap mengatur kuota harian yang lebih besar, multi-seat, maupun integrasi API
                key milik timmu sendiri.
              </p>
            </div>
          </div>
        </section>

        <AppFooter />
      </div>

      <AuthDialog open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
