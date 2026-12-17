# RULES.md: Aturan untuk AI Coding Agent

Proyek: **Promptin.Aja**. Baca file ini sebelum mengerjakan tugas apa pun. Acuan utama: `PRD.md`, `TECH_STACK.md`, `DESIGN.md`, `TASKS.md`.

## 1. Cara Kerja

- Kerjakan **satu tugas per prompt**, sesuai urutan di `TASKS.md`.
- Jangan menambah fitur di luar `PRD.md`. Patuhi bagian **Out of Scope**.
- Jika tugas ambigu atau bertentangan dengan PRD, **bertanya dulu**, jangan menebak.
- Jangan mengerjakan tugas berikutnya sebelum diminta.

## 2. Batas Perubahan

- Ubah hanya file yang relevan dengan tugas saat ini.
- Jangan menghapus, memindahkan, atau menulis ulang file lain tanpa izin.
- Jangan refactor besar yang tidak diminta.
- Jangan mengubah struktur folder tanpa persetujuan.

## 3. Keamanan (Wajib)

- API key dan semua panggilan ke provider AI **hanya di backend**.
- Frontend hanya memanggil endpoint milik kita sendiri.
- Jangan menulis API key, token, atau secret di kode, komentar, atau log.
- Key provider disimpan terenkripsi. Dashboard hanya menampilkan versi yang disamarkan (contoh: `...abcd`).
- Validasi semua input di backend (panjang teks, tipe data, jumlah permintaan).
- Terapkan batas generate per anonim ID dan per IP di backend, bukan hanya di frontend.
- Buat **Firestore Security Rules** untuk setiap koleksi baru, lalu periksa ulang:
  - Pengguna anonim hanya boleh membaca dan menulis data miliknya sendiri.
  - Koleksi `providers` dan `usageLogs` hanya boleh diakses admin.

## 4. Library dan Dependensi

- Gunakan hanya library di `TECH_STACK.md`.
- Jangan mengganti atau menambah library tanpa bertanya dan menjelaskan alasannya.
- Jangan memakai library yang tidak terawat atau terlalu berat untuk fungsi kecil.

## 5. Desain dan UI

- Ikuti `DESIGN.md` dan preview HTML. **Jangan mengubah tampilan** saat mengonversi ke React.
- Tulis nama dengan benar: **Promptin.Aja**.
- Antarmuka berbahasa Indonesia.
- Semua halaman harus responsif (HP dan desktop).
- Selalu sediakan state **loading**, **error**, dan **kosong**.

## 6. Kualitas Kode

- TypeScript ketat, hindari `any`.
- Komponen kecil, reusable, dan satu tanggung jawab.
- Penamaan konsisten (komponen `PascalCase`, fungsi dan variabel `camelCase`).
- Pisahkan logika (services/hooks) dari tampilan (components).
- Tangani error dengan pesan yang jelas ke pengguna, tanpa membocorkan detail teknis atau key.
- Jangan menyimpan data penting hanya di `localStorage`.

## 7. Aturan Khusus AI Gateway

- Semua provider dipanggil lewat format **OpenAI-compatible** dalam satu fungsi.
- Saat error 429, 5xx, atau timeout, tandai cooldown dan lanjut ke provider berikutnya.
- Catat setiap panggilan (provider, status, token, latensi) di `usageLogs`.
- Jika semua provider gagal, tampilkan pesan ramah ke pengguna, bukan error mentah.

## 8. Setelah Menyelesaikan Tugas

Selalu berikan ringkasan berisi:

1. Daftar file yang dibuat atau diubah.
2. Cara menguji hasilnya.
3. Hal yang belum dikerjakan atau butuh keputusan.

## 9. Larangan Umum

- Jangan mengarang data, endpoint, atau fitur yang tidak ada di PRD.
- Jangan menonaktifkan aturan keamanan demi mempercepat pengembangan.
- Jangan mengabaikan error atau warning tanpa menjelaskannya.
