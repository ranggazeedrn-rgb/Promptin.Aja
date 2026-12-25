# DESIGN.md: Desain Promptin.Aja

Sistem desain: **Organic Intelligence**. Gaya editorial-tech dengan tipografi kontras tinggi, micro-interaction yang halus, dan layout "wave" yang organik. Brand ditulis **Promptin.Aja**.

> Bagian 1-9 adalah spesifikasi desain asli. Bagian 10 adalah pemetaan ke halaman Promptin.Aja. Ikuti keduanya, dan jangan menyimpang dari aturan MUST dan MUST-NOT.

---

## 1. Ringkasan Gaya

**Premium Fluidity.** Elegansi serif Newsreader dipadukan dengan keterbacaan Instrument Sans untuk seluruh UI serta presisi teknis IBM Plex Mono khusus kode, isi prompt, nama file, dan kuota. Palet dasar krem hangat dan hitam netral pekat, dengan aksen indigo. Semua gerakan memakai satu easing khas.

## 2. Palet Warna

| Peran | Nilai |
|---|---|
| Background utama (Cream) | `#fcfbf9` |
| Background gelap (Charcoal) | `#171717` |
| Aksen (Indigo) | `#4338ca` |
| Aksen sekunder (mesh) | Indigo-200 opasitas 50%, Purple-200 opasitas 40% |
| Border / garis | `#e5e5e5` |
| Latar kartu lembut | `#e0e7ff` |

## 3. Tipografi

| Peran | Font | Aturan |
|---|---|---|
| Heading / Display & Logo | **Newsreader** (serif) | Bobot 400 dan 500, normal & italic. Untuk `h1`, judul display, dan logo teks `Promptin.Aja`. |
| Body & Seluruh UI | **Instrument Sans** | Bobot 400, 500, 600, 700. Untuk teks isi, navigasi, menu mobile, tombol, tab, card, form, modal, dan chat. |
| Monospace Khusus | **IBM Plex Mono** | Bobot 400 dan 500. Khusus blok kode, isi prompt, nama file, dan angka kuota. Tracking `0.04em–0.08em`. |

## 4. Motion dan Animasi

- **Easing wajib:** `cubic-bezier(0.22, 1, 0.36, 1)` (Premium Ease).
- **Reveal saat scroll:** dari `translateY(40px)` + `opacity: 0` ke `translateY(0)` + `opacity: 1`, durasi 1000ms.
- **Background mesh:** drift rotasi/skala linear tak berujung selama 30 detik.
- **Tombol pulse:** `scale(1.02)` dengan bayangan blur indigo 20px, siklus 3 detik.

## 5. Efek Visual

- **Header:** `mix-blend-difference` agar tetap terbaca di atas latar berbeda.
- **Hover kartu:** `scale(1.02)`, `translateY(-16px)`, bayangan lembut `indigo-500/10`.

## 6. Layout dan Struktur

Layout berbasis section yang bergantian antara kontainer hero luas dan grid terstruktur, dihubungkan oleh elemen kurva "wave".

### Header
- Fixed di atas, tinggi sekitar 80px, teks `mix-blend-difference`.
- Kiri: logo **Promptin.Aja** dalam serif italic.
- Tengah: link monospace dengan garis bawah 1px yang melebar saat hover.
- Kanan: CTA berbentuk pill dengan indikator status (titik hijau berkedip) dan teks status.

### Hero
- Tinggi minimal 100vh.
- Background mesh gradient blur (Indigo/Purple) yang bergerak pelan.
- Tipografi serif besar di tengah dengan leading `0.85`.
- Bagian bawah berisi **Wave Container**: div selebar 120% dengan `border-radius: 50% 50% 0 0`, berwarna sama dengan section berikutnya (`#fcfbf9`).
- Tombol aksi utama berada di puncak kurva.

### Grid kartu
- 2 kolom, tata letak vertikal berselang-seling (staggered).
- Kartu rasio 4:3, sudut membulat 1rem, latar lembut dengan orb warna blur di tengah.
- Hover: kartu naik dan membesar, muncul pill "Lihat" di kanan bawah.
- Di bawah kartu: judul serif dan label kategori monospace, dipisah garis 1px yang "tergambar" saat scroll.

### Accordion
- Dua kolom: kiri header sticky (judul serif + link ber-panah), kanan accordion vertikal.
- Judul item serif besar, berubah dari `neutral-400` ke hitam saat hover.
- Konten terbuka dengan transisi halus, tag monospace dalam kurung siku, contoh `[Dynamic Components]`.

### Footer
- Section gelap `#171717` dengan radius kurva atas 5rem.
- Cahaya radial indigo tipis dari tengah atas.
- Kutipan serif besar, lalu grid 3 kolom (lokasi, kontak, sosial).
- Hak cipta monospace minimalis di paling bawah.

## 7. Komponen Khusus

### Wave Transition
```css
.wave-container {
  position: absolute;
  bottom: 0;
  width: 100%;
  height: 25vh;
  overflow: hidden;
}
.wave-curve {
  width: 120%;
  height: 200%;
  background: #fcfbf9;
  border-radius: 50% 50% 0 0;
  transform: translate(-10%, 20%);
}
```
Tombol aksi diletakkan di tengah-atas kurva.

