<a id="top"></a>

<div align="center">

<h1><em>Promptin.Aja</em></h1>

<p><strong>Tulis ide, jadi PRD. Promptin aja.</strong></p>

<p>
  <strong>Hybrid AI Workspace</strong> berbahasa Indonesia (<em>Simple Mode</em> &amp; <em>Developer Mode</em>) yang mengubah ide mentah menjadi dokumen PRD 10 bagian, blueprint siap pakai, dan pratinjau UI langsung untuk alur kerja <em>vibe coding</em>.
</p>

<p>
  <a href="https://promptinaja.my.id">
    <img src="https://img.shields.io/badge/Live_Demo-promptinaja.my.id-4338ca?style=flat-square" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/React_19-Vite_8-171717?style=flat-square" alt="React 19 & Vite 8" />
  <img src="https://img.shields.io/badge/TypeScript_7-Tailwind_4-171717?style=flat-square" alt="TypeScript & Tailwind" />
  <img src="https://img.shields.io/badge/Express_5-Firebase_13-171717?style=flat-square" alt="Express & Firebase" />
</p>
<p>
  <a href="#mcp-bridge">
    <img src="https://img.shields.io/badge/MCP_Ready-JSON--RPC_2.0-4338ca?style=flat-square" alt="MCP Ready" />
  </a>
  <a href="#instalasi-lokal">
    <img src="https://img.shields.io/badge/Tests-Playwright_%7C_node%3Atest-171717?style=flat-square" alt="Tests" />
  </a>
  <a href="./docs/PRD.md">
    <img src="https://img.shields.io/badge/Docs-PRD_%C2%B7_DESIGN_%C2%B7_RULES-171717?style=flat-square" alt="Docs" />
  </a>
</p>

<p>
  <a href="#alur-kerja">Alur Kerja</a> ·
  <a href="#fitur-utama">Fitur Utama</a> ·
  <a href="#mcp-bridge">MCP Bridge</a> ·
  <a href="#arsitektur-keamanan">Arsitektur &amp; Keamanan</a> ·
  <a href="#instalasi-lokal">Instalasi</a> ·
  <a href="#peta-jalan">Peta Jalan</a>
</p>

</div>

