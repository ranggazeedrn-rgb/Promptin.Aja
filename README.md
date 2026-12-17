<a id="top"></a>

<div align="center">

<h1><em>Promptin.Aja</em></h1>

<p><strong>Tulis ide, jadi PRD. Promptin aja.</strong></p>

<p>
  Studio perencanaan produk berbahasa Indonesia yang mengubah ide mentah menjadi dokumen
  <strong>PRD 10 bagian</strong>, aturan <code>DESIGN.md</code> / <code>AGENTS.md</code>, dan
  urutan <strong>Task Prompt</strong> siap eksekusi.<br />
  Dirancang khusus untuk alur kerja <em>vibe coding</em> yang terstruktur, terkontrol, dan siap langsung ditempel ke AI coding tools.
</p>

<p>
  <a href="https://promptin-aja.vercel.app">
    <img src="https://img.shields.io/badge/Live_Demo-promptin--aja.vercel.app-4338ca?style=flat-square" alt="Live Demo" />
  </a>
  <a href="./docs/PRD.md">
    <img src="https://img.shields.io/badge/Spec-PRD.md-171717?style=flat-square" alt="PRD.md" />
  </a>
  <a href="./docs/DESIGN.md">
    <img src="https://img.shields.io/badge/Design-DESIGN.md-4338ca?style=flat-square" alt="DESIGN.md" />
  </a>
  <a href="./docs/TECH_STACK.md">
    <img src="https://img.shields.io/badge/Stack-TECH__STACK.md-171717?style=flat-square" alt="TECH_STACK.md" />
  </a>
  <a href="./docs/RULES.md">
    <img src="https://img.shields.io/badge/Guardrails-RULES.md-171717?style=flat-square" alt="RULES.md" />
  </a>
</p>

<p>
  <a href="#alur-dan-arsitektur">Alur &amp; Arsitektur</a> ·
  <a href="#fitur-utama">Fitur Utama</a> ·
  <a href="#sistem-desain">Sistem Desain</a> ·
  <a href="#referensi-teknis">Referensi Teknis</a> ·
  <a href="#menjalankan-secara-lokal">Instalasi</a> ·
  <a href="#peta-jalan">Peta Jalan</a>
</p>

</div>

---

> [!NOTE]
> Pengguna publik dapat langsung mencoba seluruh alur pembuatan PRD tanpa perlu membuat akun. Identitas sesi dikelola secara otomatis melalui **Firebase Anonymous Auth**, sedangkan akses **`#/admin`** dilindungi **Google Sign-In** dan daftar `ADMIN_EMAILS` di server.

---

<a id="alur-dan-arsitektur"></a>
## Alur & Arsitektur

### 1. Alur Pengguna

```mermaid
flowchart LR
    A[Ide Mentah & Template] --> B[6 Pertanyaan Klarifikasi]
    B --> C[PRD 10 Bagian + Versi 1]
    C --> D[Task Prompt Berurutan]
    C --> E[Ekspor PRD / DESIGN / AGENTS]
    C --> F[Asisten AI Multi-Turn]

    style A fill:#fcfbf9,stroke:#e5e5e5,color:#171717
    style B fill:#e0e7ff,stroke:#4338ca,color:#171717
    style C fill:#171717,stroke:#171717,color:#fcfbf9
    style D fill:#fcfbf9,stroke:#4338ca,color:#171717
    style E fill:#fcfbf9,stroke:#e5e5e5,color:#171717
    style F fill:#fcfbf9,stroke:#e5e5e5,color:#171717
```

### 2. Arsitektur Sistem

```mermaid
flowchart LR
    UI[React + Vite Frontend] -->|HTTPS / Bearer ID Token| API[Vercel Serverless API /api]
    API -->|Prioritas + Fallback + Cooldown| GW[AI Gateway OpenAI-Compatible]
    API -->|Admin SDK + AES-256-GCM| DB[(Cloud Firestore Default)]
    UI -->|Auth Anonim & Google Sign-In| AUTH[Firebase Auth Proxy /__/auth]

    style UI fill:#fcfbf9,stroke:#e5e5e5,color:#171717
    style API fill:#4338ca,stroke:#4338ca,color:#fcfbf9
    style GW fill:#e0e7ff,stroke:#4338ca,color:#171717
    style DB fill:#171717,stroke:#171717,color:#fcfbf9
    style AUTH fill:#fcfbf9,stroke:#e5e5e5,color:#171717
```

