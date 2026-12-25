import type {
  DesignStylePreset,
  ExportDocument,
  ExportKind,
  PrdDocument,
  PrdSection,
  PrdSectionId,
  ProjectTypeConfig,
  ProjectTypeId,
  TaskPromptItem
} from '../types';
import {
  buildAgentsDesignFirstGateSummary,
  buildDesignFirstGateBlock
} from './design-first-gate';
import { formatDateTime, truncate } from './formatters';
import { PROJECT_TYPES, SAMPLE_ANSWERS, SAMPLE_IDEA, SECTION_DEFS } from './project-data';

const PITCH: Record<ProjectTypeId, string> = {
  'web-crud':
    'membantu pengguna mencatat, mencari, dan memahami data penting tanpa langkah manual yang berulang.',
  'mobile-app':
    'membantu pengguna menyelesaikan tugas singkat langsung dari ponsel, bahkan saat koneksi tidak stabil.',
  'landing-page':
    'menjelaskan satu penawaran dengan jelas dan mengarahkan pengunjung ke satu tindakan utama.',
  chatbot:
    'menjawab pertanyaan berulang secara konsisten dan mengarahkan pengguna ke langkah berikutnya yang tepat.'
};

const FLOW_NOTES: Record<ProjectTypeId, string[]> = {
  'web-crud': [
    'Setiap form wajib menampilkan pesan kesalahan di dekat kolom yang bermasalah.',
    'Daftar data harus punya keadaan kosong yang menjelaskan cara menambah data pertama.',
    'Aksi hapus tidak boleh langsung menghilangkan data tanpa konfirmasi.'
  ],
  'mobile-app': [
    'Alur utama harus bisa diselesaikan satu tangan dengan target sentuh minimal 44px.',
    'Simpan otomatis setiap perubahan dan tampilkan penanda bila data belum tersinkron.',
    'Saat offline, tampilkan pemberitahuan singkat dan jangan memblokir penggunaan data yang sudah ada.'
  ],
  'landing-page': [
    'Satu halaman hanya memiliki satu tindakan utama yang menonjol.',
    'Pesan di hero harus konsisten dengan janji iklan atau tautan yang membawa pengunjung.',
    'Form harus tetap dapat diisi dengan keyboard dan pesan sukses harus menjelaskan langkah berikutnya.'
  ],
  chatbot: [
    'Bot harus mengakui ketidaktahuan dan menawarkan eskalasi alih-alih mengarang jawaban.',
    'Indikator memproses harus terlihat selama jawaban disusun atau dialirkan.',
    'Pengguna harus bisa memulai percakapan baru dan menyalin jawaban yang berguna.'
  ]
};

const TECH_NOTES: Record<ProjectTypeId, string[]> = {
  'web-crud': [
    'Validasi aturan akses di server atau aturan keamanan database, bukan hanya di tampilan.',
    'Pisahkan logika data dari komponen tampilan agar mudah diuji.',
    'Gunakan indeks database pada kolom yang sering difilter, seperti pemilik dan status.'
  ],
  'mobile-app': [
    'Gunakan satu basis kode untuk iOS dan Android dan uji di perangkat kelas menengah sejak awal.',
    'Token dan data sensitif disimpan di penyimpanan aman perangkat, bukan di penyimpanan biasa.',
    'Batasi animasi berat dan ukuran gambar agar layar awal tetap responsif.'
  ],
  'landing-page': [
    'Render konten utama sebagai HTML statis atau server-side agar cepat tampil.',
    'Muat skrip analitik secara async setelah konten utama tampil.',
    'Simpan tujuan form di satu endpoint dengan rate limit dan validasi server.'
  ],
  chatbot: [
    'API key provider hanya berada di backend dan tidak pernah dikirim ke frontend.',
    'Batasi panjang input, jumlah pesan per hari, dan panjang jawaban untuk menjaga biaya.',
    'Catat status, latensi, dan jumlah token tanpa menyimpan data pribadi pengguna.'
  ]
};

const DATA_RULES: Record<ProjectTypeId, string[]> = {
  'web-crud': [
    'Setiap records wajib memiliki pemilik dan stempel waktu pembuatan serta pembaruan.',
    'Status records dibatasi pada daftar nilai yang disepakati agar filter dan ringkasan konsisten.',
    'activityLogs hanya mencatat aktor, aksi, dan waktu, tanpa menyalin data sensitif.'
  ],
  'mobile-app': [
    'Setiap item menyimpan status sinkronisasi lokal dan waktu perubahan terakhir.',
    'Pengingat lokal terhubung ke satu item dan dapat dinonaktifkan tanpa menghapus item.',
    'Perubahan yang belum tersinkron tidak boleh dihapus saat pengguna keluar dari akun.'
  ],
  'landing-page': [
    'Data leads hanya berisi kontak yang dikirim secara sadar lewat form dan tidak ditampilkan di halaman publik.',
    'Sumber lead dicatat dari parameter kampanye yang tersedia agar asal pengunjung dapat dievaluasi.',
    'Konten halaman sebaiknya berada di berkas atau repositori yang bisa ditinjau pemilik produk.'
  ],
  chatbot: [
    'Log percakapan memakai identitas anonim dan tidak boleh menyimpan data sensitif yang dimasukkan pengguna.',
    'Setiap jawaban menyimpan daftar rujukan potongan pengetahuan yang dipakai.',
    'Kuota dicatat per identitas anonim per tanggal agar pembatasan dapat ditegakkan di server.'
  ]
};

const SCOPE_GUARD = [
  'Jika sebuah permintaan tidak mendukung alur utama atau tidak ada di daftar Must, tunda dulu. Tambahkan hanya setelah versi pertama berjalan dan dievaluasi.',
  'Setiap fitur baru harus melewati pertanyaan: apakah ini wajib untuk alur utama? Jika tidak, masukkan ke daftar tunggu versi berikutnya.'
];

const FOCUS_LINES = [
  'Selesaikan alur inti terlebih dahulu, pastikan data tersimpan dengan benar, lalu rapikan tampilan setelah alur terbukti berjalan.',
  'Batasi rilis pertama pada fitur Must, ukur keberhasilan dari alur utama, dan tunda fitur Should atau Could sampai versi berikutnya.'
];

const IMPACT_LINES = [
  'Waktu habis untuk pekerjaan berulang, sementara keputusan diambil dari data yang belum tentu akurat.',
  'Pengguna mengerjakan lebih banyak langkah manual dan kesulitan memercayai hasil akhirnya.'
];

const STACK_SHORT: Record<ProjectTypeId, string> = {
  'web-crud':
    'React, TypeScript, Vite, Tailwind CSS, serta backend Express atau Cloud Functions dengan Firestore atau Postgres',
  'mobile-app':
    'React Native, Expo, TypeScript, penyimpanan lokal SQLite atau AsyncStorage, serta backend API ringan',
  'landing-page':
    'Astro atau Next.js, TypeScript, Tailwind CSS, dan endpoint form di Vercel atau Cloud Run',
  chatbot:
    'Next.js atau React, TypeScript, Tailwind CSS, gateway AI di Express atau Cloud Functions, dan Postgres atau Firestore'
};

interface TaskTemplate {
  title: string;
  tag: string;
  body: string;
  subtasks: string[];
}

