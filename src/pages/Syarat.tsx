import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';

export function Syarat() {
  return (
    <div className="min-h-[100dvh] bg-[#fcfbf9] text-[#171717] pt-[calc(var(--header-h)+1rem)]">
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <header className="space-y-4 border-b border-[#e5e5e5] pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#666666]">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[36px] text-[#171717] hover:text-[#4338ca] transition font-medium"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Kembali ke Beranda</span>
            </Link>
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#737373]">
              DOKUMEN RESMI · PROMPTIN.AJA
            </span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl font-normal text-[#171717] leading-[1.12] [text-wrap:balance]">
            Syarat &amp; <em>Ketentuan</em>
          </h1>

          <p className="text-sm sm:text-base text-[#525252] leading-relaxed max-w-2xl">
            Aturan penggunaan wajar dan batas tanggung jawab saat menggunakan{' '}
            <a
              href="https://promptinaja.my.id"
              className="text-[#171717] underline underline-offset-4 hover:text-[#4338ca]"
            >
              promptinaja.my.id
            </a>{' '}
            untuk menyusun PRD, desain antarmuka, dan panduan coding AI.
          </p>

          <p className="font-mono text-xs text-[#737373]">
            Berlaku untuk layanan Promptin.Aja · Kontak:{' '}
            <a
              href="mailto:support@promptinaja.my.id"
              className="underline underline-offset-4 hover:text-[#4338ca]"
            >
              support@promptinaja.my.id
            </a>
          </p>
        </header>

        <div className="space-y-8 text-sm sm:text-[15px] leading-relaxed text-[#262626]">
          <section className="space-y-2.5">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              1. Penggunaan wajar dan batasan kuota
            </h2>
            <p>
              Promptin.Aja menyediakan kuota pemakaian harian agar layanan tetap responsif dan dapat
              dinikmati semua pengguna:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#404040]">
              <li>
                Setiap pengguna tunduk pada batas kuota harian sesuai status sesi (tamu atau akun
                terdaftar) yang direset setiap hari pukul 00.00 WIB.
              </li>
              <li>
                Dilarang melakukan penyalahgunaan API, pengiriman permintaan otomatis/bot secara
                berlebihan, percobaan melewati batas kuota, atau tindakan yang mengganggu
                ketersediaan gateway AI.
              </li>
              <li>
                Kami berhak membatasi sementara atau menangguhkan akses apabila ditemukan aktivitas
                yang melanggar aturan penggunaan wajar atau berisiko membahayakan layanan.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              2. Hasil dokumen AI bersifat alat bantu dan draf
            </h2>
            <p>
              Seluruh keluaran yang dihasilkan AI—termasuk{' '}
              <code className="font-mono text-xs">PRD.md</code>,{' '}
              <code className="font-mono text-xs">DESIGN.md</code>,{' '}
              <code className="font-mono text-xs">AGENTS.md</code>,{' '}
              <code className="font-mono text-xs">CLAUDE.md</code>, urutan task prompt, saran chat,
              serta pratinjau Live Canvas—berfungsi sebagai <strong>alat bantu dan draf kerja</strong>.
            </p>
            <p className="text-[#404040]">
              Kamu memiliki hak penuh atas dokumen yang dihasilkan, namun tetap bertanggung jawab
              meninjau kelengkapan logika, kepatuhan hukum, aspek keamanan, dan menguji kode
              sebelum diterapkan di lingkungan produksi atau dibagikan ke pengguna akhir.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              3. Perubahan fitur, paket berbayar, dan kredit di masa depan
            </h2>
            <p className="text-[#404040]">
              Saat ini fitur dasar Promptin.Aja tersedia gratis dengan batas kuota harian. Seiring
              perkembangan layanan, kami dapat menambah, menyesuaikan, atau memperbarui fitur dan
              kapasitas model AI yang tersedia.
            </p>
            <p className="text-[#404040]">
              Apabila di kemudian hari tersedia layanan berbayar, langganan Pro, atau sistem kredit
              tambahan, harga, cakupan kuota, dan ketentuannya akan ditampilkan secara jelas
              sebelum kamu melakukan transaksi.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              4. Pembatalan dan pengembalian dana
            </h2>
            <p className="text-[#404040]">
              Untuk paket atau pembelian kredit berbayar yang mungkin ditawarkan di masa mendatang:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#404040]">
              <li>
                Langganan dapat dibatalkan kapan saja sebelum tanggal perpanjangan berikutnya agar
                tidak ditagih pada periode berjalan berikutnya.
              </li>
              <li>
                Permintaan pengembalian dana atas kendala teknis yang terverifikasi atau kesalahan
                penagihan dapat diajukan dalam 7 hari sejak tanggal transaksi dengan menyertakan
                bukti pembayaran ke{' '}
                <a
                  href="mailto:support@promptinaja.my.id"
                  className="font-mono text-xs sm:text-sm text-[#4338ca] underline underline-offset-4"
                >
                  support@promptinaja.my.id
                </a>
                .
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              5. Kontak resmi
            </h2>
            <p className="text-[#404040]">
              Jika ada pertanyaan terkait syarat penggunaan layanan{' '}
              <a
                href="https://promptinaja.my.id"
                className="text-[#171717] underline underline-offset-4"
              >
                https://promptinaja.my.id
              </a>
              , silakan hubungi pengelola melalui{' '}
              <a
                href="mailto:support@promptinaja.my.id"
                className="font-mono text-xs sm:text-sm text-[#4338ca] underline underline-offset-4"
              >
                support@promptinaja.my.id
              </a>
              .
            </p>
          </section>
        </div>

        <div className="pt-4">
          <AppFooter />
        </div>
      </article>
    </div>
  );
}