---

<a id="fitur-utama"></a>
## Fitur Utama

| Kemampuan | Penjelasan Singkat |
|---|---|
| **Studio Buat PRD** | Tiga mode input terpadu (`Plan PRD`, `Desain`, `Chat`) dengan pilihan empat template proyek (*Web CRUD*, *Mobile App*, *Landing Page*, *Chatbot AI*). |
| **Klarifikasi Terarah** | AI menyusun enam pertanyaan spesifik berdasarkan ide dan template; pertanyaan yang belum pasti dapat dilewati tanpa memutus alur. |
| **Editor PRD 10 Bagian** | Sunting manual dengan Markdown, *regenerate* bagian tertentu tanpa mengubah bagian lain, serta lacak dan pulihkan riwayat versi dokumen. |
| **Task Prompt & Checklist** | Memecah PRD menjadi langkah eksekusi kecil berurutan yang siap disalin satu per satu beserta pelacakan progres lokal. |
| **Ekspor Siap Vibe Coding** | Unduh atau salin `PRD.md`, `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md` langsung dari workspace PRD. |
| **Asisten AI Multi-Turn** | Diskusi bertahap dengan pilihan peran (*Konsultan PRD*, *Asisten Kilat*, *Arsitek Sistem*, *Desainer Alur*, *Peran Kustom*) dan lampiran konteks PRD. |
| **Riwayat Perangkat** | Penyimpanan dokumen dan versi otomatis di Cloud Firestore per sesi Anonymous Auth lengkap dengan pencarian dan filter proyek. |
| **Konsol Admin Gateway** | Manajemen prioritas provider *drag-and-drop*, enkripsi API key `AES-256-GCM`, uji koneksi, kuota harian per pengguna, dan log pemakaian. |

> [!TIP]
> Gunakan fitur **Task Prompt** secara bertahap—salin dan selesaikan satu task per sesi di AI coding tool agar perubahan kode tetap fokus dan terhindar dari perubahan file yang tidak diminta.

---

<a id="sistem-desain"></a>
## Sistem Desain — *Organic Intelligence*

Promptin.Aja dibangun mengikuti panduan visual pada [`docs/DESIGN.md`](./docs/DESIGN.md): kontras editorial yang tenang, garis pembatas tipis, dan satu kurva gerak konsisten.

| Elemen | Nilai / Spesifikasi |
|---|---|
| **Background Utama (Cream)** | `#fcfbf9` |
| **Background Gelap (Charcoal)** | `#171717` |
| **Aksen Utama (Indigo)** | `#4338ca` |
| **Border & Garis** | `#e5e5e5` |
| **Permukaan Lembut** | `#e0e7ff` |
| **Tipografi** | *Playfair Display* (heading & aksen italic), *Inter* (isi bacaan), *JetBrains Mono* (label teknis `letter-spacing >= 0.3em`) |
| **Kurva Gerak** | `cubic-bezier(0.22, 1, 0.36, 1)` (tanpa *hard box-shadow*) |

---

<a id="referensi-teknis"></a>
## Referensi Teknis

<details>
<summary><strong>Struktur Direktori Proyek</strong></summary>

```text
.
├── api/
│   └── index.js                 # Bridge CommonJS Vercel Serverless ke dist-server/app.js
├── docs/
│   ├── DESIGN.md                # Spesifikasi sistem desain Organic Intelligence
│   ├── PRD.md                   # Spesifikasi produk utama
│   ├── RULES.md                 # Guardrail keamanan dan pengerjaan agen
│   └── TECH_STACK.md            # Ketentuan arsitektur dan konvensi kode
├── public/
│   └── fonts/                   # Webfont lokal (Playfair Display, Inter, JetBrains Mono)
├── src/
│   ├── components/              # Komponen UI (Header, Footer, Dialog, AdminAnalytics, dll.)
│   ├── hooks/                   # Hook Auth, PrdStore, Reveal, Toast
│   ├── lib/                     # Konfigurasi Firebase, builder ekspor, formatter, data template
│   ├── pages/                   # Landing, BuatPRD, Klarifikasi, EditorPRD, TaskPrompt, ChatAI, Riwayat, Admin
│   ├── services/                # Klien API backend & layanan Firestore
│   ├── types/                   # Definisi tipe TypeScript frontend
│   ├── App.tsx                  # Rute HashRouter aplikasi
│   └── index.css                # Token & sistem gaya Organic Intelligence
├── server/
│   ├── gateway/                 # Orkestrator fallback provider AI, prompt, klien OpenAI-compatible
│   ├── lib/                     # Enkripsi AES-256-GCM, verifikasi Firebase Admin, store Firestore/lokal
│   ├── middleware/              # Autentikasi Bearer token, kuota harian, validasi request
│   ├── routes/                  # Handler endpoint /api/*
│   ├── app.ts                   # Pabrik Express app (dipakai dev server & Vercel)
│   ├── config.ts                # Konfigurasi environment & timeout gateway (55 detik)
│   └── index.ts                 # Entrypoint server lokal + middleware Vite
├── tests/                       # Pengujian rute Playwright & unit test store/chat-modes
├── firestore.rules              # Aturan keamanan akses koleksi Cloud Firestore
└── vercel.json                  # Rewrite /__/auth/* dan /api/* untuk Vercel
```