const TYPE_TASKS: Record<ProjectTypeId, TaskTemplate[]> = {
  'web-crud': [
    {
      title: 'Siapkan model data dan penyimpanan',
      tag: '[DATA]',
      subtasks: [
        'Definisikan skema users, records, dan activityLogs di lapisan data',
        'Siapkan helper CRUD server-side dengan validasi field wajib',
        'Uji operasi simpan, baca, ubah, dan hapus data uji lokal'
      ],
      body:
        'Buat lapisan data untuk proyek ini.\n\nLingkup:\n- Buat model users, records, dan activityLogs sesuai bagian Struktur data di PRD.\n- Siapkan akses database hanya dari backend. Jangan menaruh kredensial database di kode frontend.\n- Buat fungsi dasar untuk membuat, membaca, mengubah, dan menghapus records serta mencatat perubahan ke activityLogs.\n- Tambahkan data uji hanya bila diperlukan untuk pengujian lokal, lalu beri cara menghapusnya.\n\nBatasan:\n- Jangan membuat antarmuka produk di task ini.\n- Validasi field wajib di lapisan data: judul, status, dan pemilik records.\n\nKriteria selesai:\n- Operasi CRUD dasar berhasil diuji dari sisi backend atau skrip uji.\n- Input yang tidak valid ditolak dengan pesan yang jelas.'
    },
    {
      title: 'Bangun autentikasi dan pembatasan akses',
      tag: '[AKSES]',
      subtasks: [
        'Hubungkan alur daftar, masuk, keluar, dan proteksi rute dasbor',
        'Terapkan pemeriksaan kepemilikan data (ownerUid) di endpoint server',
        'Tambahkan state loading dan pesan error saat autentikasi gagal'
      ],
      body:
        'Tambahkan akun dan batas akses untuk proyek ini.\n\nLingkup:\n- Buat alur daftar, masuk, dan keluar dengan penyedia autentikasi yang dipilih di PRD.\n- Lindungi halaman dasbor dan endpoint data agar hanya bisa diakses pengguna yang sudah masuk.\n- Pastikan setiap records terikat pada pemiliknya dan pengguna tidak bisa membaca atau mengubah data milik orang lain.\n- Tampilkan keadaan memuat dan pesan error yang jelas saat proses autentikasi gagal.\n\nBatasan:\n- Jangan menyimpan kata sandi atau token di kode sumber.\n- Jangan membuka data provider atau log pemakaian untuk pengguna umum.\n\nKriteria selesai:\n- Pengguna tanpa sesi diarahkan ke halaman masuk.\n- Permintaan data tanpa izin ditolak oleh server.'
    },
    {
      title: 'Bangun alur CRUD utama',
      tag: '[ALUR]',
      subtasks: [
        'Buat halaman ringkasan metrik dan daftar records dengan pencarian serta filter',
        'Buat form tambah dan edit data dengan validasi dan kunci submit ganda',
        'Tambahkan dialog konfirmasi hapus dan sinkronkan ulang daftar otomatis'
      ],
      body:
        'Bangun alur utama aplikasi dari awal sampai akhir.\n\nLingkup:\n- Buat beranda berisi ringkasan jumlah data dan daftar records terbaru.\n- Buat form tambah dan ubah data dengan validasi yang jelas serta tombol simpan yang mencegah kiriman ganda.\n- Buat aksi hapus dengan konfirmasi.\n- Tambahkan pencarian, filter status atau tanggal, dan pengurutan pada daftar data.\n- Setelah data berubah, perbarui daftar dan ringkasan tanpa perlu memuat ulang halaman secara manual.\n\nBatasan:\n- Fokus hanya pada fitur Must di PRD. Jangan menambah ekspor, impor, atau papan kanban di task ini.\n\nKriteria selesai:\n- Pengguna dapat menambah, mencari, mengubah, dan menghapus data melalui alur utama tanpa langkah buntu.'
    }
  ],
  'mobile-app': [
    {
      title: 'Siapkan penyimpanan lokal dan antrean sinkronisasi',
      tag: '[DATA]',
      subtasks: [
        'Buat model lokal users, items, dan reminders di penyimpanan perangkat',
        'Implementasikan antrean perubahan lokal (synced, pending, conflict)',
        'Pastikan data tetap terbaca saat aplikasi dibuka ulang tanpa koneksi'
      ],
      body:
        'Buat lapisan data lokal untuk aplikasi ponsel ini.\n\nLingkup:\n- Buat model lokal users, items, dan reminders sesuai bagian Struktur data di PRD.\n- Simpan data di penyimpanan perangkat dan pastikan data yang sudah ada tetap terbaca saat offline.\n- Buat antrean perubahan lokal dengan status sinkronisasi untuk items, misalnya synced, pending, atau conflict.\n- Tambahkan data uji hanya untuk pengujian lokal dan jangan memakai data pribadi nyata.\n\nBatasan:\n- Jangan membangun backend atau layar utama di task ini.\n- Jangan mengandalkan koneksi internet untuk membaca data yang sudah tersimpan.\n\nKriteria selesai:\n- Data tetap tampil setelah aplikasi ditutup dan dibuka kembali tanpa koneksi.\n- Perubahan lokal tercatat di antrean dengan status yang benar.'
    },
    {
      title: 'Bangun autentikasi dan sinkronisasi akun',
      tag: '[AKSES]',
      subtasks: [
        'Buat layar masuk/daftar dan simpan token di penyimpanan aman perangkat',
        'Hubungkan antrean lokal ke endpoint sinkronisasi saat koneksi kembali',
        'Tangani konflik perubahan terbaru dan tampilkan status online/offline'
      ],
      body:
        'Tambahkan akun dan sinkronisasi data untuk aplikasi ponsel ini.\n\nLingkup:\n- Buat layar daftar, masuk, dan keluar. Simpan token di penyimpanan aman perangkat, bukan di penyimpanan biasa.\n- Hubungkan antrean lokal ke endpoint sinkronisasi. Kirim perubahan saat online lalu perbarui status setiap item.\n- Tangani konflik secara sederhana: perubahan dengan waktu terbaru yang tersimpan dipakai, dan beri penanda bila item perlu ditinjau pengguna.\n- Tampilkan status online atau offline serta pesan error yang jelas.\n\nBatasan:\n- Jangan menaruh rahasia server di aplikasi.\n- Jangan menghapus data lokal yang belum tersinkron saat pengguna keluar.\n\nKriteria selesai:\n- Perubahan yang dibuat saat offline tersinkron setelah koneksi kembali.\n- Pengguna tanpa sesi diarahkan ke layar masuk sebelum mengakses data akun.'
    },
    {
      title: 'Bangun alur utama di ponsel',
      tag: '[ALUR]',
      subtasks: [
        'Buat layar awal satu tangan dengan tombol aksi utama minimal 48px',
        'Selesaikan alur buat, detail, ubah status, dan hapus dalam <= 4 ketukan',
        'Tambahkan auto-save dan pengingat lokal opsional untuk remindAt'
      ],
      body:
        'Bangun alur utama aplikasi dari layar awal sampai tugas selesai.\n\nLingkup:\n- Buat layar awal yang menampilkan tugas utama dan tombol aksi utama berukuran besar.\n- Buat alur item dari membuat, melihat detail, mengubah status, sampai menghapus. Kasus umum harus selesai dalam maksimal empat ketukan.\n- Simpan setiap perubahan otomatis dan tampilkan penanda status sinkronisasi.\n- Tambahkan pengingat lokal opsional untuk item yang memiliki remindAt.\n- Pastikan alur nyaman dipakai satu tangan dan tetap berfungsi saat offline.\n\nBatasan:\n- Jangan mengerjakan widget, mode gelap, atau berbagi ringkasan di task ini.\n\nKriteria selesai:\n- Pengguna dapat menyelesaikan tugas utama dari layar awal sampai hasil tersimpan, baik saat online maupun offline.'
    }
  ],
  'landing-page': [
    {
      title: 'Siapkan struktur konten dan data lead',
      tag: '[KONTEN]',
      subtasks: [
        'Susun teks hero, manfaat, bukti terverifikasi, dan FAQ dari PRD',
        'Buat model data leads dan endpoint penerimaan form di backend',
        'Definisikan aturan validasi field form tanpa klaim palsu'
      ],
      body:
        'Siapkan fondasi konten dan data untuk halaman kampanye ini.\n\nLingkup:\n- Susun konten halaman dari PRD: hero berisi headline, penjelasan singkat, dan satu CTA; manfaat; bukti yang tersedia; FAQ; serta form.\n- Buat model leads berisi name, contact, message, source, dan createdAt, lalu siapkan endpoint penerimaan form.\n- Jangan mengarang testimoni, jumlah pelanggan, atau klaim tanpa sumber. Jika bukti belum tersedia, siapkan tempat kosong yang jelas untuk diisi pemilik produk.\n- Definisikan aturan validasi field form.\n\nBatasan:\n- Jangan membuat dasbor akun, blog, atau keranjang belanja.\n\nKriteria selesai:\n- Setiap bagian halaman memiliki konten yang bisa ditelusuri sumbernya.\n- Endpoint form siap menerima dan memvalidasi data lead.'
    },
    {
      title: 'Bangun form tindakan utama',
      tag: '[FORM]',
      subtasks: [
        'Buat form singkat dengan label nyata dan atribut autocomplete',
        'Tambahkan validasi klien & server beserta rate limit endpoint',
        'Tampilkan state mengirim, sukses, dan error di dekat kolom'
      ],
      body:
        'Bangun form untuk satu tindakan utama halaman ini.\n\nLingkup:\n- Buat form singkat sesuai CTA dengan label nyata, atribut autocomplete, dan pesan bantuan yang jelas.\n- Validasi input di klien dan server. Tolak kiriman kosong atau tidak valid dengan pesan di dekat kolom.\n- Cegah kiriman ganda, lindungi endpoint dengan rate limit sederhana, dan jangan menampilkan data kontak di halaman publik.\n- Tampilkan keadaan mengirim, sukses, dan gagal. Pada keadaan sukses, jelaskan langkah berikutnya tanpa menjanjikan respons instan bila belum ada.\n\nBatasan:\n- Jangan menambah langkah pembayaran atau keranjang belanja.\n- Jangan menampilkan nomor kontak pribadi pengunjung di halaman.\n\nKriteria selesai:\n- Form berhasil mengirim data ke endpoint dan data tersimpan.\n- Pengguna melihat konfirmasi yang jelas setelah pengiriman berhasil.'
    },
    {
      title: 'Bangun hero, manfaat, bukti, dan FAQ',
      tag: '[HALAMAN]',
      subtasks: [
        'Implementasikan hero dengan headline utama dan satu CTA menuju form',
        'Tampilkan 3 manfaat konkret, bagian bukti, dan accordion FAQ',
        'Optimalkan pemuatan font/aset agar cepat di koneksi 4G dan mobile'
      ],
      body:
        'Bangun tampilan utama halaman kampanye ini.\n\nLingkup:\n- Buat bagian hero dengan headline utama dari PRD, penjelasan singkat, dan satu tombol CTA yang mengarah ke form.\n- Tampilkan tiga manfaat utama secara konkret, lalu bagian bukti yang hanya memuat informasi terverifikasi.\n- Buat FAQ untuk keberatan utama calon pengguna dan navigasi yang tidak bersaing dengan CTA.\n- Optimalkan gambar dan font agar konten hero tampil cepat pada koneksi 4G.\n\nBatasan:\n- Jangan menambah carousel berat, pop-up otomatis, atau beberapa CTA yang bersaing.\n- Jangan menulis testimoni atau angka yang tidak punya sumber.\n\nKriteria selesai:\n- Halaman dapat dipahami dalam beberapa detik pertama.\n- CTA mudah ditemukan di ponsel dan desktop, dan tidak ada klaim tanpa sumber.'
    }
  ],
  chatbot: [
    {
      title: 'Siapkan basis pengetahuan dan log percakapan',
      tag: '[PENGETAHUAN]',
      subtasks: [
        'Kumpulkan FAQ terverifikasi ke sumber pengetahuan terstruktur',
        'Buat fungsi pencarian potongan relevan + penanda tidak ditemukan',
        'Siapkan model conversations, messages, feedback, dan quotas'
      ],
      body:
        'Siapkan sumber pengetahuan dan lapisan data untuk chatbot ini.\n\nLingkup:\n- Kumpulkan pertanyaan umum yang sudah diverifikasi pemilik produk ke berkas Markdown atau tabel FAQ. Jangan mengisi pengetahuan dengan asumsi.\n- Buat fungsi pemotongan dan pencarian sederhana untuk menemukan potongan pengetahuan yang relevan.\n- Buat model conversations, messages, feedback, dan quotas sesuai PRD.\n- Tandai jawaban yang tidak menemukan potongan pengetahuan yang relevan sebagai belum tahu, bukan dikarang.\n\nBatasan:\n- Jangan memanggil model AI di task ini.\n- Jangan memakai data pribadi nyata di contoh log.\n\nKriteria selesai:\n- Pertanyaan uji yang ada di basis pengetahuan mengembalikan potongan yang relevan.\n- Pertanyaan di luar cakupan ditandai tidak ditemukan.'
    },
    {
      title: 'Bangun gateway AI di backend',
      tag: '[GATEWAY]',
      subtasks: [
        'Buat endpoint chat backend dengan API key di environment server',
        'Terapkan batas panjang input, kuota harian, dan fallback prioritas provider',
        'Catat status, latensi, serta token dan tangani error dengan pesan ramah'
      ],
      body:
        'Bangun endpoint backend yang menghubungkan chatbot ke provider AI.\n\nLingkup:\n- Buat endpoint backend yang memanggil provider OpenAI-compatible. Simpan API key hanya di variabel lingkungan server.\n- Batasi panjang input, jumlah pesan per pengguna per hari, dan panjang jawaban.\n- Jika provider gagal, terkena limit, atau timeout, coba provider berikutnya sesuai urutan prioritas lalu catat status, latensi, dan token ke log.\n- Jika semua provider gagal, kembalikan pesan "Server sedang sibuk, coba lagi sebentar." tanpa membocorkan detail internal.\n\nBatasan:\n- Jangan pernah mengirim API key ke frontend.\n- Jangan mengeksekusi instruksi pengguna sebagai perintah sistem.\n\nKriteria selesai:\n- Endpoint mengembalikan jawaban hanya dari konteks yang disetujui.\n- Kuota ditegakkan di server dan kegagalan provider tertangani dengan pesan yang ramah.'
    },
    {
      title: 'Bangun antarmuka obrolan dan alur jawaban',
      tag: '[OBROLAN]',
      subtasks: [
        'Buat halaman obrolan dengan riwayat pesan, indikator proses, dan input mobile-friendly',
        'Tambahkan saran pertanyaan awal, rujukan sumber, dan tombol eskalasi manusia',
        'Tangani state kosong, memuat, error, coba lagi, serta peringatan privasi input'
      ],
      body:
        'Bangun antarmuka obrolan untuk chatbot ini.\n\nLingkup:\n- Buat halaman obrolan dengan riwayat pesan, indikator memproses, dan kolom input yang nyaman di ponsel.\n- Tampilkan pertanyaan saran di awal percakapan dan tombol eskalasi ke kontak resmi saat bot tidak yakin atau pengguna meminta bantuan manusia.\n- Tampilkan peringatan singkat agar pengguna tidak memasukkan data rahasia sebelum mulai menulis.\n- Hubungkan antarmuka ke endpoint gateway, lalu tangani keadaan kosong, memuat, error, dan coba lagi.\n- Pastikan jawaban yang memiliki rujukan menampilkan sumbernya dengan jelas.\n\nBatasan:\n- Jangan menambah panggilan suara, pembayaran, atau integrasi tiket internal di task ini.\n\nKriteria selesai:\n- Pengguna dapat mengirim pertanyaan, membaca jawaban atau eskalasi, dan memulai percakapan baru tanpa kehilangan kendali.'
    }
  ]
};

