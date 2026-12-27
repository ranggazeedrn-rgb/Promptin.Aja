# TECH_STACK.md: Tech Stack Promptin.Aja

Dokumen ini menetapkan alat, struktur, dan konvensi proyek. Jangan menambah atau mengganti item di sini tanpa persetujuan.

## 1. Ringkasan

| Lapisan | Pilihan |
|---|---|
| Frontend | React + TypeScript |
| Styling | Tailwind CSS (+ shadcn/ui bila perlu) |
| Routing | React Router |
| State | React state + Context (atau Zustand bila perlu) |
| Auth | Firebase Anonymous Auth (pengguna), Google Sign-In (admin) |
| Database | Cloud Firestore |
| Backend | Server-side (Express atau Cloud Functions) |
| AI | Gemini (utama) + provider OpenAI-compatible (cadangan) |
| Secret | Secrets Manager + enkripsi untuk key di database |
| Hosting | Cloud Run |

> Versi pasti library mengikuti yang dibuat oleh AI Studio saat proyek diinisialisasi. Catat versinya di sini setelah proyek dibuat.

## 2. Frontend

- **React + TypeScript** dengan mode strict.
- **Tailwind CSS** untuk semua styling. Hindari CSS manual kecuali terpaksa.
- **shadcn/ui** untuk komponen dasar (dialog, tabs, toast, dropdown) bila dibutuhkan.
- **React Router** untuk navigasi antar halaman.
- Ikon: satu library ikon saja (misalnya lucide-react).
- Tampilan mengikuti `DESIGN.md` dan preview HTML.

## 3. Auth

- **Pengguna umum:** Firebase Anonymous Auth. Tidak ada form login. Anonim ID dipakai untuk riwayat dan kuota.
- **Admin:** Google Sign-In. Hanya akun admin yang terdaftar yang boleh membuka dashboard provider.
- Peran admin ditentukan di backend atau lewat custom claims, bukan di frontend.

## 4. Database (Firestore)

| Koleksi | Isi utama |
|---|---|
| `providers` | name, baseUrl, apiKeyEncrypted, model, priority, isActive, dailyLimit, cooldownUntil |
| `usageLogs` | providerId, statusCode, tokens, latencyMs, createdAt |
| `prds` | ownerAnonId, title, projectType, sections, currentVersion, createdAt, updatedAt |
| `prdVersions` | prdId, versionNumber, content, createdAt |
| `quotas` | ownerAnonId / ipHash, date, count |
| `templates` | name, projectType, questions, sectionTemplate |

Aturan akses:
- `prds` dan `prdVersions`: hanya pemilik (anonim ID yang sama).
- `quotas`: ditulis hanya oleh backend.
- `providers` dan `usageLogs`: hanya admin dan backend.

## 5. Backend

Tanggung jawab backend:
- Gateway AI: memanggil provider, fallback, cooldown.
- Pengecekan dan pencatatan kuota generate.
- Validasi input.
- Enkripsi dan dekripsi API key provider.
- Endpoint admin untuk mengelola provider.

Endpoint utama (contoh):
- `POST /api/clarify`: menghasilkan pertanyaan klarifikasi dari ide.
- `POST /api/prd/generate`: menghasilkan PRD dari ide dan jawaban.
- `POST /api/prd/regenerate-section`: membuat ulang satu bagian PRD.
- `POST /api/prd/tasks`: memecah PRD menjadi task prompt.
- `POST /api/export/agents`: menghasilkan `AGENTS.md` / `CLAUDE.md`.
- `GET/POST/PATCH/DELETE /api/admin/providers`: kelola provider (admin saja).
- `POST /api/admin/providers/:id/test`: tes koneksi provider.

## 6. AI Gateway

- Semua provider dipanggil lewat format **OpenAI-compatible Chat Completions** (ganti `baseUrl` dan `model` saja).
- Urutan: provider aktif berdasarkan `priority`, lewati yang sedang cooldown.
- Timeout per panggilan: sekitar 20 detik.
- Error 429, 5xx, atau timeout: set `cooldownUntil`, lanjut ke provider berikutnya.
- Semua gagal: kembalikan pesan "Server sedang sibuk, coba lagi sebentar."
- Output yang butuh struktur (misalnya daftar pertanyaan) diminta dalam **JSON** dan di-parse dengan aman.

## 7. Struktur Folder (usulan)

```
/
├── src/
│   ├── components/      # komponen UI reusable
│   ├── pages/           # Landing, BuatPRD, Klarifikasi, EditorPRD, TaskPrompt, Riwayat, Admin
│   ├── hooks/           # custom hooks
│   ├── services/        # pemanggilan API ke backend
│   ├── lib/             # util, konfigurasi Firebase
│   ├── types/           # tipe TypeScript
│   └── App.tsx
├── server/
│   ├── routes/          # endpoint API
│   ├── gateway/         # logika fallback provider AI
│   ├── middleware/      # auth, kuota, validasi
│   └── index.ts
├── firestore.rules
├── PRD.md
├── RULES.md
├── TECH_STACK.md
├── DESIGN.md
└── TASKS.md
```

## 8. Variabel Environment

Daftar nama saja, **tanpa nilai rahasia**:

- `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_AUTH_DOMAIN` (konfigurasi web Firebase, aman untuk frontend)
- `GEMINI_API_KEY` (server saja, simpan di Secrets Manager)
- `ENCRYPTION_KEY` (server saja, untuk mengenkripsi key provider; wajib di produksi)
- `IP_HASH_SALT` (server saja, salt acak untuk hash IP; wajib di produksi)
- `ADMIN_EMAILS` (daftar email admin, server saja)
- `DAILY_GENERATE_LIMIT` (nilai awal: 5)
- `GLOBAL_DAILY_AI_LIMIT` (batas harian AI global, disimpan atomik di Firestore)

## 9. Konvensi

- **Bahasa antarmuka:** Indonesia. Kode, nama variabel, dan komentar: Inggris.
- **Penamaan:** komponen `PascalCase`, fungsi dan variabel `camelCase`, file util `kebab-case`.
- **Tanggal:** simpan sebagai timestamp, tampilkan format Indonesia.
- **Penulisan brand:** **Promptin.Aja**.
- **Error:** pesan ramah untuk pengguna, detail teknis hanya di log server.

## 10. Yang Tidak Boleh Dilakukan

- Memanggil API AI langsung dari browser.
- Menyimpan API key di kode frontend atau repositori.
- Memakai `localStorage` sebagai satu-satunya penyimpanan data penting.
- Menambah framework atau library besar tanpa persetujuan.
- Mengganti stack (misalnya pindah framework) di tengah pengembangan.