<!--
  Slot Screenshot (ganti path saat aset gambar sudah diunggah ke repository):
  - Hero Workspace      : ![Hero Promptin.Aja](./docs/screenshots/hero.png)
  - Live Design Canvas  : ![Live Design Canvas](./docs/screenshots/live-canvas.png)
  - Chat Pomi (#/chat)  : ![Asisten Pomi](./docs/screenshots/chat-pomi.png)
  - Panel Admin         : ![Panel Admin](./docs/screenshots/admin-panel.png)
-->

---

<a id="alur-kerja"></a>
## Alur Kerja End-to-End

```mermaid
flowchart LR
    A["Ide Mentah / Chat Pomi"] --> B["Klarifikasi Terarah"]
    B --> C["PRD 10 Bagian & Blueprint<br/>(PRD.md, DESIGN.md, AGENTS.md, CLAUDE.md)"]
    C --> D["Live Design Canvas<br/>(#/desain/:prdId)"]
    D <--> E["Agen MCP Eksternal<br/>(OpenCode, Claude Code, Antigravity, dll.)"]
    E --> F["Implementasi Terstruktur"]

    style A fill:#fcfbf9,stroke:#e5e5e5,color:#171717
    style B fill:#e0e7ff,stroke:#4338ca,color:#171717
    style C fill:#171717,stroke:#171717,color:#fcfbf9
    style D fill:#e0e7ff,stroke:#4338ca,color:#171717
    style E fill:#4338ca,stroke:#4338ca,color:#fcfbf9
    style F fill:#fcfbf9,stroke:#4338ca,color:#171717
```

---

<a id="fitur-utama"></a>
## Fitur Utama

### 1. Mode Hybrid: *Simple* & *Developer*
Beralih tampilan kapan saja melalui `WorkspaceModeSwitcher` sesuai tingkat kenyamanan teknis Anda:
- **Simple Mode** — menyederhanakan alur ke *Ide → PRD → `DESIGN.md` → Task Prompt* tanpa istilah teknis yang membebani.
- **Developer Mode** — membuka pemilih *Tech Stack*, dokumen teknis lengkap, *Live Design Canvas*, dan konfigurasi *Harness Bridge (MCP)*.

Pemilih *Tech Stack* (`src/lib/tech-stack-presets.ts`) menyediakan **18 preset** dalam **4 kategori** ditambah opsi **kustom (`custom`)**:

| Kategori | Jumlah | Preset yang Tersedia |
|---|---:|---|
| **Web & SaaS** | 9 | `firebase-serverless`, `fullstack-modern`, `nextjs-saas`, `laravel-crud`, `supabase-starter`, `t3-typesafe-saas`, `nuxt-vue-web`, `sveltekit-lightweight`, `astro-content-site` |
| **Backend & API** | 4 | `hono-bun-edge`, `nestjs-enterprise`, `go-gin-microservice`, `django-fullstack` |
| **Mobile & Desktop** | 3 | `mobile-cross-platform`, `expo-react-native`, `tauri-rust-desktop` |
| **AI & Data** | 2 | `python-fastapi`, `ai-rag-pgvector` |

### 2. Generator PRD Paralel & Klarifikasi
- **4 template awal**: *Web CRUD*, *Mobile App*, *Landing Page*, dan *Chatbot AI*.
- **6 pertanyaan klarifikasi** yang disusun AI berdasarkan ide Anda; pertanyaan dapat dilewati tanpa memutus alur.
- **Generasi 2 batch paralel** (`Promise.all` di server untuk bagian 1–5 dan 6–10) agar lebih cepat dan tahan *timeout* pada provider gratis.
- **Editor PRD 10 bagian** dengan pratinjau Markdown, *regenerate* per bagian, dan riwayat versi otomatis.
- **Task Prompt & Checklist** (`#/task-prompt`) untuk memecah PRD menjadi instruksi eksekusi bertahap.

### 3. Asisten Pomi (`#/chat`)
- Diskusi *multi-turn* yang dapat dilampirkan ke konteks PRD aktif dan dikonversi langsung menjadi proyek baru lewat aksi **`Jadikan PRD`**.
- **5 peran asisten**: *Konsultan PRD & Produk*, *Asisten Kilat*, *Arsitek Sistem & Penalaran*, *Desainer Alur Interaktif*, dan *Peran Kustom*.
- **4 tingkat mode berpikir**: *Mode Ringkas*, *Mode Standar*, *Mode Seimbang*, dan *Mode Mendalam*.

### 4. Output Blueprint & Ekspor Manual Terkontrol
Panel ekspor di `#/editor` menghasilkan **4 file dokumentasi**:

| File | Sumber / Perilaku |
|---|---|
| `PRD.md` | Dibangun deterministik langsung dari dokumen PRD aktif (tanpa memanggil AI). |
| `DESIGN.md` | Disusun via tombol eksplisit setelah memilih preset gaya atau mengisi arahan visual manual. |
| `AGENTS.md` | Disusun via tombol eksplisit untuk panduan kerja dan batasan agen AI coding. |
| `CLAUDE.md` | Disusun via tombol eksplisit untuk konteks eksekusi Claude Code. |

> [!TIP]
> Tab `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md` tidak menjalankan *auto-generate* saat dialog dibuka atau saat berpindah tab. Hasil disimpan selama sesi dialog sehingga Anda dapat berpindah tab tanpa memanggil AI berulang kali.

### 5. Live Design Canvas (`#/desain/:prdId`)
- Kanvas interaktif *multi-frame* (`desktop`, `mobile`, `tablet`, `component`, `custom`) dengan batas aman hingga **30 frame/PRD**, **150 KB HTML/frame**, dan total gabungan **700 KB**.
- Mendukung kontrol *zoom/pan*, *revert* ke versi frame sebelumnya, dan ekspor/salin HTML frame.
- Sinkronisasi *real-time* melalui Firestore `onSnapshot` dengan *REST fallback* otomatis.
- Antrean revisi (`canvasFeedback`, maks. **50 catatan/PRD**, **1.500 karakter/pesan**) yang dapat ditujukan ke satu frame tertentu maupun keseluruhan proyek.

### 6. Paket & Kuota (`#/harga`)
- Halaman 3 kartu paket lengkap dengan kalkulator estimasi kuota harian yang tersinkron dengan pengaturan server (`baseLimit`).
- **Tamu (Anonim)** menggunakan kuota dasar harian (`DAILY_GENERATE_LIMIT`, default `5 PRD/hari`).
- **Pengguna Terlogin** (`google.com`, `github.com`, atau `password`) mendapatkan bonus otomatis **`+2 PRD/hari`** yang dihitung di backend (`server/middleware/quota.ts`).

### 7. Panel Admin (`#/admin`)
- Kelola prioritas provider AI *multi-provider*, uji koneksi, *fallback* otomatis, dan masa *cooldown* saat terjadi limit/error.
- Ringkasan kesehatan provider, log penggunaan AI, serta pengaturan kuota harian global.
- Komponen modular di `src/components/admin/` mencakup ringkasan & peringatan provider (`AdminOverviewTab`), manajemen pengguna & kuota (`AdminUsersTab`), analitik panggilan tool MCP (`AdminMcpTab`), detail error & saran perbaikan log (`AdminLogsTab`), serta *feature flags* (`enableGeneratePrd`, `enableLiveCanvas`, `enableChatPomi`, `enableSignup`) dan *audit trail* admin (`AdminSystemTab`).

---

<a id="mcp-bridge"></a>
## MCP Global Akun (Harness Bridge)

Promptin.Aja menyediakan remote MCP server berbasis **JSON-RPC 2.0 (Streamable HTTP)** agar agen AI eksternal dapat membaca blueprint proyek dan mengirim pratinjau UI langsung ke *Live Design Canvas*.

- **Endpoint MCP**: `https://promptinaja.my.id/api/bridge/mcp`
- **Versi Protokol**: `2024-11-05` (`promptin-aja-bridge` v`1.0.0`)
- **Format Token**: `Bearer pa_live_...` — cukup **1× setup global** (`scope: "account"`) untuk mengakses seluruh proyek milik akun (tetap mendukung `scope: "project"` *legacy*, maks. **20 token/akun**).
- **Agen yang Didukung** (`src/lib/mcp-setup.ts`): **OpenCode**, **Claude Code**, **Antigravity** (`agy` / IDE), **Hermes Agent**, **Cursor**, **Windsurf**, **Cline / Roo Code**, **Codex CLI**, **Gemini CLI**, serta konfigurasi generik Streamable HTTP.

### Daftar Tool MCP (`server/lib/bridge-store.ts`)

| Tool | Akses | Parameter Wajib | Fungsi |
|---|---|---|---|
| `list_projects` | Baca | — | Menampilkan daftar proyek PRD milik akun beserta `frameCount`. |
| `get_project` | Baca | `prdId` | Mengambil `PRD.md`, `DESIGN.md`, metadata, dan daftar frame aktif. |
| `get_project_blueprint` | Baca | `prdId` | Alias `get_project` untuk mengambil blueprint lengkap proyek. |
| `list_frames` | Baca | `prdId` | Mengambil seluruh frame *Live Design Canvas* pada proyek tertentu. |
| `list_canvas_feedback` | Baca | `prdId` | Membaca antrean catatan revisi (`pending`/`open`/`resolved`/`all`). |
| `push_canvas_frame` | Tulis | `prdId`, `frameId`, `html` | Menambah atau memperbarui 1 frame UI/UX HTML (maks. 150 KB). |
| `delete_canvas_frame` | Tulis | `prdId`, `frameId` | Menghapus 1 frame UI/UX secara permanen dari kanvas. |
| `resolve_canvas_feedback` | Tulis | `prdId`, `feedbackId` | Menandai status catatan revisi (`resolved`/`pending`) beserta `resolvedBy`. |
| `update_design_md` | Tulis | `prdId`, `designMarkdown` | Memperbarui isi `DESIGN.md` proyek (maks. 100 KB). |

---

<a id="arsitektur-keamanan"></a>
## Arsitektur, Keamanan & Tech Stack

### Ringkasan Stack (`package.json`)

| Lapisan | Teknologi |
|---|---|
| **Frontend** | React 19, Vite 8, TypeScript 7, Tailwind CSS 4, React Router 7, `lucide-react` |
| **Backend** | Express 5, TypeScript (`tsx` di dev, `dist-server/` di produksi), `@google/genai` + gateway *OpenAI-compatible* |
| **Auth & Database** | Firebase Auth 13, Cloud Firestore (`firebase-admin` 14 di server, *default deny-all* di `firestore.rules`) |
| **Deploy** | Vercel (`vercel.json` rewrite `/api/*` → `/api/index.js` CommonJS & proxy `/__/auth/*`) |
| **Override Keamanan** | `overrides.jwks-rsa.jose: "4.15.9"` (dipertahankan untuk kompatibilitas runtime) |

### Rute Utama Aplikasi

| Rute | Halaman |
|---|---|
| `/` · `/cara-kerja` · `/harga` · `/template` · `/faq` | Halaman publik, panduan, kalkulator kuota, dan katalog template. |
| `/buat` · `/klarifikasi` · `/editor` · `/task-prompt` | Alur inti pembuatan PRD, penyuntingan 10 bagian, ekspor, dan task prompt. |
| `/riwayat` · `/chat` | Riwayat proyek perangkat dan Asisten Pomi *multi-turn*. |
| `/desain/:prdId` | Workspace *Live Design Canvas* (file `src/pages/DesignWorkspace.tsx`). |
| `/admin` | Konsol administrasi AI gateway, kuota, log, dan analitik. |

> [!NOTE]
> **Keamanan & Perlindungan Data**
> - **Autentikasi Berlapis**: Pengunjung langsung mendapat sesi **Firebase Anonymous Auth**; login **Google**, **GitHub**, atau **Email/Password** membuka bonus kuota `+2 PRD/hari` dan fitur sinkronisasi MCP.
> - **Otorisasi Admin Ketat**: Akses `#/admin` dan `/api/admin/*` hanya diizinkan bila `!isAnonymous`, `email_verified === true`, dan email terdaftar pada `ADMIN_EMAILS`.
> - **Token MCP Aman**: Token `pa_live_...` tidak pernah disimpan sebagai teks polos—hanya hash **SHA-256** yang disimpan dan diverifikasi dengan **`crypto.timingSafeEqual`**.
> - **Enkripsi Kunci Provider**: API key provider dienkripsi menggunakan **AES-256-GCM** (`server/lib/crypto.ts`) dan selalu di-mask (`...XXXX`) pada respons API.
> - **Firestore Rules**: Default *deny-all* pada seluruh koleksi (`firestore.rules`); dokumen `prds` & `prdVersions` terisolasi per `ownerAnonId == request.auth.uid`, `templates` bersifat *read-only* publik, sedangkan `providers`, `usageLogs`, `quotas`, dan `settings` tertutup penuh dari klien.
> - **Rate Limit & Guard**: Middleware `server/middleware/rate-limit.ts` membatasi **12 req/menit per UID**, **20 req/menit per IP**, dan **2 permintaan konkuren per kunci** (batas pelacakan 5.000 kunci). Status konfigurasi `GLOBAL_DAILY_AI_LIMIT` dipantau melalui indikator sistem di server.

### Struktur Folder Ringkas

```text
├── api/index.js            # Entrypoint Vercel Serverless (CommonJS)
├── docs/                   # PRD.md, DESIGN.md, RULES.md, TECH_STACK.md
├── public/                 # Aset statis (font lokal, logo, agent-logos/)
├── server/
│   ├── config.ts           # Konfigurasi & validasi env vars
│   ├── gateway/            # Klien AI native/OpenAI-compatible, prompt & batch paralel
│   ├── lib/                # bridge-store, crypto, firebase-auth, admin-analytics, store
│   ├── middleware/         # auth, quota, rate-limit, validate
│   └── routes/             # health, clarify, prd, export, chat, admin, bridge
├── src/
│   ├── components/         # UI workspace, dialog ekspor, HarnessBridge, admin/*, canvas/*
│   ├── hooks/              # useAuth, usePrdStore, useWorkspaceMode, useToast, useAiSlot
│   ├── lib/                # tech-stack-presets, mcp-setup, export-builders, chat-modes, firebase
│   └── pages/              # Landing, BuatPRD, Klarifikasi, EditorPRD, ChatAI, Harga, DesignWorkspace, Admin
├── tests/                  # Playwright E2E & unit test node:test
├── firestore.rules         # Aturan keamanan Cloud Firestore
└── vercel.json             # Konfigurasi rewrite Vercel & auth proxy
```

---

<a id="instalasi-lokal"></a>
## Instalasi Lokal, Environment Variables & Build/Test

### 1. Menjalankan di Lokal

```bash
# 1. Pasang dependensi
npm install

# 2. Salin template environment variable lalu isi nilainya secara lokal
cp .env.example .env

# 3. Jalankan server pengembangan (Frontend + API pada port 3000)
npm run dev
```

### 2. Daftar Environment Variables

Salin dari `.env.example` dan **jangan pernah melakukan commit** file `.env` atau menyisipkan nilai rahasia ke kode publik.

| Variabel | Status | Fungsi Singkat |
|---|---|---|
| `FIREBASE_PROJECT_ID` | Wajib* | ID proyek Firebase (`server/config.ts`). |
| `FIREBASE_DATABASE_ID` | Opsional | ID database Firestore (default: `(default)`). |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Wajib (prod) | JSON / base64 *service account* Firebase Admin SDK. |
| `FIREBASE_API_KEY` | Opsional | Kunci Web API Firebase pada template `.env.example`. |
| `FIREBASE_AUTH_DOMAIN` | Opsional | Domain autentikasi Firebase pada template `.env.example`. |
| `GEMINI_API_KEY` | Wajib/Fallback | API key default untuk provider Gemini bawaan. |
| `GEMINI_MODEL` | Opsional | Model default Gemini (default: `gemini-3.5-flash-lite`). |
| `ENCRYPTION_KEY` | Wajib (prod) | Kunci utama enkripsi `AES-256-GCM` & salt hash IP. |
| `ADMIN_EMAILS` | Wajib (admin) | Daftar email admin terverifikasi (dipisah koma). |
| `DAILY_GENERATE_LIMIT` | Opsional | Batas dasar generate PRD per hari (default: `5`, rentang `1–100`). |
| `GLOBAL_DAILY_AI_LIMIT` | Opsional | Dipantau di indikator batas AI global harian (`admin-analytics.ts`). |
| `ALLOW_LOCAL_PROVIDER_URL` | Opsional | Set `true` untuk mengizinkan URL provider lokal saat dev. |
| `PORT` | Opsional | Port server lokal (default: `3000`). |
| `NODE_ENV` | Opsional | Mode runtime (`development` / `production`). |
| `VERCEL` | Otomatis | Penanda environment Vercel (`1`) untuk path store `/tmp`. |
| `MIDTRANS_SERVER_KEY` / `MIDTRANS_CLIENT_KEY` | Disiapkan | Indikator kesiapan integrasi pembayaran Midtrans di panel admin. |
| `STRIPE_SECRET_KEY` | Disiapkan | Indikator kesiapan integrasi pembayaran Stripe di panel admin. |
| `XENDIT_SECRET_KEY` / `MAYAR_API_KEY` | Disiapkan | Indikator kesiapan integrasi pembayaran Xendit/Mayar di panel admin. |

*\*Dapat otomatis terbaca dari `firebase-applet-config.json` jika tersedia di root.*

### 3. Perintah Build, Lint & Test

| Perintah | Fungsi Aktual (`package.json`) |
|---|---|
| `npm run dev` | Menjalankan server Express + Vite middleware (`tsx server/index.ts`). |
| `npm run build` | Membangun bundle frontend dan server (`vite build && tsc -p tsconfig.server.json`). |
| `npm run start` | Menjalankan hasil build produksi (`NODE_ENV=production node dist-server/index.js`). |
| `npm run lint` | Menjalankan ESLint `firestore.rules` serta `tsc --noEmit` untuk frontend & server. |
| `npm test` | Menjalankan pengujian E2E dengan Playwright (`playwright test`). |

Unit test berbasis `node:test` (18 file di `tests/`, `server/gateway/slots.test.ts`, dan `src/lib/*.test.ts`) dapat dijalankan langsung menggunakan `tsx`:

```bash
npx tsx --test tests/bridge.test.ts tests/mcp-setup.test.ts tests/server-prd-batches.test.ts
```

---

<a id="peta-jalan"></a>
## Peta Jalan & Lisensi

### Status Fitur
- [x] Alur *Ide → 6 Pertanyaan Klarifikasi → PRD 10 Bagian* dengan generasi 2 batch paralel.
- [x] Mode Hybrid (*Simple* & *Developer*) dengan **18 preset** Tech Stack + opsi kustom.
- [x] Asisten Pomi (`#/chat`) dengan 5 peran, mode berpikir, lampiran konteks PRD, dan aksi `Jadikan PRD`.
- [x] Ekspor manual terkontrol untuk `PRD.md`, `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md`.
- [x] Halaman Paket & Kuota (`#/harga`) + bonus `+2 PRD/hari` di server untuk akun terlogin.
- [x] *Live Design Canvas* (`#/desain/:prdId`), antrean revisi `canvasFeedback`, dan MCP server `pa_live_...` (9 tool).
- [x] Konsol Admin gateway AI, komponen analitik MCP, *feature flags*, dan *audit trail*.

### Rencana Selanjutnya
- [ ] Aktivasi penuh alur *checkout* & *webhook* langganan (Midtrans / Stripe / Xendit / Mayar).
- [ ] Menambahkan tangkapan layar aktual produk ke slot dokumentasi di atas.
- [ ] Penambahan cakupan pengujian E2E Playwright untuk alur *Live Design Canvas* dan MCP Bridge.

### Lisensi
Repository ini berstatus `private: true` di `package.json` dan saat ini belum menyertakan file `LICENSE` publik. Seluruh hak cipta kode dan merek **Promptin.Aja** dimiliki oleh pemilik repository.

<p align="right"><a href="#top">↑ Kembali ke atas</a></p>