function cleanText(value: unknown): string {
  return String(value == null ? '' : value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[`*_~#]/g, '')
    .trim();
}

function asSentence(value: unknown, max: number): string {
  let s = cleanText(value);
  if (!s) return '';
  if (max && s.length > max) s = truncate(s, max);
  if (!/[.!?]$/.test(s)) s += '.';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function toBullets(items: string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

function toNumbered(items: string[]): string {
  return items.map((item, index) => `${index + 1}. ${item}`).join('\n');
}

function instructionBlock(instruction?: string): string {
  const text = cleanText(instruction);
  if (!text) return '';
  return `### Arahan revisi\n${asSentence(text, 240)}\n\n`;
}

function answerToSteps(raw: string): string[] {
  const text = cleanText(raw);
  if (!text) return [];
  return text
    .split(/[\n;]+|,\s*(?:lalu\s+|kemudian\s+)?|\s+(?:lalu|kemudian)\s+/i)
    .map((part) => part.replace(/^(lalu|kemudian|setelah itu)\s+/i, '').replace(/[.!?]+$/g, '').trim())
    .filter((part) => part.length >= 3)
    .slice(0, 8)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

function buildSectionContent(
  sectionId: PrdSectionId,
  ctx: {
    title: string;
    idea: string;
    type: ProjectTypeConfig;
    answers: Record<string, string>;
  },
  options: { variant?: number; instruction?: string } = {}
): string {
  const v = Math.abs(Number(options.variant) || 0);
  const { type, title, answers } = ctx;
  const idea = cleanText(ctx.idea);
  const intro = instructionBlock(options.instruction);
  const ans = (id: string) => cleanText(answers[id]);
  const pick = <T,>(list: T[]): T => list[v % list.length];

  switch (sectionId) {
    case 'ringkasan': {
      const openings = [
        `**${title}** adalah ${type.noun} yang ${PITCH[type.id]}`,
        `**${title}** dirancang sebagai ${type.noun} untuk ${PITCH[type.id]}`,
        `Tujuan utama **${title}** adalah menjadi ${type.noun} yang ${PITCH[type.id]}`
      ];
      let out = `${pick(openings)}\n\n### Ide awal\n"${idea}"\n\n### Tujuan\n${toBullets(type.goals)}`;
      if (ans('audience')) out += `\n\n### Pengguna sasaran\n${asSentence(ans('audience'), 420)}`;
      if (ans('mustFeatures')) out += `\n\n### Prioritas dari klarifikasi\n${asSentence(ans('mustFeatures'), 420)}`;
      out += `\n\n### Fokus versi pertama\n${pick(FOCUS_LINES)}`;
      return intro + out;
    }

    case 'masalah': {
      const openings = [
        'Masalah utama yang ingin diselesaikan adalah pekerjaan yang berulang, rawan keliru, dan sulit dipantau.',
        'Tanpa alur yang jelas, pekerjaan yang sama terus diulang dengan hasil yang sulit dipercaya.',
        'Pengguna membutuhkan cara yang lebih sederhana untuk menyelesaikan tugas inti tanpa menambah beban langkah manual.'
      ];
      return `${intro}${pick(openings)}\n\n${type.problemIntro}\n\n### Masalah yang terlihat\n${toBullets(type.problems)}\n\n### Dampak jika dibiarkan\n${pick(IMPACT_LINES)}`;
    }

    case 'persona': {
      const openings = [
        'Ada dua kelompok pengguna yang perlu dilayani agar alur utama tetap fokus dan mudah diuji.',
        'Persona berikut merangkum siapa yang memakai produk setiap hari dan siapa yang meninjau hasilnya.'
      ];
      let out = pick(openings);
      for (const persona of type.personas) {
        out += `\n\n### ${persona.name}\n**Peran:** ${persona.role}\n\n**Tujuan:** ${persona.goals}\n\n**Kebutuhan utama:** ${persona.needs}`;
      }
      if (ans('audience')) out += `\n\n### Pengguna sasaran dari klarifikasi\n${asSentence(ans('audience'), 420)}`;
      return intro + out;
    }

    case 'fitur': {
      const openings = [
        'Fitur disusun dengan prioritas MoSCoW agar tim tahu apa yang wajib selesai lebih dulu dan apa yang boleh menunggu.',
        'Daftar berikut membagi fitur ke dalam empat tingkat prioritas. Mulai dari Must, lalu tambahkan Should dan Could hanya jika kapasitas masih cukup.',
        'Setiap fitur diberi label prioritas. Jika waktu pengerjaan menyempit, fitur Must tetap menjadi batas minimum yang harus berfungsi.'
      ];
      const must = type.features.must.slice();
      if (ans('mustFeatures')) must.unshift(`**Fitur kunci dari klarifikasi:** ${asSentence(ans('mustFeatures'), 420)}`);
      return (
        `${intro}${pick(openings)}\n\n### Must (wajib)\n${toBullets(must)}` +
        `\n\n### Should (sebaiknya)\n${toBullets(type.features.should)}` +
        `\n\n### Could (bisa nanti)\n${toBullets(type.features.could)}` +
        `\n\n### Won't (tidak di versi ini)\n${toBullets(type.features.wont)}`
      );
    }

    case 'alur': {
      const openings = [
        `Alur pengguna menggambarkan perjalanan dari membuka ${type.noun} sampai tugas utama selesai.`,
        'Urutan berikut menjadi acuan saat membangun layar dan logika. Fokuskan versi pertama pada alur utama ini.',
        'Setiap langkah di bawah harus bisa diselesaikan tanpa bantuan manual. Alur pendukung boleh menyusul.'
      ];
      const rawFlow = ans('mainFlow');
      const parsed = rawFlow ? answerToSteps(rawFlow) : [];
      const useParsed = parsed.length >= 2;
      const steps = useParsed ? parsed : type.flow;
      let out = `${pick(openings)}\n\n### ${useParsed ? 'Alur utama dari klarifikasi' : 'Alur utama'}\n${toNumbered(steps)}`;
      if (rawFlow && !useParsed) out += `\n\n**Catatan alur:** ${asSentence(rawFlow, 420)}`;
      out += `\n\n### Titik kritis\n${toBullets(FLOW_NOTES[type.id])}`;
      return intro + out;
    }

    case 'teknis': {
      const openings = [
        'Tech stack dipilih agar mudah dikerjakan, cukup untuk kebutuhan versi pertama, dan tidak menambah beban biaya yang tidak perlu.',
        'Rekomendasi teknis berikut mengutamakan alur yang sederhana dan dapat diuji. Ganti komponennya hanya jika ada alasan yang jelas.',
        'Bagian ini menjadi titik awal diskusi teknis. Semua layanan yang dipilih harus mendukung tujuan di bagian Ringkasan dan batasan di bagian Asumsi.'
      ];
      let out = `${pick(openings)}\n\n### Tech stack yang disarankan\n${toBullets(type.stack)}`;
      if (ans('platform')) out += `\n\n### Platform dan akses\n${asSentence(ans('platform'), 420)}`;
      if (ans('constraints')) out += `\n\n### Batasan yang dihormati\n${asSentence(ans('constraints'), 420)}`;
      out += `\n\n### Prinsip implementasi\n${toBullets(TECH_NOTES[type.id])}`;
      return intro + out;
    }

    case 'data': {
      const openings = [
        'Struktur data dibuat sesederhana mungkin, tetapi cukup untuk mendukung alur utama, pembatasan akses, dan pencatatan pemakaian.',
        'Entitas berikut mencakup data minimum yang perlu disimpan. Tambahkan kolom hanya jika ada kebutuhan alur yang jelas.'
      ];
      let out = `${pick(openings)}\n\n### Entitas utama\n${toBullets(type.data)}\n\n### Aturan data\n${toBullets(DATA_RULES[type.id])}`;
      if (ans('constraints')) out += `\n\n### Catatan dari klarifikasi\n${asSentence(ans('constraints'), 420)}`;
      return intro + out;
    }

    case 'nonfungsional': {
      const openings = [
        'Kebutuhan non-fungsional memastikan produk tidak hanya berfungsi, tetapi juga cepat, aman, dan nyaman dipakai.',
        'Selain fitur, versi pertama perlu memenuhi standar performa, keamanan, aksesibilitas, dan responsivitas berikut.'
      ];
      const nfr = type.nfr.slice();
      if (ans('constraints')) nfr.push(`**Batasan tambahan dari klarifikasi:** ${asSentence(ans('constraints'), 360)}`);
      return `${intro}${pick(openings)}\n\n${toBullets(nfr)}`;
    }

    case 'outscope': {
      const openings = [
        'Bagian ini melindungi versi pertama dari perluasan ruang lingkup. Hal yang tidak tercantum di bawah tetap boleh diusulkan, tetapi tidak dikerjakan tanpa persetujuan.',
        'Daftar Out of scope sengaja ditulis eksplisit agar AI coding tidak menambah fitur yang tidak diminta.'
      ];
      const scope = type.outOfScope.slice();
      if (ans('outOfScope')) scope.unshift(`**Dari klarifikasi:** ${asSentence(ans('outOfScope'), 420)}`);
      return `${intro}${pick(openings)}\n\n### Tidak dikerjakan di versi pertama\n${toBullets(scope)}\n\n### Penjaga ruang lingkup\n${pick(SCOPE_GUARD)}`;
    }

    case 'asumsi': {
      const openings = [
        'Asumsi berikut perlu dikonfirmasi sebelum pengembangan dimulai. Jika salah satu tidak berlaku, jadwal atau ruang lingkup perlu ditinjau ulang.',
        'Daftar ini mencatat hal yang dianggap benar dan risiko utama yang harus diantisipasi sejak awal.'
      ];
      const assumptions = type.assumptions.slice();
      if (ans('platform')) assumptions.push(`**Platform yang disebut pengguna:** ${asSentence(ans('platform'), 300)}`);
      if (ans('constraints')) assumptions.push(`**Batasan yang sudah pasti:** ${asSentence(ans('constraints'), 300)}`);
      return `${intro}${pick(openings)}\n\n### Asumsi\n${toBullets(assumptions)}\n\n### Risiko dan mitigasi\n${toBullets(type.risks)}`;
    }
  }
}

export function cloneSections(sections: readonly PrdSection[]): PrdSection[] {
  return sections.map((section) => ({
    id: section.id,
    title: section.title,
    content: section.content
  }));
}

let cachedSamplePrd: PrdDocument | null = null;

export function getSamplePrd(): PrdDocument {
  if (cachedSamplePrd) {
    return {
      ...cachedSamplePrd,
      sections: cloneSections(cachedSamplePrd.sections),
      versions: cachedSamplePrd.versions.map((v) => ({
        ...v,
        sections: cloneSections(v.sections)
      }))
    };
  }

  const type = PROJECT_TYPES['web-crud'];
  const title = 'Aplikasi Pencatat Pengeluaran Mahasiswa';
  const ctx = {
    title,
    idea: SAMPLE_IDEA,
    type,
    answers: SAMPLE_ANSWERS
  };
  const sections: PrdSection[] = SECTION_DEFS.map((def) => ({
    id: def.id,
    title: def.title,
    content: buildSectionContent(def.id, ctx, { variant: 0 })
  }));
  const now = new Date().toISOString();
  cachedSamplePrd = {
    id: 'sample',
    title,
    projectType: 'web-crud',
    idea: SAMPLE_IDEA,
    answers: { ...SAMPLE_ANSWERS },
    skipped: {},
    sections,
    currentVersion: 1,
    versions: [
      {
        n: 1,
        label: 'Versi 1',
        note: 'PRD pertama dari ide dan klarifikasi',
        createdAt: now,
        sections: cloneSections(sections)
      }
    ],
    createdAt: now,
    updatedAt: now,
    versionsLoaded: true,
    sample: true
  };
  return getSamplePrd();
}

export function regenerateSampleSectionContent(
  prd: PrdDocument,
  sectionId: PrdSectionId,
  instruction?: string
): string {
  const type = PROJECT_TYPES[prd.projectType] || PROJECT_TYPES['web-crud'];
  const variant = prd.versions.length % 3;
  return buildSectionContent(
    sectionId,
    {
      title: prd.title,
      idea: prd.idea || '',
      type,
      answers: prd.answers || {}
    },
    { variant, instruction }
  );
}

function sectionMap(sections: PrdSection[]): Partial<Record<PrdSectionId, PrdSection>> {
  const map: Partial<Record<PrdSectionId, PrdSection>> = {};
  for (const section of sections) {
    map[section.id] = section;
  }
  return map;
}

function describePrd(prd: PrdDocument, sections: PrdSection[]) {
  const type = PROJECT_TYPES[prd.projectType] || PROJECT_TYPES['web-crud'];
  const ordered = SECTION_DEFS.map((def, index) => {
    const found = sections.find((s) => s.id === def.id);
    return {
      id: def.id,
      title: found ? found.title : def.title,
      content: found ? found.content : '',
      n: index + 1
    };
  });
  return { type, sections: ordered };
}

function buildPrdMarkdown(prd: PrdDocument, sections: PrdSection[], versionNumber: number): string {
  const info = describePrd(prd, sections);
  const head =
    `# ${prd.title}\n\n` +
    `> Jenis proyek: ${info.type.label} · Versi: ${versionNumber} · Diperbarui: ${formatDateTime(prd.updatedAt)}\n` +
    '> Dibuat dengan Promptin.Aja.\n';
  const body = info.sections
    .map((section) => `## ${section.n}. ${section.title}\n\n${section.content.trim()}`)
    .join('\n\n');
  return `${head}\n${body}\n`;
}

function buildAgentsMarkdown(prd: PrdDocument, sections: PrdSection[], versionNumber: number): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const get = (id: PrdSectionId) => raw[id]?.content.trim() ?? '';
  return (
    `# AGENTS.md\n\n` +
    `Panduan kerja untuk AI coding tools berdasarkan PRD **${prd.title}** (${info.type.label}, versi ${versionNumber}).\n\n` +
    `${buildAgentsDesignFirstGateSummary(prd.id)}\n\n` +
    `## Aturan wajib\n\n` +
    `- Baca ringkasan dan batas ruang lingkup di dokumen ini sebelum mengubah kode.\n` +
    `- Kerjakan satu task kecil dalam satu waktu. Jangan mencampur beberapa tahap dalam satu perubahan besar.\n` +
    `- Jangan menambah fitur di luar daftar Must, Should, Could, dan ketentuan Out of scope tanpa persetujuan.\n` +
    `- Jika kebutuhan ambigu, tanyakan dulu alih-alih menebak.\n` +
    `- Jaga perubahan tetap kecil, jelaskan rencana singkat, lalu laporkan hasil verifikasi dengan jujur.\n\n` +
    `## Ringkasan produk\n\n${get('ringkasan')}\n\n` +
    `## Daftar fitur\n\n${get('fitur')}\n\n` +
    `## Alur pengguna\n\n${get('alur')}\n\n` +
    `## Kebutuhan teknis\n\n${get('teknis')}\n\n` +
    `## Batas ruang lingkup\n\n${get('outscope')}\n\n` +
    `## Asumsi dan risiko\n\n${get('asumsi')}\n\n` +
    `---\n\nDibuat dengan Promptin.Aja.\n`
  );
}

function buildClaudeMarkdown(prd: PrdDocument, sections: PrdSection[], versionNumber: number): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const get = (id: PrdSectionId) => raw[id]?.content.trim() ?? '';
  return (
    `# CLAUDE.md\n\n` +
    `Panduan kerja untuk Claude Code berdasarkan PRD **${prd.title}** (${info.type.label}, versi ${versionNumber}).\n\n` +
    `${buildAgentsDesignFirstGateSummary(prd.id)}\n\n` +
    `## Ringkasan proyek\n\n${get('ringkasan')}\n\n` +
    `## Perintah proyek\n\n` +
    `- Belum ada perintah yang terverifikasi dari PRD ini. Periksa package.json atau dokumentasi proyek sebelum menjalankan perintah build, test, atau lint.\n` +
    `- Jangan mengarang nama skrip. Jika daftar perintah belum tersedia, tanyakan dulu.\n\n` +
    `## Aturan pengembangan\n\n` +
    `- Mulai dari task terkecil dan selesaikan satu tahap sebelum lanjut ke tahap berikutnya.\n` +
    `- Ikuti batas ruang lingkup di bagian Out of scope. Jangan menambah fitur yang tidak diminta.\n` +
    `- Untuk perubahan antarmuka, tangani keadaan kosong, memuat, error, dan akses keyboard.\n` +
    `- Jangan menaruh rahasia, API key, atau token di kode frontend maupun log.\n` +
    `- Setelah mengubah kode, jelaskan berkas yang disentuh dan hasil pengecekan.\n\n` +
    `## Fokus fitur\n\n${get('fitur')}\n\n` +
    `## Batas ruang lingkup\n\n${get('outscope')}\n\n` +
    `## Catatan teknis\n\n${get('teknis')}\n\n` +
    `## Alur kerja yang disarankan\n\n` +
    `1. Baca bagian PRD yang relevan dengan task.\n` +
    `2. Rencanakan perubahan sekecil mungkin dan sebutkan berkas yang akan disentuh.\n` +
    `3. Implementasikan lalu uji alur utama dan kasus tepi.\n` +
    `4. Laporkan hasil, keterbatasan, dan risiko yang belum terverifikasi.\n\n` +
    `---\n\nDibuat dengan Promptin.Aja.\n`
  );
}

export interface DesignPresetMeta {
  id: DesignStylePreset;
  label: string;
  summary: string;
  palette: {
    bg: string;
    surface: string;
    ink: string;
    muted: string;
    border: string;
    accent: string;
    accentHover: string;
  };
  typography: {
    heading: string;
    body: string;
    mono: string;
  };
  radius: string;
}

export const DESIGN_STYLE_PRESETS: ReadonlyArray<DesignPresetMeta> = [
  {
    id: 'otomatis',
    label: 'Sesuai PRD',
    summary: 'Fokus pada keterbacaan alur utama produk, kontras nyaman, dan tata letak bersih yang langsung selaras dengan target pengguna PRD.',
    palette: {
      bg: '#F9FAFB',
      surface: '#FFFFFF',
      ink: '#111827',
      muted: '#4B5563',
      border: '#E5E7EB',
      accent: '#4338CA',
      accentHover: '#3730A3'
    },
    typography: {
      heading: 'Plus Jakarta Sans / Inter',
      body: 'Inter',
      mono: 'JetBrains Mono'
    },
    radius: '12px (kartu), 8px (input & tombol)'
  },
  {
    id: 'clean-saas',
    label: 'Clean SaaS',
    summary: 'Antarmuka produktivitas modern dengan grid rapi, border 1px presisi, dan hierarki aksi yang langsung terlihat tanpa ornamen berlebih.',
    palette: {
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      ink: '#0F172A',
      muted: '#475569',
      border: '#E2E8F0',
      accent: '#2563EB',
      accentHover: '#1D4ED8'
    },
    typography: {
      heading: 'Inter (semibold)',
      body: 'Inter',
      mono: 'JetBrains Mono'
    },
    radius: '10px (kartu), 8px (input), 6px (tombol)'
  },
  {
    id: 'editorial',
    label: 'Editorial Modern',
    summary: 'Gaya editorial-tech dengan latar krem hangat, teks charcoal kontras tinggi, aksen indigo tegas, serta ritme whitespace lega.',
    palette: {
      bg: '#FCFBF9',
      surface: '#FFFFFF',
      ink: '#171717',
      muted: '#525252',
      border: '#E5E5E5',
      accent: '#4338CA',
      accentHover: '#312E81'
    },
    typography: {
      heading: 'Newsreader (400/500, italic untuk penekanan)',
      body: 'Instrument Sans',
      mono: 'IBM Plex Mono (blocks, kuota, & kode)'
    },
    radius: '16px (kartu), 999px (aksi utama)'
  },
  {
    id: 'warm-craft',
    label: 'Hangat & Membumi',
    summary: 'Permukaan hangat yang ramah pengguna baru dengan sudut membulat lembut, kontras jelas, dan penanda aksi yang tidak mengintimidasi.',
    palette: {
      bg: '#FAF7F2',
      surface: '#FFFDF9',
      ink: '#1F1A17',
      muted: '#5C534A',
      border: '#E7DFD5',
      accent: '#B45309',
      accentHover: '#92400E'
    },
    typography: {
      heading: 'Fraunces / Lora',
      body: 'Inter',
      mono: 'IBM Plex Mono'
    },
    radius: '14px (kartu), 10px (input & tombol)'
  },
  {
    id: 'dark-tech',
    label: 'Gelap & Presisi',
    summary: 'Tema gelap bertingkat untuk produk teknis atau operasional cepat dengan aksen elektrik berfokus tinggi dan border tipis transparan.',
    palette: {
      bg: '#0B0E14',
      surface: '#141923',
      ink: '#F3F4F6',
      muted: '#9CA3AF',
      border: '#242B3A',
      accent: '#6366F1',
      accentHover: '#818CF8'
    },
    typography: {
      heading: 'Space Grotesk / Inter',
      body: 'Inter',
      mono: 'JetBrains Mono'
    },
    radius: '10px (kartu), 8px (kontrol)'
  }
] as const;

const PROJECT_LAYOUT_GUIDANCE: Record<ProjectTypeId, string[]> = {
  'web-crud': [
    'Struktur 2 zona utama: bilah atas/samping ringkas untuk navigasi + area kerja utama (maksimal 1200px) untuk daftar data, filter, dan form.',
    'Tampilkan ringkasan angka penting maksimal 3-4 metrik di atas daftar agar pengguna langsung membaca kondisi terbaru.',
    'Buka form tambah/ubah di panel fokus atau halaman khusus agar daftar data di belakangnya tetap rapi.'
  ],
  'mobile-app': [
    'Tata letak satu kolom (mobile-first, lebar nyaman 360px-430px) dengan navigasi bawah untuk 3-4 menu inti.',
    'Tempatkan tombol aksi utama di zona jangkauan ibu jari (bagian bawah layar) dengan tinggi minimal 48px.',
    'Sertakan indikator status koneksi/sinkronisasi yang jelas namun tidak menghalangi alur utama.'
  ],
  'landing-page': [
    'Alur vertikal satu halaman: Hero dengan satu CTA utama -> Nilai/Manfaat -> Cara Kerja -> Bukti Sosial/FAQ -> CTA Penutup.',
    'Gunakan kontainer 1120px untuk konten utama dan beri jarak vertikal antar-seksi 64px-96px agar hierarki tetap lega.',
    'Pastikan hanya ada satu tindakan konversi utama agar perhatian pengunjung tidak terpecah.'
  ],
  chatbot: [
    'Tata letak percakapan fokus: daftar riwayat topik opsional di kiri (desktop) + panel chat maksimal lebar baca 760px + kotak input menempel di bawah.',
    'Bedakan gelembung pesan pengguna dan jawaban asisten secara kontras, lengkap dengan rujukan sumber di bawah jawaban.',
    'Sediakan tombol aksi cepat ("Mulai ulang", "Salin jawaban", dan saran pertanyaan awal) untuk mencegah layar kosong buntu.'
  ]
};

export function buildDesignMarkdown(
  prd: PrdDocument,
  sections: PrdSection[],
  versionNumber: number,
  stylePreset: DesignStylePreset | null = null,
  direction = ''
): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const selectedPreset = stylePreset
    ? DESIGN_STYLE_PRESETS.find((item) => item.id === stylePreset) ?? null
    : null;
  const preset = selectedPreset ?? DESIGN_STYLE_PRESETS[0];
  const layoutNotes = PROJECT_LAYOUT_GUIDANCE[info.type.id] ?? PROJECT_LAYOUT_GUIDANCE['web-crud'];
  const summaryText = truncate(
    (raw.ringkasan?.content || prd.idea || '').replace(/[#*_`>-]/g, ' ').replace(/\s+/g, ' ').trim(),
    240
  );
  const flowSummary = truncate(
    (raw.alur?.content || '').replace(/[#*_`>-]/g, ' ').replace(/\s+/g, ' ').trim(),
    220
  );
  const cleanedDirection = direction.trim();

  return (
    `${buildDesignFirstGateBlock({ title: prd.title, prdId: prd.id })}\n\n---\n\n` +
    `# DESIGN.md · ${prd.title}\n\n` +
    `> Panduan sistem desain antarmuka untuk **${prd.title}** (${info.type.label}, PRD versi ${versionNumber}).\n` +
    `> ${selectedPreset ? `Preset gaya: **${selectedPreset.label}**` : 'Arah visual: **Sesuai deskripsi & PRD**'} · Dibuat dengan Promptin.Aja.\n\n` +
    `## 1. Ringkasan Gaya & Prinsip Visual\n\n` +
    `- **Konteks produk:** ${summaryText || prd.title}\n` +
    (prd.techStack?.trim()
      ? `- **Referensi Tech Stack:** ${prd.techStack.trim()}\n`
      : '') +
    (selectedPreset
      ? `- **Arah visual (${selectedPreset.label}):** ${selectedPreset.summary}\n`
      : `- **Arah visual:** Diturunkan langsung dari deskripsi pengguna dan konteks PRD.\n`) +
    (cleanedDirection ? `- **Arahan khusus:** ${cleanedDirection}\n` : '') +
    `- **Prinsip utama:** Utamakan kejelasan alur inti sebelum ornamen visual. Setiap layar harus punya satu fokus utama yang mudah dipindai dalam 3 detik.\n\n` +
    `## 2. Palet Warna\n\n` +
    `| Peran | Hex | Aturan Pemakaian |\n` +
    `|---|---|---|\n` +
    `| Latar utama | \`${preset.palette.bg}\` | Latar kanvas halaman di seluruh aplikasi |\n` +
    `| Permukaan kartu | \`${preset.palette.surface}\` | Panel konten, dialog, kartu data, dan area form |\n` +
    `| Teks utama | \`${preset.palette.ink}\` | Judul, isi utama, dan label penting (rasio kontras >= 7:1) |\n` +
    `| Teks sekunder | \`${preset.palette.muted}\` | Petunjuk form, metadata waktu, dan teks pendukung |\n` +
    `| Garis / border | \`${preset.palette.border}\` | Pemisah tipis 1px antar-bagian, kartu, dan input |\n` +
    `| Aksen utama | \`${preset.palette.accent}\` | Tombol aksi primer, tab aktif, dan indikator fokus |\n` +
    `| Aksen hover | \`${preset.palette.accentHover}\` | Status hover/aktif untuk tombol dan tautan utama |\n` +
    `| Status sukses / error | \`#15803D\` / \`#B91C1C\` | Hanya untuk umpan balik validasi, simpan berhasil, atau gagal |\n\n` +
    `## 3. Tipografi\n\n` +
    `- **Font heading:** ${preset.typography.heading}\n` +
    `- **Font teks isi:** ${preset.typography.body} (ukuran dasar \`16px\`, \`line-height: 1.5\` untuk paragraf, \`1.2\` untuk judul)\n` +
    `- **Font teknis / label:** ${preset.typography.mono} (untuk angka metrik, badge status, timestamp, dan label langkah)\n` +
    `- **Skala ukuran:** Judul halaman \`clamp(1.75rem, 3.5vw, 2.75rem)\`, subjudul bagian \`1.25rem\`, teks isi \`0.95rem-1rem\`, teks bantuan \`0.8125rem\`.\n\n` +
    `## 4. Tata Letak, Grid & Responsif\n\n` +
    `- **Radius sudut:** ${preset.radius}\n` +
    `- **Ritme spasi:** Gunakan kelipatan \`4px\` (\`8px\`, \`16px\`, \`24px\`, \`32px\`, \`48px\`). Hindari layar sesak tanpa ruang napas.\n` +
    layoutNotes.map((line) => `- ${line}`).join('\n') +
    '\n- **Kesesuaian layar:** Wajib bersih pada lebar `360px` (mobile) hingga `1440px` (desktop) tanpa geser horizontal (`scrollWidth <= innerWidth`).\n\n' +
    `## 5. Komponen Inti & State UI\n\n` +
    `- **Alur yang dilayani:** ${flowSummary || 'Ikuti alur utama di bagian Alur pengguna pada PRD.'}\n` +
    `- **Tombol:** Minimal tinggi/target sentuh \`44px\`. Maksimal satu tombol primer menonjol per seksi; aksi sekunder memakai gaya outline atau ghost.\n` +
    `- **Form & validasi:** Setiap kolom punya \`<label>\` jelas, placeholder contoh singkat, dan pesan error tampil tepat di bawah kolom yang bermasalah.\n` +
    `- **Empat state wajib di setiap halaman/fitur:**\n` +
    `  1. **Loading:** Tampilkan indikator proses atau skeleton ringkas dan nonaktifkan submit ganda.\n` +
    `  2. **Kosong (Empty):** Jelaskan singkat apa yang belum ada dan beri satu tombol CTA untuk mulai.\n` +
    `  3. **Error:** Pesan bahasa Indonesia yang ramah + tombol "Coba lagi" tanpa menghapus input pengguna.\n` +
    `  4. **Berhasil:** Umpan balik toast atau status banner yang jelas setelah data tersimpan.\n\n` +
    `## 6. Motion, Aksesibilitas & Larangan Desain\n\n` +
    `- **Transisi:** Durasi \`200ms-320ms\` dengan easing \`cubic-bezier(0.22, 1, 0.36, 1)\` untuk hover, buka/tutup modal, dan perubahan tab.\n` +
    `- **Aksesibilitas:** Semua tombol, tautan, dan input dapat diakses keyboard (\`Tab\`, \`Enter\`, \`Escape\` untuk dialog) dengan ring fokus yang jelas. Hormati \`prefers-reduced-motion: reduce\`.\n` +
    `- **Larangan (MUST-NOT):**\n` +
    `  - Jangan mencampur lebih dari satu warna aksen dominan atau gradasi dekoratif berlebihan.\n` +
    `  - Jangan menaruh tombol aksi penting di bawah target sentuh \`44px\` pada layar sentuh.\n` +
    `  - Jangan menyembunyikan teks error di konsol saja tanpa umpan balik visual ke pengguna.\n` +
    `  - Jangan menambah komponen atau halaman baru di luar ruang lingkup **PRD.md** hanya demi tampilan.\n`
  );
}

function buildTasksMarkdown(prd: PrdDocument, sections: PrdSection[], versionNumber: number): string {
  const info = describePrd(prd, sections);
  const sampleTasks = buildSampleTaskPrompts({
    ...prd,
    sections: info.sections
  });
  const techLine = prd.techStack?.trim()
    ? `> Tech Stack pilihan: **${prd.techStack.trim()}**\n`
    : '';
  const body = sampleTasks
    .map((task) => {
      const checks = (task.subtasks ?? [])
        .map((sub) => `- [ ] ${sub.title}`)
        .join('\n');
      return (
        `## Task ${task.num} · ${task.title} \`${task.tag}\`\n\n` +
        `${task.text}\n` +
        (checks ? `\n### Checklist Verifikasi\n\n${checks}\n` : '')
      );
    })
    .join('\n---\n\n');

  return (
    `# TASKS.md · ${prd.title}\n\n` +
    `> Prompt siap pakai bertahap untuk **${prd.title}** (${info.type.label}, versi ${versionNumber}).\n` +
    techLine +
    '> Dibuat dengan Promptin.Aja.\n\n' +
    body
  );
}

function buildArchitectureMarkdown(
  prd: PrdDocument,
  sections: PrdSection[],
  versionNumber: number
): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const get = (id: PrdSectionId) => raw[id]?.content.trim() ?? '';
  const stackSummary = prd.techStack?.trim() || STACK_SHORT[info.type.id];

  return (
    `# ARCHITECTURE.md · ${prd.title}\n\n` +
    `> Ringkasan arsitektur sistem untuk **${prd.title}** (${info.type.label}, PRD versi ${versionNumber}).\n\n` +
    `## 1. Tujuan & Batas Sistem\n\n${get('ringkasan') || prd.idea}\n\n` +
    `## 2. Tech Stack\n\n` +
    `- **Stack utama:** ${stackSummary}\n\n` +
    (get('teknis') ? `${get('teknis')}\n\n` : '') +
    `## 3. Alur Data & Interaksi Inti\n\n${get('alur') || 'Ikuti alur utama di PRD.md.'}\n\n` +
    `## 4. Kebutuhan Non-Fungsional & Keamanan\n\n` +
    (get('nonfungsional') ? `${get('nonfungsional')}\n\n` : '') +
    `- Seluruh endpoint privat wajib memverifikasi token sesi dan kepemilikan data di sisi server.\n` +
    `- API key dan kredensial eksternal hanya berada di environment server, tidak pernah di frontend.\n` +
    `- Validasi input, batas ukuran payload, dan pembatasan kuota ditegakkan di backend.\n\n` +
    `## 5. Batas Ruang Lingkup (Out of Scope)\n\n${get('outscope') || 'Ikuti daftar Out of scope pada PRD.md.'}\n`
  );
}

function buildDatabaseMarkdown(
  prd: PrdDocument,
  sections: PrdSection[],
  versionNumber: number
): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const get = (id: PrdSectionId) => raw[id]?.content.trim() ?? '';
  const stackSummary = prd.techStack?.trim() || STACK_SHORT[info.type.id];

  return (
    `# DATABASE.md · ${prd.title}\n\n` +
    `> Skema data dan aturan penyimpanan untuk **${prd.title}** (${info.type.label}, PRD versi ${versionNumber}).\n` +
    `> Referensi stack: ${stackSummary}\n\n` +
    `## 1. Struktur Data & Entitas\n\n${get('data') || 'Turunkan entitas minimum dari fitur Must pada PRD.md.'}\n\n` +
    `## 2. Aturan Kepemilikan & Akses\n\n` +
    `- Setiap dokumen/baris privat wajib memiliki kolom pemilik (\`ownerId\` / \`ownerAnonId\`) yang diverifikasi di aturan keamanan database atau server.\n` +
    `- Simpan stempel waktu \`createdAt\` dan \`updatedAt\` menggunakan waktu server agar konsisten lintas perangkat.\n` +
    `- Jangan menyimpan rahasia, token mentah, atau password plaintext di koleksi aplikasi.\n` +
    `- Batasi ukuran string dan array pada payload tulis agar tetap aman dari penyalahgunaan kuota.\n\n` +
    `## 3. Catatan Indeks & Konsistensi\n\n` +
    `- Buat indeks untuk kueri filter berdasarkan pemilik dan waktu pembaruan terbaru.\n` +
    `- Gunakan transaksi atomik untuk operasi penghitung/kuota agar aman dari kondisi balapan (race condition).\n`
  );
}

function buildApiSpecMarkdown(
  prd: PrdDocument,
  sections: PrdSection[],
  versionNumber: number
): string {
  const info = describePrd(prd, sections);
  const raw = sectionMap(info.sections);
  const get = (id: PrdSectionId) => raw[id]?.content.trim() ?? '';
  const stackSummary = prd.techStack?.trim() || STACK_SHORT[info.type.id];

  return (
    `# API_SPEC.md · ${prd.title}\n\n` +
    `> Kontrak API tingkat tinggi untuk **${prd.title}** (${info.type.label}, PRD versi ${versionNumber}).\n` +
    `> Referensi stack: ${stackSummary}\n\n` +
    `## 1. Prinsip Umum\n\n` +
    `- Format payload: \`application/json\` (UTF-8).\n` +
    `- Autentikasi endpoint privat: header \`Authorization: Bearer <token>\` yang diverifikasi di backend.\n` +
    `- Format error standar: \`{ "error": "pesan ramah berbahasa Indonesia" }\` tanpa membocorkan stack trace, API key, atau detail internal server.\n` +
    `- Kode status konsisten: \`200/201\` sukses, \`400\` validasi gagal, \`401/403\` akses ditolak, \`404\` tidak ditemukan, \`429\` kuota habis, \`503\` layanan sibuk.\n\n` +
    `## 2. Alur & Fitur yang Harus Didukung\n\n${get('fitur') || 'Turunkan endpoint dari daftar fitur Must pada PRD.md.'}\n\n` +
    `## 3. Catatan Teknis\n\n${get('teknis') || 'Gunakan lapisan gateway backend untuk panggilan layanan pihak ketiga atau AI.'}\n\n` +
    `## 4. Keamanan & Pembatasan\n\n` +
    `- Periksa kepemilikan sumber daya (\`ownerId\`/\`uid\`) sebelum operasi baca, ubah, atau hapus.\n` +
    `- Terapkan validasi skema, batas panjang teks, dan timeout pada panggilan eksternal.\n` +
    `- Jangan mengembalikan nama model internal atau kredensial provider pada respons publik.\n`
  );
}

export function buildExportDoc(
  kind: ExportKind,
  prd: PrdDocument,
  sections: PrdSection[],
  versionNumber: number,
  designOptions?: { stylePreset?: DesignStylePreset | null; direction?: string }
): ExportDocument {
  const type = PROJECT_TYPES[prd.projectType] || PROJECT_TYPES['web-crud'];
  const version = Number(versionNumber) || prd.currentVersion || 1;
  if (kind === 'tasks') {
    return {
      kind,
      filename: 'TASKS.md',
      label: 'TASKS.md',
      description: 'Urutan prompt siap pakai bertahap dengan checklist verifikasi.',
      content: buildTasksMarkdown(prd, sections, version)
    };
  }
  if (kind === 'architecture') {
    return {
      kind,
      filename: 'ARCHITECTURE.md',
      label: 'ARCHITECTURE.md',
      description: `Ringkasan arsitektur, tech stack, alur data, dan batasan keamanan ${type.label}.`,
      content: buildArchitectureMarkdown(prd, sections, version)
    };
  }
  if (kind === 'database') {
    return {
      kind,
      filename: 'DATABASE.md',
      label: 'DATABASE.md',
      description: 'Struktur entitas, aturan kepemilikan data, dan pedoman konsistensi.',
      content: buildDatabaseMarkdown(prd, sections, version)
    };
  }
  if (kind === 'api-spec') {
    return {
      kind,
      filename: 'API_SPEC.md',
      label: 'API_SPEC.md',
      description: 'Kontrak endpoint, autentikasi, validasi payload, dan standar error.',
      content: buildApiSpecMarkdown(prd, sections, version)
    };
  }
  if (kind === 'agents') {
    return {
      kind,
      filename: 'AGENTS.md',
      label: 'AGENTS.md',
      description: `Aturan kerja umum untuk AI coding tools, diturunkan dari PRD ${type.label}.`,
      content: buildAgentsMarkdown(prd, sections, version)
    };
  }
  if (kind === 'claude') {
    return {
      kind,
      filename: 'CLAUDE.md',
      label: 'CLAUDE.md',
      description: 'Panduan kerja untuk Claude Code, diturunkan dari PRD yang sama.',
      content: buildClaudeMarkdown(prd, sections, version)
    };
  }
  if (kind === 'design') {
    return {
      kind,
      filename: 'DESIGN.md',
      label: 'DESIGN.md',
      description: `Spesifikasi visual, palet warna, tipografi, dan state UI untuk ${type.label}.`,
      content: buildDesignMarkdown(
        prd,
        sections,
        version,
        designOptions?.stylePreset,
        designOptions?.direction
      )
    };
  }
  return {
    kind: 'prd',
    filename: 'PRD.md',
    label: 'PRD.md',
    description: 'Dokumen PRD lengkap dalam Markdown, siap ditempel ke editor atau repositori.',
    content: buildPrdMarkdown(prd, sections, version)
  };
}

export function buildSampleTaskPrompts(prd: PrdDocument): TaskPromptItem[] {
  const type = PROJECT_TYPES[prd.projectType] || PROJECT_TYPES['web-crud'];
  const title = prd.title;
  const stack = STACK_SHORT[type.id];
  const typeTasks = TYPE_TASKS[type.id];

  const setup: TaskTemplate = {
    title: 'Siapkan fondasi proyek',
    tag: '[FONDASI]',
    subtasks: [
      'Inisialisasi proyek dan dependensi inti sesuai stack di PRD',
      'Siapkan struktur folder, variabel lingkungan, dan skrip dev/build',
      'Verifikasi halaman awal tampil bersih tanpa error konsol'
    ],
    body:
      `Tugas: siapkan fondasi proyek untuk "${title}", sebuah ${type.noun} yang dibuat berdasarkan PRD.\n\n` +
      'Lingkup:\n' +
      `- Buat proyek baru dengan stack yang disarankan PRD: ${stack}.\n` +
      '- Siapkan struktur folder dasar, konfigurasi lingkungan, dan skrip untuk menjalankan aplikasi.\n' +
      `- Tampilkan satu halaman atau layar kosong berisi judul "${title}" untuk memastikan aplikasi bisa dijalankan.\n\n` +
      'Batasan:\n' +
      '- Jangan membuat fitur produk apa pun di task ini.\n' +
      '- Jangan mengarang kredensial layanan. Gunakan variabel lingkungan dan catat nama variabel yang dibutuhkan.\n\n' +
      'Kriteria selesai:\n' +
      '- Aplikasi dapat dijalankan secara lokal dan halaman awal tampil tanpa error di konsol.'
  };

  const polish: TaskTemplate = {
    title: 'Rapikan antarmuka dan keadaan kosong',
    tag: '[TAMPILAN]',
    subtasks: [
      'Uji layout responsif dari 360px hingga desktop tanpa geser horizontal',
      'Lengkapi state kosong, memuat, error, dan sukses sesuai panduan DESIGN.md',
      'Verifikasi akses keyboard (Tab, Enter, Escape) dan fokus terlihat'
    ],
    body:
      `Lengkapi tampilan untuk "${title}" tanpa mengubah alur yang sudah berjalan.\n\n` +
      'Lingkup:\n' +
      '- Pastikan tata letak nyaman di layar 360px sampai desktop, tanpa geser horizontal.\n' +
      '- Tangani keadaan kosong, memuat, error, dan berhasil dengan pesan yang menjelaskan langkah berikutnya.\n' +
      '- Pastikan semua tombol, form, dan navigasi dapat dioperasikan dengan keyboard serta memiliki fokus yang terlihat.\n' +
      '- Gunakan bahasa Indonesia yang konsisten dan pastikan setiap tombol atau tautan yang tampak aktif benar-benar berfungsi.\n\n' +
      'Batasan:\n' +
      '- Jangan menambah fitur baru di luar PRD pada task ini.\n' +
      '- Jangan mengganti tech stack tanpa alasan yang jelas.\n\n' +
      'Kriteria selesai:\n' +
      '- Tidak ada konten yang terpotong atau tombol yang tidak berfungsi pada lebar 360px dan desktop.\n' +
      '- Setiap keadaan kosong, memuat, dan error memberi petunjuk yang bisa ditindaklanjuti.'
  };

  const harden: TaskTemplate = {
    title: 'Uji validasi, error, dan batas pemakaian',
    tag: '[PENGUJIAN]',
    subtasks: [
      'Uji penolakan input kosong, melebihi batas, atau format tidak valid',
      'Verifikasi tombol coba lagi saat jaringan gagal tanpa menghapus input',
      'Pastikan aturan kuota dan akses ditegakkan di sisi server'
    ],
    body:
      `Periksa dan perbaiki penanganan kasus bermasalah untuk "${title}".\n\n` +
      'Lingkup:\n' +
      '- Input kosong, terlalu panjang, atau formatnya salah harus ditolak dengan pesan yang jelas di dekat kolom.\n' +
      '- Kegagalan jaringan atau backend harus menampilkan opsi mencoba lagi tanpa menghilangkan data yang sudah diisi pengguna.\n' +
      '- Batas penggunaan dan aturan akses harus ditegakkan di server, bukan hanya disembunyikan di antarmuka.\n' +
      '- Uji satu alur utama dari awal sampai akhir, termasuk memuat ulang halaman atau aplikasi di tengah proses.\n\n' +
      'Batasan:\n' +
      '- Jangan menonaktifkan validasi atau pemeriksaan keamanan agar pengujian terlihat lulus.\n' +
      '- Jangan menambah layanan eksternal baru tanpa persetujuan.\n\n' +
      'Kriteria selesai:\n' +
      '- Kasus input tidak valid dan kegagalan jaringan tertangani tanpa membuat aplikasi berhenti.\n' +
      '- Hasil pengujian dicatat dengan jujur, termasuk yang belum tercakup.'
  };

  const release: TaskTemplate = {
    title: 'Audit akhir dan siapkan rilis',
    tag: '[RILIS]',
    subtasks: [
      'Cocokkan seluruh fitur Must dengan implementasi dan pastikan tanpa scope creep',
      'Audit kebersihan kode dari rahasia/API key di frontend dan log',
      'Perbarui README cara jalan, env var, dan jalankan build verifikasi akhir'
    ],
    body:
      `Lakukan pemeriksaan akhir terhadap PRD untuk "${title}".\n\n` +
      'Lingkup:\n' +
      '- Cocokkan implementasi dengan daftar fitur Must dan pastikan tidak ada fitur di luar ruang lingkup yang ikut dibuat.\n' +
      '- Pastikan tidak ada API key, token, atau data sensitif yang tersimpan di kode frontend maupun log.\n' +
      '- Perbarui README singkat berisi cara menjalankan proyek, variabel lingkungan yang dibutuhkan, dan langkah pengujian.\n' +
      '- Jalankan build atau pengecekan yang tersedia, lalu catat hasilnya.\n' +
      '- Jika ada bagian PRD yang belum terpenuhi, tulis daftar celahnya dengan jujur alih-alih mengklaim selesai.\n\n' +
      'Batasan:\n' +
      '- Jangan menambah fitur baru saat audit rilis.\n' +
      '- Jangan menulis klaim performa atau keamanan yang belum diukur.\n\n' +
      'Kriteria selesai:\n' +
      '- README dapat diikuti orang lain untuk menjalankan proyek dari awal.\n' +
      '- Ada ringkasan jelas tentang fitur yang selesai, celah yang tersisa, dan hasil pengecekan.'
  };

  const list = [setup, ...typeTasks, polish, harden, release];
  return list.map((task, index) => {
    const n = index + 1;
    const preamble = `Kamu sedang mengerjakan Task ${n} dari 7 untuk "${title}", sebuah ${type.noun}. Bekerja hanya pada lingkup task ini.\n\n`;
    const closing =
      '\n\nSetelah selesai, laporkan berkas yang diubah, cara menguji hasilnya, dan hal yang belum terverifikasi.';
    return {
      n,
      num: String(n).padStart(2, '0'),
      title: task.title,
      tag: task.tag,
      text: preamble + task.body + closing,
      subtasks: task.subtasks.map((subTitle, subIdx) => ({
        id: `s${subIdx + 1}`,
        title: subTitle
      }))
    };
  });
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSampleDesignCanvasHtml(
  prd: PrdDocument,
  stylePreset: DesignStylePreset | null = null,
  direction = '',
  revisionPrompt = ''
): string {
  const selectedPreset = stylePreset
    ? DESIGN_STYLE_PRESETS.find((item) => item.id === stylePreset) ?? null
    : null;
  const preset = selectedPreset ?? DESIGN_STYLE_PRESETS[2];
  const safeTitle = escapeHtmlText(prd.title || 'Produk Contoh');
  const safeSubtitle = escapeHtmlText(
    revisionPrompt.trim() ||
      direction.trim() ||
      'Pratinjau interaktif antarmuka utama yang diturunkan langsung dari DESIGN.md & PRD.'
  );

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle} · Live Design Canvas</title>
<style>
  :root {
    --bg: ${preset.palette.bg};
    --surface: ${preset.palette.surface};
    --ink: ${preset.palette.ink};
    --muted: ${preset.palette.muted};
    --line: ${preset.palette.border};
    --accent: ${preset.palette.accent};
    --accent-hover: ${preset.palette.accentHover};
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: 'Instrument Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    line-height: 1.5;
  }
  .shell {
    max-width: 960px;
    margin: 0 auto;
    padding: 20px 18px 40px;
  }
  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }
  .brand {
    font-weight: 700;
    font-size: 1rem;
    letter-spacing: -0.02em;
  }
  .tag {
    display: inline-block;
    padding: 3px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .hero {
    padding: 24px 0 20px;
  }
  .hero h1 {
    margin: 0 0 8px;
    font-size: clamp(1.5rem, 3vw, 2.1rem);
    line-height: 1.15;
    letter-spacing: -0.025em;
  }
  .hero p {
    margin: 0;
    color: var(--muted);
    max-width: 60ch;
    font-size: 0.94rem;
  }
  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 12px;
    margin: 18px 0 22px;
  }
  .metric-card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 14px 16px;
  }
  .metric-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--muted);
  }
  .metric-val {
    display: block;
    margin-top: 6px;
    font-size: 1.4rem;
    font-weight: 700;
  }
  .panel {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 16px;
  }
  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  .tabs {
    display: inline-flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .tab {
    min-height: 36px;
    padding: 6px 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .tab.is-active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .cta {
    min-height: 38px;
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .cta:hover { background: var(--accent-hover); }
  .rows {
    display: grid;
    gap: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .row small { color: var(--muted); display: block; font-size: 12px; }
  .amount { font-weight: 700; font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <span class="brand">${safeTitle}</span>
      <span class="tag">${escapeHtmlText(preset.label)}</span>
    </header>
    <section class="hero">
      <h1>Ringkasan aktivitas hari ini</h1>
      <p>${safeSubtitle}</p>
    </section>
    <section class="metrics">
      <div class="metric-card">
        <span class="metric-label">Total Bulan Ini</span>
        <strong class="metric-val" id="total-val">Rp 1.240.000</strong>
      </div>
      <div class="metric-card">
        <span class="metric-label">Batas Mingguan</span>
        <strong class="metric-val">68% terpakai</strong>
      </div>
      <div class="metric-card">
        <span class="metric-label">Catatan Tercatat</span>
        <strong class="metric-val" id="count-val">3 item</strong>
      </div>
    </section>
    <section class="panel">
      <div class="panel-head">
        <div class="tabs" role="tablist">
          <button class="tab is-active" data-filter="all" type="button">Semua</button>
          <button class="tab" data-filter="makan" type="button">Makan</button>
          <button class="tab" data-filter="kuliah" type="button">Kuliah</button>
        </div>
        <button class="cta" id="add-sample" type="button">+ Catat cepat</button>
      </div>
      <div class="rows" id="list"></div>
    </section>
  </div>
  <script>
    var items = [
      { title: 'Makan siang kantin', cat: 'makan', date: 'Hari ini, 12:15', amount: 22000 },
      { title: 'Print tugas praktikum', cat: 'kuliah', date: 'Hari ini, 09:40', amount: 15000 },
      { title: 'Kopi belajar malam', cat: 'makan', date: 'Kemarin, 20:10', amount: 18000 }
    ];
    var filter = 'all';
    function render() {
      var list = document.getElementById('list');
      var filtered = items.filter(function(i) { return filter === 'all' || i.cat === filter; });
      list.textContent = '';
      filtered.forEach(function(i) {
        var row = document.createElement('div');
        row.className = 'row';
        var info = document.createElement('div');
        var title = document.createElement('strong');
        title.textContent = i.title;
        var meta = document.createElement('small');
        meta.textContent = i.date + ' · ' + i.cat;
        info.appendChild(title);
        info.appendChild(meta);
        var amount = document.createElement('span');
        amount.className = 'amount';
        amount.textContent = 'Rp ' + i.amount.toLocaleString('id-ID');
        row.appendChild(info);
        row.appendChild(amount);
        list.appendChild(row);
      });
      document.getElementById('count-val').textContent = items.length + ' item';
    }
    document.querySelectorAll('.tab').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('.tab').forEach(function(b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        filter = btn.getAttribute('data-filter');
        render();
      });
    });
    document.getElementById('add-sample').addEventListener('click', function() {
      items.unshift({ title: 'Catatan cepat baru', cat: 'kuliah', date: 'Baru saja', amount: 12000 });
      render();
    });
    render();
  </script>
</body>
</html>`;
}