### Intelligent Card Hover
- Kontainer: `overflow: hidden`, `border-radius` 2xl.
- Saat hover: background dalam `scale(1.1)`, kontainer `translateY(-1rem)`.
- Action Pill (latar putih, teks hitam, monospace kapital tebal) bertransisi dari `opacity: 0; translateY(1rem)` ke `opacity: 1; translateY(0)` selama 500ms dengan Premium Ease.

## 8. Aturan Wajib (MUST)

- Header memakai `mix-blend-difference`.
- Kata penekanan di heading dan logo memakai **Newsreader italic** (400/500).
- Label UI, navigasi, tombol, tab, card, form, dan modal memakai **Instrument Sans** dengan letter-spacing nyaman di HP (`0.04em` hingga `0.08em`), dan hindari `letter-spacing: 0.3em`.
- Semua transisi memakai `cubic-bezier(0.22, 1, 0.36, 1)`.

## 9. Larangan (MUST-NOT)

- Jangan memakai box-shadow keras. Gunakan blur berwarna yang lembut atau border 1px.
- Jangan memakai easing standar (`ease`, `ease-in-out`, `linear` untuk transisi UI). Linear hanya untuk drift background mesh.

---

## 10. Pemetaan ke Halaman Promptin.Aja

Spesifikasi asli berorientasi landing page. Untuk halaman aplikasi, terapkan prinsip yang sama (palet, font, easing, aturan MUST/MUST-NOT) dengan penyesuaian berikut.

### Landing
- **Hero:** judul serif besar dengan kata penekanan italic, contoh: "Tulis ide, jadi *PRD*." Tombol di puncak wave: "Mulai Promptin".
- **Indikator header:** titik hijau berkedip dengan teks "Provider AI Aktif" (bisa diambil dari status gateway).
- **Grid kartu:** dipakai untuk **template per jenis proyek** (Web CRUD, Mobile App, Landing Page, Chatbot). Pill hover berbunyi "Pakai Template".
- **Accordion:** dipakai untuk **cara kerja** dan **FAQ**. Tag monospace contoh: `[TANYA JAWAB]`, `[EXPORT]`, `[TASK PROMPT]`.
- **Footer:** kutipan serif besar, tagline "Tulis ide, jadi PRD. Promptin aja.", dan tautan kontak/sosial.

### Buat PRD dan Klarifikasi
- Latar `#fcfbf9`, fokus pada satu input atau satu pertanyaan per layar.
- Judul langkah dalam serif, label langkah dalam monospace (contoh: `LANGKAH 02 / 04`).
- Input dengan border 1px `#e5e5e5`, fokus berwarna indigo. Tanpa bayangan keras.
- Transisi antar pertanyaan memakai reveal 40px dengan Premium Ease.

### Editor PRD
- Setiap bagian PRD adalah blok dengan judul serif dan garis 1px yang tergambar saat scroll.
- Aksi per bagian ("Regenerate", "Edit") berupa pill monospace kecil.
- Isi dokumen memakai Instrument Sans, mudah dibaca. Sidebar versi memakai label ringkas Instrument Sans.
- Tombol export (`PRD.md`, `AGENTS.md`, `CLAUDE.md`) berupa pill indigo dengan efek pulse halus.

### Task Prompt
- Daftar prompt sebagai kartu berurutan dengan nomor monospace besar.
- Tombol "Salin" berupa pill. Setelah ditekan, berubah singkat menjadi "Tersalin".

### Riwayat
- Daftar atau grid kartu 4:3 dengan efek hover kartu. Pill hover: "Buka".

### Admin: Provider AI
- Halaman fungsional, **lebih tenang**: kurangi animasi dekoratif, pertahankan palet dan tipografi.
- Daftar provider berupa baris dengan garis pemisah 1px, label status monospace (`AKTIF`, `COOLDOWN`, `HABIS`).
- Urutan prioritas bisa diatur dengan drag-and-drop.
- API key selalu disamarkan.
- Footer gelap tidak wajib di halaman admin.

### State umum
- **Loading:** skeleton atau titik berkedip bergaya indigo, dengan teks monospace "MEMPROSES".
- **Kosong dan error:** teks serif italic yang ramah, plus aksi jelas. Jangan menampilkan error teknis mentah.
- **Kuota habis:** pesan ramah dengan info kapan kuota direset.

### Responsif
- HP: grid 2 kolom menjadi 1 kolom, header menyusut dengan menu ringkas.
- Ukuran hero 11vw-14vw dibatasi agar tidak terlalu besar di layar sangat lebar.
- Wave container tetap dipertahankan di semua ukuran layar.

### Aksesibilitas
- Hormati `prefers-reduced-motion`: matikan reveal, drift mesh, dan pulse.
- Pastikan kontras teks cukup, terutama label monospace kecil.
- Semua elemen interaktif dapat diakses dengan keyboard dan punya state fokus yang jelas.
