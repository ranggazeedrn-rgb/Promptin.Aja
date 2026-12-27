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
  <a href="#perbandingan">Mengapa Promptin.Aja</a> ·
  <a href="#alur-kerja">Alur Kerja</a> ·
  <a href="#fitur-utama">Fitur</a> ·
  <a href="#contoh-output">Contoh Output</a> ·
  <a href="#mcp-bridge">MCP</a> ·
  <a href="#arsitektur-keamanan">Arsitektur</a> ·
  <a href="#instalasi-lokal">Instalasi</a>
</p>

</div>

<p align="center">
  <img alt="Promptin.Aja — Hybrid AI Workspace" src="./docs/screenshots/hero-3d.jpg" width="100%">
</p>

<!--
  Opsional — Slot Demo Singkat 5–8 detik (GIF / WebP):
  <p align="center">
    <img src="./docs/screenshots/demo-flow.webp" alt="Demo alur Ide ke PRD dan Live Design Canvas" width="100%">
  </p>
-->

---

<a id="perbandingan"></a>
## Tanpa vs Dengan Promptin.Aja

| Tanpa Promptin.Aja | Dengan Promptin.Aja |
|---|---|
| Prompt mentah panjang dan mudah kehilangan arah di tengah sesi coding. | Ide dirangkum lewat 6 pertanyaan klarifikasi menjadi **PRD 10 bagian** dan urutan **Task Prompt**. |
| Spesifikasi visual ditulis ulang manual di setiap proyek dan tidak konsisten. | Ekspor `PRD.md`, `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md` terstruktur sesuai konteks produk. |
| Revisi antarmuka tercecer di chat tanpa acuan frame yang jelas. | Pratinjau multi-frame di **Live Design Canvas** (`#/desain/:prdId`) dengan antrean revisi per-frame atau global. |
| Menghubungkan agen AI ke konteks proyek berulang kali per folder. | **MCP Global Akun** (`pa_live_...`): cukup 1× setup untuk mengakses seluruh proyek milik akun. |

> [!NOTE]
> Pengunjung publik dapat langsung mencoba pembuatan PRD melalui **Firebase Anonymous Auth** tanpa registrasi awal. Login dengan **Google**, **GitHub**, atau **Email/Password** membuka bonus kuota harian (`+2 PRD/hari`) serta sinkronisasi **MCP Global & Live Design Canvas**.

---

<a id="alur-kerja"></a>
## Alur Kerja End-to-End

<a href="https://gitdiagram.com/ranggazeedrn-rgb/promptin.aja?utm_source=readme&utm_medium=badge">
  <img src="https://gitdiagram.com/diagram-badge.svg" alt="Architecture diagram" />
</a>


```mermaid
flowchart TD
    A["1. Ide Mentah / Chat Pomi"] --> B["2. Klarifikasi (6 Pertanyaan)"]
    B --> C["3. PRD 10 Bagian & Blueprint<br/>PRD · DESIGN · AGENTS · CLAUDE"]
    C --> D["4. Live Design Canvas<br/>#/desain/:prdId"]
    D <--> E["5. Agen MCP Eksternal<br/>OpenCode · Claude · Antigravity"]
    E --> F["6. Implementasi Terstruktur"]

    style A fill:#fcfbf9,stroke:#e5e5e5,color:#171717
    style B fill:#e0e7ff,stroke:#4338ca,color:#171717
    style C fill:#171717,stroke:#171717,color:#fcfbf9
    style D fill:#e0e7ff,stroke:#4338ca,color:#171717
    style E fill:#4338ca,stroke:#4338ca,color:#fcfbf9
    style F fill:#fcfbf9,stroke:#4338ca,color:#171717
```

---