</details>

<details>
<summary><strong>Daftar Endpoint API Backend</strong></summary>

| Metode & Path | Akses | Fungsi |
|---|---|---|
| `GET /api/health` | Publik | Memeriksa status server dan ketersediaan layanan AI aktif |
| `GET /api/quota` | Sesi Auth | Mengambil sisa kuota generate harian pengguna & batas harian |
| `POST /api/clarify` | Sesi Auth | Menghasilkan 6 pertanyaan klarifikasi terstruktur dari ide awal |
| `POST /api/prd/generate` | Sesi Auth + Kuota | Menyusun dokumen PRD 10 bagian (terhitung dalam kuota harian) |
| `POST /api/prd/regenerate-section` | Sesi Auth | Menyusun ulang satu bagian PRD berdasarkan instruksi opsional |
| `POST /api/prd/tasks` | Sesi Auth | Memecah dokumen PRD menjadi daftar Task Prompt berurutan |
| `POST /api/chat` | Sesi Auth | Percakapan asisten AI multi-turn dengan peran & konteks PRD opsional |
| `POST /api/export/design` | Sesi Auth | Menghasilkan isi dokumen `DESIGN.md` selaras konteks PRD |
| `POST /api/export/agents` | Sesi Auth | Menghasilkan file aturan `AGENTS.md` / `CLAUDE.md` |
| `GET /api/admin/providers` | Admin | Mengambil daftar provider tersamar (`...abcd`), batas harian, & mode storage |
| `POST /api/admin/providers` | Admin | Menambahkan provider AI baru dengan enkripsi `AES-256-GCM` |
| `PATCH /api/admin/providers/reorder` | Admin | Menyimpan urutan prioritas rantai fallback provider |
| `PATCH /api/admin/providers/:id` | Admin | Memperbarui konfigurasi, batas harian, atau status aktif provider |
| `DELETE /api/admin/providers/:id` | Admin | Menghapus provider dari daftar gateway |
| `POST /api/admin/providers/:id/test` | Admin | Menguji koneksi endpoint provider secara langsung |
| `GET /api/admin/logs` | Admin | Mengambil hingga 200 log pemakaian terbaru dan ringkasan kuota harian |
| `GET / PATCH /api/admin/settings` | Admin | Membaca atau mengubah batas generate harian per pengguna (`1–20`) |

</details>

<details>
<summary><strong>10 Bagian PRD & Alur Task Prompt</strong></summary>

Setiap dokumen PRD yang dihasilkan di Promptin.Aja terdiri atas sepuluh bagian baku untuk menjaga agar implementasi tetap terarah:

1. **Ringkasan dan Tujuan** — konteks produk, sasaran utama, dan metrik keberhasilan.
2. **Masalah yang Diselesaikan** — akar persoalan pengguna dan batasan kondisi saat ini.
3. **User Persona** — profil pengguna utama beserta kebutuhan spesifiknya.
4. **Daftar Fitur (MoSCoW)** — pengelompokan *Must*, *Should*, *Could*, dan *Won't*.
5. **Alur Pengguna (User Flow)** — langkah interaksi inti dari awal hingga selesai.
6. **Kebutuhan Teknis & Tech Stack** — lapisan antarmuka, backend, autentikasi, dan penyimpanan.
7. **Struktur Data** — entitas, relasi, dan skema koleksi utama.
8. **Kebutuhan Non-Fungsional** — target performa, responsivitas, dan batasan keamanan.
9. **Out of Scope** — daftar tegas fitur yang tidak dibangun pada versi ini agar AI coding tidak melebar.
10. **Asumsi dan Risiko** — ketergantungan teknis serta langkah mitigasi praktis.

