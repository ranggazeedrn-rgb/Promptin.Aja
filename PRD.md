# PRD: Promptin.Aja

> Versi 1.0 · Desember 2026 · Status: Draft MVP

## 1. Ringkasan

**Promptin.Aja** adalah website yang mengubah ide mentah menjadi dokumen PRD (Product Requirements Document) yang rapi dan siap dipakai untuk vibe coding. Pengguna menulis ide singkat, AI mengajukan pertanyaan klarifikasi, lalu menghasilkan PRD terstruktur yang bisa diedit per bagian, diekspor, dan dipecah menjadi urutan prompt kecil untuk AI coding tools.

**Tagline:** "Tulis ide, jadi PRD. Promptin aja."

## 2. Masalah

- Pengguna vibe coding sering langsung meminta AI membuat aplikasi tanpa spesifikasi, sehingga hasilnya tidak konsisten dan AI menambah fitur yang tidak diminta.
- Menulis PRD terasa berat dan banyak yang tidak tahu strukturnya.
- Prompt yang terlalu besar membuat AI mengubah banyak file sekaligus dan sulit dikontrol.

## 3. Tujuan dan Metrik

| Tujuan | Metrik keberhasilan |
|---|---|
| Menghasilkan PRD berkualitas dari ide singkat | Pengguna menyelesaikan alur sampai export (completion rate) |
| Pengalaman cepat dan tanpa hambatan | Dari ide ke PRD pertama di bawah 3 menit |
| Biaya API terkendali | Rata-rata biaya per PRD tetap dalam batas free tier |
| Layanan tetap tersedia saat limit | Persentase request sukses berkat fallback provider |

## 4. Target Pengguna

- **Pemula vibe coding:** punya ide aplikasi tapi tidak tahu cara menyusun spesifikasi.
- **Developer/pelajar:** ingin PRD cepat sebagai acuan sebelum ngoding bersama AI.
- **Admin (pemilik website):** mengelola provider AI dan memantau pemakaian.

## 5. Ruang Lingkup

### 5.1 Fitur MVP (wajib)

| ID | Fitur | Deskripsi |
|---|---|---|
| F1 | Input ide | Form untuk menulis ide mentah dan memilih jenis proyek. |
| F2 | Tanya-jawab klarifikasi | AI mengajukan 5-8 pertanyaan spesifik (pengguna, fitur wajib, platform, batasan). Pengguna menjawab, boleh melewati pertanyaan. |
| F3 | Generate PRD | AI menghasilkan PRD terstruktur (lihat bagian 7). |
| F4 | Edit dan regenerate per bagian | Pengguna mengedit manual atau meminta AI membuat ulang satu bagian saja tanpa mengubah bagian lain. |
| F5 | Export PRD.md | Unduh atau salin PRD dalam format Markdown. |
| F6 | Pecah jadi task prompt | PRD diubah menjadi urutan prompt kecil per tahap, bisa disalin satu per satu. |

### 5.2 Fitur Tambahan (setelah inti berjalan)

| ID | Fitur | Deskripsi |
|---|---|---|
| F7 | Export AGENTS.md / CLAUDE.md | Menghasilkan file aturan untuk AI coding tools dari PRD yang sama. |
| F8 | Template per jenis proyek | Web CRUD, mobile app, landing page, chatbot, dan lainnya. Mengisi pertanyaan dan struktur awal. |
| F9 | Riwayat dan versioning | Menyimpan versi PRD, membandingkan, dan memulihkan versi lama. |
| F10 | Dashboard provider AI + fallback | Halaman admin untuk mengelola provider AI, prioritas, dan perpindahan otomatis saat limit (lihat bagian 8). |

### 5.3 Di Luar Lingkup (Out of Scope)

- Pembuatan kode aplikasi (hanya PRD dan prompt, bukan generator aplikasi).
- Kolaborasi real-time antar banyak pengguna.
- Pembayaran dan paket berlangganan.
- Login pengguna umum dengan email/password.
- Aplikasi mobile native.
- Integrasi langsung ke GitHub atau AI coding tools.
- Dukungan multi-bahasa selain Indonesia dan Inggris.

## 6. Akses dan Pembatasan

- **Publik tanpa login.** Siapa pun bisa memakai website.
- **Batas generate** per pengguna per hari (nilai awal diusulkan: 5 PRD/hari, dapat diatur admin).
- Identitas pengguna anonim memakai **Firebase Anonymous Auth** agar riwayat (F9) tetap tersimpan di perangkat yang sama tanpa login.
- Pembatasan tambahan berbasis IP di backend untuk mencegah penyalahgunaan.
- Pengguna diberi tahu sisa kuota dan kapan direset.
- **Hanya admin** yang login (Google Sign-In) untuk mengakses dashboard F10.

## 7. Struktur PRD yang Dihasilkan