<a id="pratinjau"></a>
## Pratinjau Antarmuka

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/screenshots/landing.png" alt="Landing Page Promptin.Aja" width="100%" /><br />
      <strong>Landing Page</strong><br />
      <sub>Tangkapan layar asli — pintu masuk editorial menuju studio PRD.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/screenshots/live-canvas.svg" alt="Ilustrasi preview Live Design Canvas" width="100%" /><br />
      <strong>Live Design Canvas (<code>#/desain/:prdId</code>)</strong><br />
      <sub>Ilustrasi preview multi-frame &amp; antrean revisi (dapat ditimpa PNG asli).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/screenshots/chat-pomi.png" alt="Asisten Pomi (#/chat)" width="100%" /><br />
      <strong>Chat Pomi (<code>#/chat</code>)</strong><br />
      <sub>Tangkapan layar asli — diskusi multi-turn &amp; 5 peran asisten.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/screenshots/admin-panel.png" alt="Gerbang Autentikasi Panel Admin (#/admin)" width="100%" /><br />
      <strong>Panel Admin (<code>#/admin</code>)</strong><br />
      <sub>Tangkapan layar asli — gerbang Google Admin tanpa data rahasia.</sub>
    </td>
  </tr>
</table>

<sub>Catatan: <code>landing.png</code>, <code>chat-pomi.png</code>, dan <code>admin-panel.png</code> diambil langsung dari build lokal via headless Chromium (<code>1280×720</code>). <code>live-canvas.svg</code> adalah ilustrasi preview statis karena rute <code>#/desain/:prdId</code> belum terhubung pada router aktif saat tangkapan layar dibuat, dan dapat ditimpa dengan <code>live-canvas.png</code> kapan saja.</sub>

---

<a id="fitur-utama"></a>
## Fitur Utama

### Mode Hybrid: *Simple* & *Developer*
Beralih kapan saja melalui `WorkspaceModeSwitcher`:
- **Simple Mode** — menyederhanakan tampilan ke alur *Ide → PRD → `DESIGN.md` → Task Prompt* tanpa istilah teknis.
- **Developer Mode** — membuka *Tech Stack Picker*, dokumen teknis lengkap, *Live Design Canvas*, dan konfigurasi *Harness Bridge (MCP)*.

Tersedia **18 preset** dalam **4 kategori** (`src/lib/tech-stack-presets.ts`) ditambah opsi **kustom (`custom`)**:

| Kategori | Jml | Preset |
|---|---:|---|
| **Web & SaaS** | 9 | `firebase-serverless`, `fullstack-modern`, `nextjs-saas`, `laravel-crud`, `supabase-starter`, `t3-typesafe-saas`, `nuxt-vue-web`, `sveltekit-lightweight`, `astro-content-site` |
| **Backend & API** | 4 | `hono-bun-edge`, `nestjs-enterprise`, `go-gin-microservice`, `django-fullstack` |
| **Mobile & Desktop** | 3 | `mobile-cross-platform`, `expo-react-native`, `tauri-rust-desktop` |
| **AI & Data** | 2 | `python-fastapi`, `ai-rag-pgvector` |

### Kemampuan Inti
- **Generator PRD 2 Batch Paralel**: 4 template awal (*Web CRUD*, *Mobile App*, *Landing Page*, *Chatbot AI*), 6 pertanyaan klarifikasi terarah, lalu generasi 10 bagian secara paralel (`Promise.all` bagian 1–5 dan 6–10) agar cepat dan tahan *timeout* pada provider gratis.
- **Editor PRD & Task Prompt**: Sunting Markdown, *regenerate* bagian tertentu tanpa mengubah bagian lain, kelola riwayat versi, serta pecah PRD menjadi urutan **Task Prompt** + *checklist* (`#/task-prompt`).
- **Asisten Pomi (`#/chat`)**: Percakapan *multi-turn* dengan 5 peran (*Konsultan PRD & Produk*, *Asisten Kilat*, *Arsitek Sistem & Penalaran*, *Desainer Alur Interaktif*, *Peran Kustom*), 4 mode berpikir (*Ringkas*, *Standar*, *Seimbang*, *Mendalam*), lampiran konteks PRD, dan aksi **`Jadikan PRD`**.
- **Paket & Kuota (`#/harga`)**: 3 kartu paket dengan kalkulator estimasi kuota tersinkron ke server. Tamu (anonim) mendapat kuota dasar (`DAILY_GENERATE_LIMIT`, default `5 PRD/hari`), sedangkan pengguna terlogin mendapat bonus **`+2 PRD/hari`** (`server/middleware/quota.ts`).
- **Live Design Canvas (`#/desain/:prdId`)**: Multi-frame preview (`desktop`, `mobile`, `tablet`, `component`, `custom`; maks. 30 frame/PRD, 150 KB HTML/frame, 700 KB total), *revert* versi frame, sinkronisasi *real-time* Firestore `onSnapshot` dengan *REST fallback*, dan antrean `canvasFeedback` (maks. 50 item/PRD, 1.500 karakter/pesan).
- **Panel Admin (`#/admin`)**: Manajemen *multi-provider*, uji koneksi, *fallback* otomatis, *cooldown*, pengaturan kuota, serta komponen modular di `src/components/admin/` (*overview & alert provider*, *manajemen pengguna & kuota*, *analitik MCP*, *detail & saran perbaikan log*, *feature flags*, dan *audit trail* admin).

### Output Blueprint & Ekspor Manual Terkontrol

| File | Sumber / Perilaku di Dialog Ekspor |
|---|---|
| `PRD.md` | Deterministik langsung dari dokumen PRD aktif (tanpa memanggil AI). |
| `DESIGN.md` | Dibangun via tombol eksplisit setelah memilih preset gaya atau arahan visual manual. |
| `AGENTS.md` | Dibangun via tombol eksplisit berisi aturan kerja & batasan agen AI coding. |
| `CLAUDE.md` | Dibangun via tombol eksplisit untuk panduan eksekusi Claude Code. |

> [!TIP]
> Tab `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md` **tidak** melakukan *auto-generate* saat modal dibuka atau berpindah tab. Hasil tersimpan selama sesi dialog sehingga Anda dapat berpindah tab tanpa konsumsi AI tambahan.

---

<a id="contoh-output"></a>
## Contoh Struktur Output Asli

Potongan berikut mengikuti format dan heading aktual dari generator di `src/lib/export-builders.ts` dan `src/lib/project-data.ts`.

<details>
<summary><strong>Lihat contoh struktur <code>PRD.md</code> &amp; <code>Task Prompt</code></strong></summary>

```markdown
# Nama Proyek Anda

> Jenis proyek: Web CRUD · Versi: 1 · Diperbarui: 25 Des 2026
> Dibuat dengan Promptin.Aja.

## 1. Ringkasan dan tujuan
### Ide awal
"Aplikasi pencatat inventaris toko dengan peringatan stok menipis."
### Fokus versi pertama
Menyelesaikan alur inti pencatatan barang, pembaruan stok, dan laporan ringkas.

## 2. Masalah yang diselesaikan
## 3. User persona
## 4. Daftar fitur
### Must (wajib)
- Autentikasi pengguna dan pencatatan stok masuk/keluar.
### Should (sebaiknya)
### Could (bisa nanti)
### Won't (tidak di versi ini)

## 5. Alur pengguna
## 6. Kebutuhan teknis dan tech stack
## 7. Struktur data
## 8. Kebutuhan non-fungsional
## 9. Out of scope
## 10. Asumsi dan risiko
```

Contoh format satu item **Task Prompt**:

```text
[FONDASI] Siapkan fondasi proyek
Tugas: siapkan fondasi proyek untuk "Nama Proyek Anda".

Lingkup:
- Buat proyek baru dengan stack yang disarankan PRD.
- Siapkan struktur folder dasar, konfigurasi lingkungan, dan skrip menjalankan aplikasi.

Batasan:
- Jangan membuat fitur produk apa pun di task ini.
- Jangan mengarang kredensial layanan; gunakan variabel lingkungan.

Kriteria selesai:
- Aplikasi dapat dijalankan secara lokal dan halaman awal tampil tanpa error di konsol.
```

</details>

<details>
<summary><strong>Lihat contoh struktur <code>DESIGN.md</code> &amp; <code>AGENTS.md</code></strong></summary>

```markdown
# DESIGN.md · Nama Proyek Anda

> Panduan sistem desain antarmuka untuk **Nama Proyek Anda** (Web CRUD, PRD versi 1).
> Preset gaya: **Editorial Modern** · Dibuat dengan Promptin.Aja.

## 1. Ringkasan Gaya & Prinsip Visual
## 2. Palet Warna
| Peran | Hex | Aturan Pemakaian |
|---|---|---|
| Latar utama | `#FCFBF9` | Latar kanvas halaman di seluruh aplikasi |
| Teks utama | `#171717` | Judul, isi utama, dan label penting |
| Aksen utama | `#4338CA` | Tombol aksi primer, tab aktif, indikator fokus |

## 3. Tipografi
## 4. Tata Letak, Grid & Responsif
## 5. Komponen Inti & State UI
## 6. Motion, Aksesibilitas & Larangan Desain
```

```markdown
# AGENTS.md

Panduan kerja untuk AI coding tools berdasarkan PRD **Nama Proyek Anda** (Web CRUD, versi 1).

## Aturan wajib
- Baca ringkasan dan batas ruang lingkup di dokumen ini sebelum mengubah kode.
- Kerjakan satu task kecil dalam satu waktu. Jangan mencampur beberapa tahap dalam satu perubahan besar.
- Jangan menambah fitur di luar daftar Must, Should, Could, dan ketentuan Out of scope tanpa persetujuan.
- Jika kebutuhan ambigu, tanyakan dulu alih-alih menebak.

## Ringkasan produk
## Daftar fitur
## Alur pengguna
## Kebutuhan teknis
## Batas ruang lingkup
## Asumsi dan risiko
```

</details>

---

<a id="mcp-bridge"></a>
## MCP Global Akun (Harness Bridge)

Remote MCP server berbasis **JSON-RPC 2.0 (Streamable HTTP)** (protokol `2024-11-05`, serverInfo `promptin-aja-bridge` v`1.0.0`) agar agen AI eksternal dapat membaca blueprint dan mendorong pratinjau UI langsung ke *Live Design Canvas*.

- **Endpoint**: `https://promptinaja.my.id/api/bridge/mcp`
- **Cakupan Token**: `scope: "account"` (1× setup global untuk semua proyek) dan kompatibel mundur dengan `scope: "project"` (maks. 20 token/akun, prefix `pa_live_`).
- **Agen yang Didukung** (`src/lib/mcp-setup.ts`): **OpenCode**, **Claude Code**, **Antigravity** (`agy`/IDE), **Hermes Agent**, **Cursor**, **Windsurf**, **Cline / Roo Code**, **Codex CLI**, **Gemini CLI**, dan klien Streamable HTTP generik.

### Konfigurasi Cepat MCP (1-Klik Copy)

Untuk **Cursor**, **Antigravity**, **Windsurf**, **Cline**, **Codex**, atau **Gemini CLI** (gabungkan ke bawah key `mcpServers` tanpa menghapus server lain):

```json
{
  "mcpServers": {
    "promptin-aja": {
      "url": "https://promptinaja.my.id/api/bridge/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

> [!TIP]
> Pengguna **Claude Code** dapat memasang lewat 1 baris CLI:
> `claude mcp add --scope user --transport http promptin-aja https://promptinaja.my.id/api/bridge/mcp --header "Authorization: Bearer <YOUR_TOKEN>"`
>
> Pengguna **OpenCode** perlu meletakkan konfigurasi langsung di bawah key `"mcp"` (bukan `"mcp.servers"`) dengan `"type": "remote"`, `"enabled": true`, dan `"oauth": false`.

### Daftar Tool MCP (`server/lib/bridge-store.ts`)

| Tool | Akses | Parameter Wajib | Fungsi |
|---|---|---|---|
| `list_projects` | Baca | — | Daftar seluruh proyek PRD milik akun beserta `frameCount`. |
| `get_project` | Baca | `prdId` | Mengambil `PRD.md`, `DESIGN.md`, metadata, dan frame aktif. |
| `get_project_blueprint` | Baca | `prdId` | Alias `get_project` untuk mengambil blueprint proyek lengkap. |
| `list_frames` | Baca | `prdId` | Daftar frame *Live Design Canvas* pada satu proyek. |
| `list_canvas_feedback` | Baca | `prdId` | Membaca antrean revisi (`pending`/`open`/`resolved`/`all`). |
| `push_canvas_frame` | Tulis | `prdId`, `frameId`, `html` | Menambah atau memperbarui 1 frame UI/UX HTML (maks. 150 KB). |
| `delete_canvas_frame` | Tulis | `prdId`, `frameId` | Menghapus 1 frame UI/UX secara permanen dari kanvas. |
| `resolve_canvas_feedback` | Tulis | `prdId`, `feedbackId` | Menandai status revisi (`resolved`/`pending`) beserta `resolvedBy`. |
| `update_design_md` | Tulis | `prdId`, `designMarkdown` | Memperbarui `DESIGN.md` proyek (maks. 100 KB). |

---

<a id="arsitektur-keamanan"></a>
## Arsitektur, Keamanan & Peta Proyek

### Ringkasan Stack

| Lapisan | Teknologi |
|---|---|
| **Frontend** | React 19, Vite 8, TypeScript 7, Tailwind CSS 4, React Router 7, `lucide-react` |
| **Backend** | Express 5, TypeScript (`tsx` di dev, `dist-server/` di produksi), `@google/genai` + gateway *OpenAI-compatible* |
| **Auth & Database** | Firebase Auth 13, Cloud Firestore (`firebase-admin` 14 di server, *default deny-all* di `firestore.rules`) |
| **Deploy** | Vercel (`vercel.json` rewrite `/api/*` → `/api/index.js` CommonJS & proxy `/__/auth/*`) |

### Rute Utama Aplikasi

| Rute | Halaman |
|---|---|
| `/` · `/cara-kerja` · `/harga` · `/template` · `/faq` | Halaman publik, panduan, kalkulator kuota, dan katalog template. |
| `/buat` · `/klarifikasi` · `/editor` · `/task-prompt` | Alur inti pembuatan PRD, penyuntingan 10 bagian, ekspor, dan task prompt. |
| `/riwayat` · `/chat` | Riwayat proyek perangkat dan Asisten Pomi *multi-turn*. |
| `/desain/:prdId` · `/admin` | *Live Design Canvas* (`DesignWorkspace.tsx`) dan konsol administrasi gateway AI. |

> [!IMPORTANT]
> **Keamanan Token, Env & Otorisasi**
> - **Jangan pernah** menaruh token `pa_live_...`, API key provider, atau *service account* Firebase di kode frontend, repository publik, maupun screenshot.
> - Token MCP hanya disimpan sebagai hash **SHA-256** dan diverifikasi menggunakan **`crypto.timingSafeEqual`**.
> - API key provider dienkripsi dengan **AES-256-GCM** (`server/lib/crypto.ts`) dan selalu di-mask (`...XXXX`) saat dikembalikan API.
> - Akses `#/admin` dan `/api/admin/*` wajib memenuhi `!isAnonymous`, `email_verified === true`, dan terdaftar di `ADMIN_EMAILS`.
> - `firestore.rules` menerapkan *default deny-all*: `prds` & `prdVersions` terisolasi per `ownerAnonId == request.auth.uid`, `templates` *read-only* publik, sementara `providers`, `usageLogs`, `quotas`, dan `settings` tertutup penuh dari klien.
> - Rate limit (`server/middleware/rate-limit.ts`): **12 req/menit per UID**, **20 req/menit per IP**, **2 konkuren per kunci**; indikator `GLOBAL_DAILY_AI_LIMIT` dipantau di panel admin.
> - Pertahankan `overrides.jwks-rsa.jose: "4.15.9"` di `package.json` untuk kompatibilitas runtime.

### Peta Struktur Proyek Ringkas

```text
├── api/                    # Entrypoint Vercel Serverless (api/index.js CommonJS)
├── docs/                   # Spesifikasi PRD.md, DESIGN.md, RULES.md, TECH_STACK.md
├── public/                 # Aset statis (font lokal, logo, agent-logos/)
├── server/
│   ├── gateway/            # Klien AI native/OpenAI-compatible, prompt & batch paralel
│   ├── lib/                # Bridge MCP store, enkripsi, Firebase Admin, analitik admin
│   ├── middleware/         # Auth Bearer, kuota (+2 login), rate limit, validasi
│   └── routes/             # Endpoint health, clarify, prd, export, chat, admin, bridge
├── src/
│   ├── components/         # UI workspace, dialog ekspor, HarnessBridge, admin/*, canvas/*
│   ├── hooks/              # State auth, PRD store, mode Hybrid, toast, slot AI
│   ├── lib/                # Tech stack presets, MCP setup, export builders, Firebase
│   └── pages/              # Halaman route (Landing, BuatPRD, ChatAI, Harga, DesignWorkspace, Admin)
├── tests/                  # Playwright E2E & unit test berbasis node:test
├── firestore.rules         # Aturan keamanan Cloud Firestore
└── vercel.json             # Rewrite API Vercel & proxy Firebase Auth
```

---

<a id="instalasi-lokal"></a>
## Instalasi Lokal, Environment Variables & Build/Test

### 1. Mulai Cepat di Lokal

```bash
npm install
cp .env.example .env
npm run dev
```

### 2. Daftar Environment Variables (Nama Saja)

| Variabel | Status | Fungsi |
|---|---|---|
| `FIREBASE_PROJECT_ID` | Wajib* | ID proyek Firebase (`server/config.ts`). |
| `FIREBASE_DATABASE_ID` | Opsional | ID database Firestore (default: `(default)`). |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Wajib (prod) | JSON / base64 *service account* Firebase Admin SDK. |
| `FIREBASE_API_KEY` | Opsional | Kunci Web API Firebase pada `.env.example`. |
| `FIREBASE_AUTH_DOMAIN` | Opsional | Domain autentikasi Firebase pada `.env.example`. |
| `GEMINI_API_KEY` | Wajib/Fallback | API key default provider Gemini bawaan. |
| `GEMINI_MODEL` | Opsional | Model default Gemini (default: `gemini-3.5-flash-lite`). |
| `ENCRYPTION_KEY` | Wajib (prod) | Kunci utama enkripsi `AES-256-GCM` API key provider. Server gagal start di produksi bila kosong. |
| `IP_HASH_SALT` | Wajib (prod) | Salt acak panjang untuk hash IP (rate limit & kuota). Server gagal start di produksi bila kosong. |
| `ADMIN_EMAILS` | Wajib (admin) | Daftar email admin terverifikasi (dipisah koma). |
| `DAILY_GENERATE_LIMIT` | Opsional | Batas dasar generate PRD/hari (default: `5`, rentang `1–100`). |
| `GLOBAL_DAILY_AI_LIMIT` | Opsional | Batas harian request AI global (disimpan atomik di Firestore; fallback memori hanya untuk dev lokal). |
| `ALLOW_LOCAL_PROVIDER_URL` | Opsional | Set `true` untuk mengizinkan URL provider lokal saat dev. |
| `PORT` / `NODE_ENV` | Opsional | Port lokal (`3000`) & mode runtime Node.js. `NODE_ENV=production` mengaktifkan validasi konfigurasi wajib. |
| `VERCEL` | Otomatis | Penanda runtime Vercel (`1`). Di produksi Firestore wajib aktif; fallback file `/tmp` ditolak. |
| `MIDTRANS_SERVER_KEY` / `MIDTRANS_CLIENT_KEY` | Disiapkan | Indikator kesiapan pembayaran Midtrans di panel admin. |
| `STRIPE_SECRET_KEY` | Disiapkan | Indikator kesiapan pembayaran Stripe di panel admin. |
| `XENDIT_SECRET_KEY` / `MAYAR_API_KEY` | Disiapkan | Indikator kesiapan pembayaran Xendit/Mayar di panel admin. |

<sub>*Dapat terbaca otomatis dari <code>firebase-applet-config.json</code> jika tersedia di root proyek.</sub>

### 3. Perintah Build, Lint & Test (`package.json`)

| Perintah | Fungsi Aktual |
|---|---|
| `npm run dev` | Server Express + Vite middleware (`tsx server/index.ts`). |
| `npm run build` | Build frontend & server (`vite build && tsc -p tsconfig.server.json`). |
| `npm run start` | Jalankan bundle produksi (`NODE_ENV=production node dist-server/index.js`). |
| `npm run lint` | ESLint `firestore.rules` + `tsc --noEmit` frontend & server. |
| `npm test` | Pengujian E2E Playwright (`playwright test`). |

Unit test `node:test` (18 file di `tests/`, `server/gateway/slots.test.ts`, dan `src/lib/*.test.ts`) dijalankan via `tsx`:

```bash
npx tsx --test tests/bridge.test.ts tests/mcp-setup.test.ts tests/server-prd-batches.test.ts tests/security-fixes.test.ts
```

---

<a id="peta-jalan"></a>
## Peta Jalan & Lisensi

**Tersedia saat ini:**
- [x] Alur *Ide → 6 Klarifikasi → PRD 10 Bagian* dengan generasi 2 batch paralel.
- [x] Mode Hybrid (*Simple* & *Developer*) dengan **18 preset** Tech Stack + opsi kustom.
- [x] Asisten Pomi (`#/chat`) dengan 5 peran, 4 mode berpikir, dan aksi `Jadikan PRD`.
- [x] Ekspor manual terkontrol: `PRD.md`, `DESIGN.md`, `AGENTS.md`, dan `CLAUDE.md`.
- [x] Halaman Paket & Kuota (`#/harga`) dengan bonus `+2 PRD/hari` untuk akun terlogin.
- [x] *Live Design Canvas* (`#/desain/:prdId`), `canvasFeedback`, dan MCP Global Akun (`pa_live_...`, 9 tool).
- [x] Konsol Admin multi-provider, analitik MCP, *feature flags*, dan *audit trail*.

**Rencana berikutnya:**
- [ ] Mengunggah banner `docs/screenshots/hero-3d.jpg`, demo WebP 5–8 detik opsional, dan mengganti `live-canvas.svg` dengan tangkapan layar PNG asli.
- [ ] Aktivasi penuh alur *checkout* & *webhook* langganan (Midtrans / Stripe / Xendit / Mayar).
- [ ] Perluasan cakupan E2E Playwright untuk alur *Live Design Canvas* dan MCP Bridge.

**Lisensi:** Repository ini berstatus `private: true` di `package.json` dan belum menyertakan file `LICENSE` publik. Seluruh hak cipta kode dan merek **Promptin.Aja** dimiliki oleh pemilik repository.

<p align="right"><a href="#top">↑ Kembali ke atas</a></p>