Setelah PRD selesai ditinjau, tab **Task Prompt** memecah kesepuluh bagian di atas menjadi urutan prompt implementasi yang berdiri sendiri-sendiri sehingga mudah dieksekusi bertahap.

</details>

<details>
<summary><strong>FAQ & Troubleshooting</strong></summary>

- **Login Google di `#/admin` gagal atau popup tertutup pada domain Vercel?**
  Pastikan domain deploy (misalnya `promptin-aja.vercel.app`) sudah terdaftar di *Authorized Domains* Firebase Authentication dan rewrite `/__/auth/:path*` pada `vercel.json` tetap aktif.
- **Konfigurasi provider di `#/admin` hilang setelah server restart?**
  Pastikan environment variable `FIREBASE_SERVICE_ACCOUNT_KEY` sudah diisi di server/Vercel (mendukung JSON mentah maupun Base64) agar backend menggunakan Cloud Firestore `(default)` secara permanen, bukan penyimpanan fallback sementara.
- **Generate PRD 10 bagian terasa lambat atau putus di tengah jalan?**
  Gateway backend menetapkan batas timeout `55 detik` per percobaan provider (`gatewayTimeoutMs: 55_000`) sebelum melakukan fallback otomatis ke provider berikutnya apabila terjadi timeout atau error `429`/`5xx`.
- **Error `ERR_REQUIRE_ESM` saat menjalankan Firebase Admin SDK di Vercel?**
  Proyek mempertahankan `"overrides": { "jwks-rsa": { "jose": "4.15.9" } }` pada `package.json` serta bridge CommonJS `api/index.js` agar kompatibel dengan runtime serverless Vercel.

</details>

---

<a id="menjalankan-secara-lokal"></a>
## Menjalankan Secara Lokal

> [!IMPORTANT]
> Jangan pernah menyimpan nilai API key, `ENCRYPTION_KEY`, atau isi `FIREBASE_SERVICE_ACCOUNT_KEY` ke dalam kode sumber atau repositori Git. Gunakan file `.env` lokal yang diabaikan oleh Git.

### 1. Instalasi & Perintah Utama

```bash
# 1. Pasang dependensi
npm install

# 2. Salin template variabel lingkungan lalu isi sesuai konfigurasi Anda
cp .env.example .env

# 3. Jalankan server pengembangan (Frontend + API di port 3000)
npm run dev

# 4. Periksa aturan Firestore dan tipe TypeScript (frontend + server)
npm run lint

# 5. Bangun bundle produksi (dist/ dan dist-server/)
npm run build
```

### 2. Template Variabel Lingkungan (`.env.example`)

```env
FIREBASE_API_KEY=
FIREBASE_PROJECT_ID=
FIREBASE_AUTH_DOMAIN=
FIREBASE_DATABASE_ID=
FIREBASE_SERVICE_ACCOUNT_KEY=
GEMINI_API_KEY=
ENCRYPTION_KEY=
ADMIN_EMAILS=
DAILY_GENERATE_LIMIT=5
```

---

<a id="peta-jalan"></a>
## Peta Jalan

Selaras dengan tahapan pengembangan pada [`docs/PRD.md`](./docs/PRD.md):

- [x] Layout, sistem desain *Organic Intelligence*, dan pratinjau halaman statis
- [x] Autentikasi anonim pengguna & penyimpanan permanen Cloud Firestore
- [x] Form ide, template proyek, dan tanya-jawab klarifikasi AI
- [x] Generator PRD 10 bagian terstruktur
- [x] Editor per bagian, *regenerate* selektif, riwayat versi, dan ekspor `PRD.md`
- [x] Pemecah PRD menjadi urutan Task Prompt siap salin
- [x] Gateway AI backend multi-provider beserta pembatasan kuota harian
- [x] Dashboard Admin interaktif dengan urutan prioritas *fallback*, enkripsi key, & log pemakaian
- [x] Ekspor aturan proyek (`DESIGN.md`, `AGENTS.md`, `CLAUDE.md`) dan asisten chat multi-turn
- [ ] Dukungan tautan berbagi PRD publik (mode baca-saja) sesuai evaluasi kebutuhan lanjutan

---

<div align="center">

<p>© 2026 <strong>Promptin.Aja</strong> · <a href="#top">Kembali ke atas</a></p>

</div>