1. Ringkasan dan tujuan
2. Masalah yang diselesaikan
3. User persona
4. Daftar fitur (prioritas MoSCoW: Must, Should, Could, Won't)
5. Alur pengguna (user flow)
6. Kebutuhan teknis dan tech stack
7. Struktur data
8. Kebutuhan non-fungsional (performa, keamanan)
9. **Out of scope** (dihasilkan otomatis agar AI coding tidak menambah fitur sendiri)
10. Asumsi dan risiko

## 8. Dashboard Provider AI dan Fallback (F10)

**Fungsi dashboard (admin):**
- Tambah, ubah, nonaktifkan provider (nama, base URL, API key, model).
- Atur prioritas urutan provider.
- Atur batas harian manual per provider.
- Tombol "Test koneksi".
- Lihat log: jumlah request, error, provider yang dipakai, latensi.
- Atur batas generate harian pengguna.

**Logika fallback (di backend):**
1. Ambil provider aktif berurutan sesuai prioritas yang tidak sedang cooldown.
2. Panggil provider pertama dengan timeout pendek (misalnya 20 detik).
3. Jika berhasil, kembalikan hasil dan catat log.
4. Jika error 429, 5xx, atau timeout, tandai cooldown lalu coba provider berikutnya.
5. Jika semua gagal, tampilkan pesan "Server sedang sibuk, coba lagi sebentar."

**Aturan keamanan:**
- API key hanya diproses di backend dan disimpan terenkripsi.
- Dashboard hanya menampilkan key yang disamarkan (misalnya `...abcd`).
- Semua provider dipanggil lewat format OpenAI-compatible agar satu fungsi cukup.

## 9. Alur Pengguna Utama

1. Buka website, tulis ide, pilih jenis proyek (atau template).
2. Jawab pertanyaan klarifikasi dari AI.
3. Lihat PRD yang dihasilkan.
4. Edit manual atau regenerate bagian tertentu.
5. Export `PRD.md` (dan `AGENTS.md` / `CLAUDE.md`).
6. Buat task prompt dan salin urutannya ke AI coding tools.

## 10. Daftar Halaman

| Halaman | Isi |
|---|---|
| Landing | Penjelasan singkat, tombol mulai, contoh hasil PRD |
| Buat PRD | Form ide dan pilihan template |
| Klarifikasi | Pertanyaan dari AI satu per satu atau per kelompok |
| Editor PRD | PRD per bagian, edit, regenerate, riwayat versi, tombol export |
| Task Prompt | Daftar prompt bertahap yang bisa disalin |
| Riwayat | Daftar PRD sebelumnya di perangkat ini |
| Admin: Provider AI | Kelola provider, prioritas, log pemakaian (khusus admin) |

## 11. Tech Stack

| Lapisan | Pilihan |
|---|---|
| Frontend | React + TypeScript + Tailwind CSS |
| Auth | Firebase Anonymous Auth (pengguna), Google Sign-In (admin) |
| Database | Firestore |
| Backend | Server-side (Express atau Cloud Functions) untuk gateway AI dan batas pemakaian |
| Secret | Secrets Manager untuk key utama, key provider terenkripsi di database |
| Hosting | Cloud Run |
| AI | Gemini sebagai utama, provider OpenAI-compatible lain sebagai cadangan |

## 12. Struktur Data (Firestore)

- `providers`: name, baseUrl, apiKeyEncrypted, model, priority, isActive, dailyLimit, cooldownUntil
- `usageLogs`: providerId, statusCode, tokens, latencyMs, createdAt
- `prds`: ownerAnonId, title, projectType, sections, currentVersion, createdAt, updatedAt
- `prdVersions`: prdId, versionNumber, content, createdAt
- `quotas`: ownerAnonId / ipHash, date, count
- `templates`: name, projectType, questions, sectionTemplate

## 13. Kebutuhan Non-Fungsional

- **Keamanan:** API key tidak pernah dikirim ke frontend. Aturan Firestore membatasi akses data per pengguna anonim. Hanya admin yang boleh membaca `providers` dan `usageLogs`.
- **Performa:** respons pertama (pertanyaan klarifikasi) di bawah 10 detik. Gunakan streaming bila memungkinkan.
- **Keandalan:** fallback otomatis saat provider kena limit.
- **Privasi:** beri peringatan agar pengguna tidak memasukkan data rahasia, karena sebagian free tier provider dapat memakai prompt untuk peningkatan produk.
- **Responsif:** nyaman dipakai di HP maupun desktop.

## 14. Risiko dan Mitigasi

| Risiko | Mitigasi |
|---|---|
| Kuota free tier cepat habis | Fallback multi-provider, batas generate per pengguna, cooldown |
| Penyalahgunaan karena tanpa login | Batas per anonim ID dan per IP, validasi panjang input |
| PRD terlalu generik | Pertanyaan klarifikasi spesifik per template, contoh PRD bagus di system prompt |
| Kualitas berbeda antar model | Catat model yang dipakai di log dan PRD, urutkan provider dari yang terbaik |
| Riwayat hilang jika data browser terhapus | Beri informasi jelas, sediakan export kapan saja |

## 15. Tahapan Pengembangan

1. Layout, desain, dan halaman statis (preview HTML)
2. Auth anonim dan penyimpanan Firestore
3. Form ide dan klarifikasi (F1, F2)
4. Generate PRD (F3)
5. Editor, regenerate per bagian, export (F4, F5)
6. Task prompt (F6)
7. Backend gateway AI dan batas generate
8. Dashboard provider dan fallback (F10)
9. Export AGENTS.md / CLAUDE.md (F7)
10. Template (F8) dan riwayat versi (F9)

## 16. Pertanyaan Terbuka

- Berapa batas generate harian yang ideal untuk pengguna publik?
- Apakah PRD boleh dibagikan lewat tautan publik?
- Siapa saja yang menjadi admin dan bagaimana akunnya ditentukan?
