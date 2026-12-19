import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';

export function Privasi() {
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
            Kebijakan <em>Privasi</em>
          </h1>

          <p className="text-sm sm:text-base text-[#525252] leading-relaxed max-w-2xl">
            Penjelasan ringkas dan jujur tentang data apa yang dicatat oleh{' '}
            <a
              href="https://promptinaja.my.id"
              className="text-[#171717] underline underline-offset-4 hover:text-[#4338ca]"
            >
              promptinaja.my.id
            </a>
            , di mana data disimpan, dan bagaimana kamu dapat menghapusnya kapan saja.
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
              1. Data yang kami simpan
            </h2>
            <p>
              Kami hanya menyimpan data yang diperlukan agar penyusunan spesifikasi produk berjalan
              dengan baik:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#404040]">
              <li>
                <strong>Informasi akun login</strong> (nama, alamat email, dan ID akun dari Google,
                GitHub, atau Email melalui Firebase Authentication) jika kamu memilih masuk.
              </li>
              <li>
                <strong>Dokumen kerja</strong> berupa ide proyek, jawaban klarifikasi, isi PRD 10
                bagian, spesifikasi <code className="font-mono text-xs">DESIGN.md</code>, versi
                revisi, dan daftar task prompt yang kamu buat.
              </li>
              <li>
                <strong>Riwayat percakapan bareng Pomi</strong> beserta lampiran konteks PRD bila kamu
                menggunakan fitur chat.
              </li>
              <li>
                <strong>Log pemakaian dasar</strong> seperti waktu permintaan, status respons,
                latensi, serta penghitungan kuota harian untuk menjaga stabilitas layanan.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              2. Penyimpanan lokal tamu vs akun Cloud Firestore
            </h2>
            <p>
              Kamu bebas mencoba Promptin.Aja tanpa mendaftar akun. Cara penyimpanan data mengikuti
              pilihanmu:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#404040]">
              <li>
                <strong>Mode Tamu (Guest):</strong> draf PRD dan riwayat tersimpan di penyimpanan
                lokal browser perangkatmu (<code className="font-mono text-xs">localStorage</code>).
                Penghitungan kuota harian tamu tetap dicatat di server menggunakan pengenal sesi
                anonim agar batas wajar terjaga.
              </li>
              <li>
                <strong>Akun Terdaftar:</strong> dokumen PRD, riwayat versi, dan percakapan bareng
                Pomi disinkronkan ke Cloud Firestore sehingga tetap aman dan dapat diakses kembali
                dari browser atau perangkat lain.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              3. Pemrosesan prompt oleh penyedia layanan AI
            </h2>
            <p>
              Untuk menghasilkan pertanyaan klarifikasi, dokumen PRD,{' '}
              <code className="font-mono text-xs">DESIGN.md</code>,{' '}
              <code className="font-mono text-xs">AGENTS.md</code>,{' '}
              <code className="font-mono text-xs">CLAUDE.md</code>, maupun prototipe Live Canvas,
              teks ide dan instruksi yang kamu kirimkan diteruskan melalui API gateway server kami ke
              penyedia model AI pihak ketiga yang terkonfigurasi.
            </p>
            <p className="text-[#404040]">
              Prompt dan dokumenmu diproses semata-mata untuk menghasilkan keluaran yang kamu minta.
              Kami tidak menjual data pengguna, tidak menampilkan iklan berbasis profil, dan tidak
              menggunakan isi PRD pribadimu untuk tujuan lain di luar operasional layanan
              Promptin.Aja.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              4. Hak untuk mengubah atau menghapus data
            </h2>
            <p>
              Kamu memegang kendali penuh atas dokumen yang kamu tulis:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#404040]">
              <li>
                Kamu dapat menghapus dokumen PRD di halaman Riwayat atau membersihkan riwayat chat
                kapan saja langsung dari antarmuka aplikasi.
              </li>
              <li>
                Untuk pengguna mode tamu, menghapus data situs/cache browser akan langsung
                menghapus seluruh draf lokal.
              </li>
              <li>
                Jika kamu ingin meminta penghapusan akun terdaftar beserta seluruh data yang
                terkait di Cloud Firestore, silakan kirim email ke{' '}
                <a
                  href="mailto:support@promptinaja.my.id"
                  className="font-mono text-xs sm:text-sm text-[#4338ca] underline underline-offset-4"
                >
                  support@promptinaja.my.id
                </a>{' '}
                menggunakan alamat email akun yang terdaftar.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-[#e5e5e5] pt-7">
            <h2 className="font-serif text-2xl font-normal text-[#171717]">
              5. Pembaruan kebijakan &amp; kontak resmi
            </h2>
            <p className="text-[#404040]">
              Jika ada perubahan cara penyimpanan atau pemrosesan data seiring pengembangan fitur
              baru di{' '}
              <a
                href="https://promptinaja.my.id"
                className="text-[#171717] underline underline-offset-4"
              >
                https://promptinaja.my.id
              </a>
              , halaman ini akan diperbarui secara terbuka. Pertanyaan terkait privasi dapat dikirim
              ke{' '}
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
