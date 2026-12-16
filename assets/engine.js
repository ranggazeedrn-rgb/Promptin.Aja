(function () {
  'use strict';

  const PA = window.Promptin;

  const PITCH = {
    'web-crud': 'membantu pengguna mencatat, mencari, dan memahami data penting tanpa langkah manual yang berulang.',
    'mobile-app': 'membantu pengguna menyelesaikan tugas singkat langsung dari ponsel, bahkan saat koneksi tidak stabil.',
    'landing-page': 'menjelaskan satu penawaran dengan jelas dan mengarahkan pengunjung ke satu tindakan utama.',
    'chatbot': 'menjawab pertanyaan berulang secara konsisten dan mengarahkan pengguna ke langkah berikutnya yang tepat.'
  };

  const FLOW_NOTES = {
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
    'chatbot': [
      'Bot harus mengakui ketidaktahuan dan menawarkan eskalasi alih-alih mengarang jawaban.',
      'Indikator memproses harus terlihat selama jawaban disusun atau dialirkan.',
      'Pengguna harus bisa memulai percakapan baru dan menyalin jawaban yang berguna.'
    ]
  };

  const TECH_NOTES = {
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
    'chatbot': [
      'API key provider hanya berada di backend dan tidak pernah dikirim ke frontend.',
      'Batasi panjang input, jumlah pesan per hari, dan panjang jawaban untuk menjaga biaya.',
      'Catat status, latensi, dan jumlah token tanpa menyimpan data pribadi pengguna.'
    ]
  };

  const DATA_RULES = {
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
    'chatbot': [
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

  const STACK_SHORT = {
    'web-crud': 'React, TypeScript, Vite, Tailwind CSS, serta backend Express atau Cloud Functions dengan Firestore atau Postgres',
    'mobile-app': 'React Native, Expo, TypeScript, penyimpanan lokal SQLite atau AsyncStorage, serta backend API ringan',
    'landing-page': 'Astro atau Next.js, TypeScript, Tailwind CSS, dan endpoint form di Vercel atau Cloud Run',
    'chatbot': 'Next.js atau React, TypeScript, Tailwind CSS, gateway AI di Express atau Cloud Functions, dan Postgres atau Firestore'
  };

  const TYPE_TASKS = {
    'web-crud': [
      {
        title: 'Siapkan model data dan penyimpanan',
        tag: '[DATA]',
        body: 'Buat lapisan data untuk proyek ini.\n\nLingkup:\n- Buat model users, records, dan activityLogs sesuai bagian Struktur data di PRD.\n- Siapkan akses database hanya dari backend. Jangan menaruh kredensial database di kode frontend.\n- Buat fungsi dasar untuk membuat, membaca, mengubah, dan menghapus records serta mencatat perubahan ke activityLogs.\n- Tambahkan data contoh hanya bila diperlukan untuk pengujian lokal, lalu beri cara menghapusnya.\n\nBatasan:\n- Jangan membuat antarmuka produk di task ini.\n- Validasi field wajib di lapisan data: judul, status, dan pemilik records.\n\nKriteria selesai:\n- Operasi CRUD dasar berhasil diuji dari sisi backend atau skrip uji.\n- Input yang tidak valid ditolak dengan pesan yang jelas.'
      },
      {
        title: 'Bangun autentikasi dan pembatasan akses',
        tag: '[AKSES]',
        body: 'Tambahkan akun dan batas akses untuk proyek ini.\n\nLingkup:\n- Buat alur daftar, masuk, dan keluar dengan penyedia autentikasi yang dipilih di PRD.\n- Lindungi halaman dasbor dan endpoint data agar hanya bisa diakses pengguna yang sudah masuk.\n- Pastikan setiap records terikat pada pemiliknya dan pengguna tidak bisa membaca atau mengubah data milik orang lain.\n- Tampilkan keadaan memuat dan pesan error yang jelas saat proses autentikasi gagal.\n\nBatasan:\n- Jangan menyimpan kata sandi atau token di kode sumber.\n- Jangan membuka data provider atau log pemakaian untuk pengguna umum.\n\nKriteria selesai:\n- Pengguna tanpa sesi diarahkan ke halaman masuk.\n- Permintaan data tanpa izin ditolak oleh server.'
      },
      {
        title: 'Bangun alur CRUD utama',
        tag: '[ALUR]',
        body: 'Bangun alur utama aplikasi dari awal sampai akhir.\n\nLingkup:\n- Buat beranda berisi ringkasan jumlah data dan daftar records terbaru.\n- Buat form tambah dan ubah data dengan validasi yang jelas serta tombol simpan yang mencegah kiriman ganda.\n- Buat aksi hapus dengan konfirmasi.\n- Tambahkan pencarian, filter status atau tanggal, dan pengurutan pada daftar data.\n- Setelah data berubah, perbarui daftar dan ringkasan tanpa perlu memuat ulang halaman secara manual.\n\nBatasan:\n- Fokus hanya pada fitur Must di PRD. Jangan menambah ekspor, impor, atau papan kanban di task ini.\n\nKriteria selesai:\n- Pengguna dapat menambah, mencari, mengubah, dan menghapus data melalui alur utama tanpa langkah buntu.'
      }
    ],
    'mobile-app': [
      {
        title: 'Siapkan penyimpanan lokal dan antrean sinkronisasi',
        tag: '[DATA]',
        body: 'Buat lapisan data lokal untuk aplikasi ponsel ini.\n\nLingkup:\n- Buat model lokal users, items, dan reminders sesuai bagian Struktur data di PRD.\n- Simpan data di penyimpanan perangkat dan pastikan data yang sudah ada tetap terbaca saat offline.\n- Buat antrean perubahan lokal dengan status sinkronisasi untuk items, misalnya synced, pending, atau conflict.\n- Tambahkan data contoh hanya untuk pengujian lokal dan jangan memakai data pribadi nyata.\n\nBatasan:\n- Jangan membangun backend atau layar utama di task ini.\n- Jangan mengandalkan koneksi internet untuk membaca data yang sudah tersimpan.\n\nKriteria selesai:\n- Data tetap tampil setelah aplikasi ditutup dan dibuka kembali tanpa koneksi.\n- Perubahan lokal tercatat di antrean dengan status yang benar.'
      },
      {
        title: 'Bangun autentikasi dan sinkronisasi akun',
        tag: '[AKSES]',
        body: 'Tambahkan akun dan sinkronisasi data untuk aplikasi ponsel ini.\n\nLingkup:\n- Buat layar daftar, masuk, dan keluar. Simpan token di penyimpanan aman perangkat, bukan di penyimpanan biasa.\n- Hubungkan antrean lokal ke endpoint sinkronisasi. Kirim perubahan saat online lalu perbarui status setiap item.\n- Tangani konflik secara sederhana: perubahan dengan waktu terbaru yang tersimpan dipakai, dan beri penanda bila item perlu ditinjau pengguna.\n- Tampilkan status online atau offline serta pesan error yang jelas.\n\nBatasan:\n- Jangan menaruh rahasia server di aplikasi.\n- Jangan menghapus data lokal yang belum tersinkron saat pengguna keluar.\n\nKriteria selesai:\n- Perubahan yang dibuat saat offline tersinkron setelah koneksi kembali.\n- Pengguna tanpa sesi diarahkan ke layar masuk sebelum mengakses data akun.'
      },
      {
        title: 'Bangun alur utama di ponsel',
        tag: '[ALUR]',
        body: 'Bangun alur utama aplikasi dari layar awal sampai tugas selesai.\n\nLingkup:\n- Buat layar awal yang menampilkan tugas utama dan tombol aksi utama berukuran besar.\n- Buat alur item dari membuat, melihat detail, mengubah status, sampai menghapus. Kasus umum harus selesai dalam maksimal empat ketukan.\n- Simpan setiap perubahan otomatis dan tampilkan penanda status sinkronisasi.\n- Tambahkan pengingat lokal opsional untuk item yang memiliki remindAt.\n- Pastikan alur nyaman dipakai satu tangan dan tetap berfungsi saat offline.\n\nBatasan:\n- Jangan mengerjakan widget, mode gelap, atau berbagi ringkasan di task ini.\n\nKriteria selesai:\n- Pengguna dapat menyelesaikan tugas utama dari layar awal sampai hasil tersimpan, baik saat online maupun offline.'
      }
    ],
    'landing-page': [
      {
        title: 'Siapkan struktur konten dan data lead',
        tag: '[KONTEN]',
        body: 'Siapkan fondasi konten dan data untuk halaman kampanye ini.\n\nLingkup:\n- Susun konten halaman dari PRD: hero berisi headline, penjelasan singkat, dan satu CTA; manfaat; bukti yang tersedia; FAQ; serta form.\n- Buat model leads berisi name, contact, message, source, dan createdAt, lalu siapkan endpoint penerimaan form.\n- Jangan mengarang testimoni, jumlah pelanggan, atau klaim tanpa sumber. Jika bukti belum tersedia, siapkan tempat kosong yang jelas untuk diisi pemilik produk.\n- Definisikan aturan validasi field form.\n\nBatasan:\n- Jangan membuat dasbor akun, blog, atau keranjang belanja.\n\nKriteria selesai:\n- Setiap bagian halaman memiliki konten yang bisa ditelusuri sumbernya.\n- Endpoint form siap menerima dan memvalidasi data lead.'
      },
      {
        title: 'Bangun form tindakan utama',
        tag: '[FORM]',
        body: 'Bangun form untuk satu tindakan utama halaman ini.\n\nLingkup:\n- Buat form singkat sesuai CTA dengan label nyata, atribut autocomplete, dan pesan bantuan yang jelas.\n- Validasi input di klien dan server. Tolak kiriman kosong atau tidak valid dengan pesan di dekat kolom.\n- Cegah kiriman ganda, lindungi endpoint dengan rate limit sederhana, dan jangan menampilkan data kontak di halaman publik.\n- Tampilkan keadaan mengirim, sukses, dan gagal. Pada keadaan sukses, jelaskan langkah berikutnya tanpa menjanjikan respons instan bila belum ada.\n\nBatasan:\n- Jangan menambah langkah pembayaran atau keranjang belanja.\n- Jangan menampilkan nomor kontak pribadi pengunjung di halaman.\n\nKriteria selesai:\n- Form berhasil mengirim data ke endpoint dan data tersimpan.\n- Pengguna melihat konfirmasi yang jelas setelah pengiriman berhasil.'
      },
      {
        title: 'Bangun hero, manfaat, bukti, dan FAQ',
        tag: '[HALAMAN]',
        body: 'Bangun tampilan utama halaman kampanye ini.\n\nLingkup:\n- Buat bagian hero dengan headline utama dari PRD, penjelasan singkat, dan satu tombol CTA yang mengarah ke form.\n- Tampilkan tiga manfaat utama secara konkret, lalu bagian bukti yang hanya memuat informasi terverifikasi.\n- Buat FAQ untuk keberatan utama calon pengguna dan navigasi yang tidak bersaing dengan CTA.\n- Optimalkan gambar dan font agar konten hero tampil cepat pada koneksi 4G.\n\nBatasan:\n- Jangan menambah carousel berat, pop-up otomatis, atau beberapa CTA yang bersaing.\n- Jangan menulis testimoni atau angka yang tidak punya sumber.\n\nKriteria selesai:\n- Halaman dapat dipahami dalam beberapa detik pertama.\n- CTA mudah ditemukan di ponsel dan desktop, dan tidak ada klaim tanpa sumber.'
      }
    ],
    'chatbot': [
      {
        title: 'Siapkan basis pengetahuan dan log percakapan',
        tag: '[PENGETAHUAN]',
        body: 'Siapkan sumber pengetahuan dan lapisan data untuk chatbot ini.\n\nLingkup:\n- Kumpulkan pertanyaan umum yang sudah diverifikasi pemilik produk ke berkas Markdown atau tabel FAQ. Jangan mengisi pengetahuan dengan asumsi.\n- Buat fungsi pemotongan dan pencarian sederhana untuk menemukan potongan pengetahuan yang relevan.\n- Buat model conversations, messages, feedback, dan quotas sesuai PRD.\n- Tandai jawaban yang tidak menemukan potongan pengetahuan yang relevan sebagai belum tahu, bukan dikarang.\n\nBatasan:\n- Jangan memanggil model AI di task ini.\n- Jangan memakai data pribadi nyata di contoh log.\n\nKriteria selesai:\n- Pertanyaan uji yang ada di basis pengetahuan mengembalikan potongan yang relevan.\n- Pertanyaan di luar cakupan ditandai tidak ditemukan.'
      },
      {
        title: 'Bangun gateway AI di backend',
        tag: '[GATEWAY]',
        body: 'Bangun endpoint backend yang menghubungkan chatbot ke provider AI.\n\nLingkup:\n- Buat endpoint backend yang memanggil provider OpenAI-compatible. Simpan API key hanya di variabel lingkungan server.\n- Batasi panjang input, jumlah pesan per pengguna per hari, dan panjang jawaban.\n- Jika provider gagal, terkena limit, atau timeout, coba provider berikutnya sesuai urutan prioritas lalu catat status, latensi, dan token ke log.\n- Jika semua provider gagal, kembalikan pesan "Server sedang sibuk, coba lagi sebentar." tanpa membocorkan detail internal.\n\nBatasan:\n- Jangan pernah mengirim API key ke frontend.\n- Jangan mengeksekusi instruksi pengguna sebagai perintah sistem.\n\nKriteria selesai:\n- Endpoint mengembalikan jawaban hanya dari konteks yang disetujui.\n- Kuota ditegakkan di server dan kegagalan provider tertangani dengan pesan yang ramah.'
      },
      {
        title: 'Bangun antarmuka obrolan dan alur jawaban',
        tag: '[OBROLAN]',
        body: 'Bangun antarmuka obrolan untuk chatbot ini.\n\nLingkup:\n- Buat halaman obrolan dengan riwayat pesan, indikator memproses, dan kolom input yang nyaman di ponsel.\n- Tampilkan pertanyaan saran di awal percakapan dan tombol eskalasi ke kontak resmi saat bot tidak yakin atau pengguna meminta bantuan manusia.\n- Tampilkan peringatan singkat agar pengguna tidak memasukkan data rahasia sebelum mulai menulis.\n- Hubungkan antarmuka ke endpoint gateway, lalu tangani keadaan kosong, memuat, error, dan coba lagi.\n- Pastikan jawaban yang memiliki rujukan menampilkan sumbernya dengan jelas.\n\nBatasan:\n- Jangan menambah panggilan suara, pembayaran, atau integrasi tiket internal di task ini.\n\nKriteria selesai:\n- Pengguna dapat mengirim pertanyaan, membaca jawaban atau eskalasi, dan memulai percakapan baru tanpa kehilangan kendali.'
      }
    ]
  };

  /* ---------- Text helpers ---------- */

  function cleanText(value) {
    return String(value == null ? '' : value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[`*_~#]/g, '')
      .trim();
  }

  function asSentence(value, max) {
    let s = cleanText(value);
    if (!s) return '';
    if (max && s.length > max) s = PA.truncate(s, max);
    if (!/[.!?]$/.test(s)) s += '.';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function toBullets(items) {
    return items.map(function (item) { return '- ' + item; }).join('\n');
  }

  function toNumbered(items) {
    return items.map(function (item, index) { return (index + 1) + '. ' + item; }).join('\n');
  }

  function instructionBlock(instruction) {
    const text = cleanText(instruction);
    if (!text) return '';
    return '### Arahan revisi\n' + asSentence(text, 240) + '\n\n';
  }

  function deriveTitle(idea, typeId) {
    const type = PA.PROJECT_TYPES[typeId] || PA.PROJECT_TYPES['web-crud'];
    const text = cleanText(idea);
    if (!text) return 'Rencana ' + type.noun;
    const first = (text.split(/[.!?]/)[0] || text).trim();
    let title = first;
    if (title.length > 62) {
      const cut = title.slice(0, 62);
      const lastSpace = cut.lastIndexOf(' ');
      title = (lastSpace > 28 ? cut.slice(0, lastSpace) : cut).trim();
    }
    title = title.replace(/[,;:]+$/g, '').trim();
    if (!title) return 'Rencana ' + type.noun;
    return title.charAt(0).toUpperCase() + title.slice(1);
  }

  function answerToSteps(raw) {
    const text = cleanText(raw);
    if (!text) return [];
    return text
      .split(/[\n;]+|,\s*(?:lalu\s+|kemudian\s+)?|\s+(?:lalu|kemudian)\s+/i)
      .map(function (part) {
        return part.replace(/^(lalu|kemudian|setelah itu)\s+/i, '').replace(/[.!?]+$/g, '').trim();
      })
      .filter(function (part) { return part.length >= 3; })
      .slice(0, 8)
      .map(function (part) { return part.charAt(0).toUpperCase() + part.slice(1); });
  }

  /* ---------- Section composer ---------- */

  function buildSectionContent(sectionId, ctx, options) {
    const opts = options || {};
    const v = Math.abs(Number(opts.variant) || 0);
    const type = ctx.type;
    const title = ctx.title;
    const idea = cleanText(ctx.idea);
    const answers = ctx.answers || {};
    const intro = instructionBlock(opts.instruction);

    function ans(id) { return cleanText(answers[id]); }
    function pick(list) { return list[v % list.length]; }

    switch (sectionId) {
      case 'ringkasan': {
        const openings = [
          '**' + title + '** adalah ' + type.noun + ' yang ' + PITCH[type.id],
          '**' + title + '** dirancang sebagai ' + type.noun + ' untuk ' + PITCH[type.id],
          'Tujuan utama **' + title + '** adalah menjadi ' + type.noun + ' yang ' + PITCH[type.id]
        ];
        let out = pick(openings) + '\n\n### Ide awal\n"' + idea + '"\n\n### Tujuan\n' + toBullets(type.goals);
        if (ans('audience')) out += '\n\n### Pengguna sasaran\n' + asSentence(ans('audience'), 420);
        if (ans('mustFeatures')) out += '\n\n### Prioritas dari klarifikasi\n' + asSentence(ans('mustFeatures'), 420);
        out += '\n\n### Fokus versi pertama\n' + pick(FOCUS_LINES);
        return intro + out;
      }

      case 'masalah': {
        const openings = [
          'Masalah utama yang ingin diselesaikan adalah pekerjaan yang berulang, rawan keliru, dan sulit dipantau.',
          'Tanpa alur yang jelas, pekerjaan yang sama terus diulang dengan hasil yang sulit dipercaya.',
          'Pengguna membutuhkan cara yang lebih sederhana untuk menyelesaikan tugas inti tanpa menambah beban langkah manual.'
        ];
        return intro + pick(openings) + '\n\n' + type.problemIntro + '\n\n### Masalah yang terlihat\n' + toBullets(type.problems) + '\n\n### Dampak jika dibiarkan\n' + pick(IMPACT_LINES);
      }

      case 'persona': {
        const openings = [
          'Ada dua kelompok pengguna yang perlu dilayani agar alur utama tetap fokus dan mudah diuji.',
          'Persona berikut merangkum siapa yang memakai produk setiap hari dan siapa yang meninjau hasilnya.'
        ];
        let out = pick(openings);
        type.personas.forEach(function (persona) {
          out += '\n\n### ' + persona.name + '\n**Peran:** ' + persona.role + '\n\n**Tujuan:** ' + persona.goals + '\n\n**Kebutuhan utama:** ' + persona.needs;
        });
        if (ans('audience')) out += '\n\n### Pengguna sasaran dari klarifikasi\n' + asSentence(ans('audience'), 420);
        return intro + out;
      }

      case 'fitur': {
        const openings = [
          'Fitur disusun dengan prioritas MoSCoW agar tim tahu apa yang wajib selesai lebih dulu dan apa yang boleh menunggu.',
          'Daftar berikut membagi fitur ke dalam empat tingkat prioritas. Mulai dari Must, lalu tambahkan Should dan Could hanya jika kapasitas masih cukup.',
          'Setiap fitur diberi label prioritas. Jika waktu pengerjaan menyempit, fitur Must tetap menjadi batas minimum yang harus berfungsi.'
        ];
        const must = type.features.must.slice();
        if (ans('mustFeatures')) must.unshift('**Fitur kunci dari klarifikasi:** ' + asSentence(ans('mustFeatures'), 420));
        const out = pick(openings) +
          '\n\n### Must (wajib)\n' + toBullets(must) +
          '\n\n### Should (sebaiknya)\n' + toBullets(type.features.should) +
          '\n\n### Could (bisa nanti)\n' + toBullets(type.features.could) +
          "\n\n### Won't (tidak di versi ini)\n" + toBullets(type.features.wont);
        return intro + out;
      }

      case 'alur': {
        const openings = [
          'Alur pengguna menggambarkan perjalanan dari membuka ' + type.noun + ' sampai tugas utama selesai.',
          'Urutan berikut menjadi acuan saat membangun layar dan logika. Fokuskan versi pertama pada alur utama ini.',
          'Setiap langkah di bawah harus bisa diselesaikan tanpa bantuan manual. Alur pendukung boleh menyusul.'
        ];
        const rawFlow = ans('mainFlow');
        const parsed = rawFlow ? answerToSteps(rawFlow) : [];
        const useParsed = parsed.length >= 2;
        const steps = useParsed ? parsed : type.flow;
        let out = pick(openings) + '\n\n### ' + (useParsed ? 'Alur utama dari klarifikasi' : 'Alur utama') + '\n' + toNumbered(steps);
        if (rawFlow && !useParsed) out += '\n\n**Catatan alur:** ' + asSentence(rawFlow, 420);
        out += '\n\n### Titik kritis\n' + toBullets(FLOW_NOTES[type.id]);
        return intro + out;
      }

      case 'teknis': {
        const openings = [
          'Tech stack dipilih agar mudah dikerjakan, cukup untuk kebutuhan versi pertama, dan tidak menambah beban biaya yang tidak perlu.',
          'Rekomendasi teknis berikut mengutamakan alur yang sederhana dan dapat diuji. Ganti komponennya hanya jika ada alasan yang jelas.',
          'Bagian ini menjadi titik awal diskusi teknis. Semua layanan yang dipilih harus mendukung tujuan di bagian Ringkasan dan batasan di bagian Asumsi.'
        ];
        let out = pick(openings) + '\n\n### Tech stack yang disarankan\n' + toBullets(type.stack);
        if (ans('platform')) out += '\n\n### Platform dan akses\n' + asSentence(ans('platform'), 420);
        if (ans('constraints')) out += '\n\n### Batasan yang dihormati\n' + asSentence(ans('constraints'), 420);
        out += '\n\n### Prinsip implementasi\n' + toBullets(TECH_NOTES[type.id]);
        return intro + out;
      }

      case 'data': {
        const openings = [
          'Struktur data dibuat sesederhana mungkin, tetapi cukup untuk mendukung alur utama, pembatasan akses, dan pencatatan pemakaian.',
          'Entitas berikut mencakup data minimum yang perlu disimpan. Tambahkan kolom hanya jika ada kebutuhan alur yang jelas.'
        ];
        let out = pick(openings) + '\n\n### Entitas utama\n' + toBullets(type.data) + '\n\n### Aturan data\n' + toBullets(DATA_RULES[type.id]);
        if (ans('constraints')) out += '\n\n### Catatan dari klarifikasi\n' + asSentence(ans('constraints'), 420);
        return intro + out;
      }

      case 'nonfungsional': {
        const openings = [
          'Kebutuhan non-fungsional memastikan produk tidak hanya berfungsi, tetapi juga cepat, aman, dan nyaman dipakai.',
          'Selain fitur, versi pertama perlu memenuhi standar performa, keamanan, aksesibilitas, dan responsivitas berikut.'
        ];
        const nfr = type.nfr.slice();
        if (ans('constraints')) nfr.push('**Batasan tambahan dari klarifikasi:** ' + asSentence(ans('constraints'), 360));
        return intro + pick(openings) + '\n\n' + toBullets(nfr);
      }

      case 'outscope': {
        const openings = [
          'Bagian ini melindungi versi pertama dari perluasan ruang lingkup. Hal yang tidak tercantum di bawah tetap boleh diusulkan, tetapi tidak dikerjakan tanpa persetujuan.',
          'Daftar Out of scope sengaja ditulis eksplisit agar AI coding tidak menambah fitur yang tidak diminta.'
        ];
        const scope = type.outOfScope.slice();
        if (ans('outOfScope')) scope.unshift('**Dari klarifikasi:** ' + asSentence(ans('outOfScope'), 420));
        return intro + pick(openings) + '\n\n### Tidak dikerjakan di versi pertama\n' + toBullets(scope) + '\n\n### Penjaga ruang lingkup\n' + pick(SCOPE_GUARD);
      }

      case 'asumsi': {
        const openings = [
          'Asumsi berikut perlu dikonfirmasi sebelum pengembangan dimulai. Jika salah satu tidak berlaku, jadwal atau ruang lingkup perlu ditinjau ulang.',
          'Daftar ini mencatat hal yang dianggap benar dan risiko utama yang harus diantisipasi sejak awal.'
        ];
        const assumptions = type.assumptions.slice();
        if (ans('platform')) assumptions.push('**Platform yang disebut pengguna:** ' + asSentence(ans('platform'), 300));
        if (ans('constraints')) assumptions.push('**Batasan yang sudah pasti:** ' + asSentence(ans('constraints'), 300));
        return intro + pick(openings) + '\n\n### Asumsi\n' + toBullets(assumptions) + '\n\n### Risiko dan mitigasi\n' + toBullets(type.risks);
      }

      default:
        return intro + 'Bagian ini belum memiliki isi.';
    }
  }

  function cloneSections(sections) {
    return (sections || []).map(function (section) {
      return { id: section.id, title: section.title, content: section.content };
    });
  }
  PA.cloneSections = cloneSections;

  function buildPrdFromDraft(draft, options) {
    const opts = options || {};
    const type = PA.PROJECT_TYPES[draft.projectType] || PA.PROJECT_TYPES['web-crud'];
    const answers = draft.answers && typeof draft.answers === 'object' ? draft.answers : {};
    const title = opts.title || deriveTitle(draft.idea, type.id);
    const ctx = { title: title, idea: draft.idea || '', type: type, answers: answers };
    const sections = PA.SECTION_DEFS.map(function (def) {
      return { id: def.id, title: def.title, content: buildSectionContent(def.id, ctx, { variant: 0 }) };
    });
    const now = new Date().toISOString();
    const sample = Boolean(opts.sample);
    const prd = {
      id: sample ? 'sample' : PA.uid('prd'),
      title: title,
      projectType: type.id,
      idea: cleanText(draft.idea || ''),
      answers: JSON.parse(JSON.stringify(answers)),
      skipped: JSON.parse(JSON.stringify(draft.skipped || {})),
      sections: sections,
      currentVersion: 1,
      versions: [{
        n: 1,
        label: 'Versi 1',
        note: 'PRD pertama dari ide dan klarifikasi',
        createdAt: now,
        sections: cloneSections(sections)
      }],
      createdAt: now,
      updatedAt: now,
      sample: sample
    };
    return prd;
  }
  PA.buildPrdFromDraft = buildPrdFromDraft;

  PA.SAMPLE_ANSWERS = {
    audience: 'Mahasiswa yang ingin tahu ke mana uang bulanannya pergi dan biasanya mencatat pengeluaran di catatan HP.',
    mustFeatures: 'Tambah pengeluaran dengan kategori, atur batas budget bulanan, dan lihat ringkasan mingguan; yang paling penting adalah input yang cepat.',
    mainFlow: 'Buka beranda, tambah pengeluaran, pilih kategori, isi nominal, simpan, lalu lihat ringkasan mingguan di beranda.',
    platform: 'Browser di HP dan desktop, perlu akun agar data bisa dibuka lagi di perangkat lain.',
    constraints: 'Rilis dua minggu, biaya gratis, pakai Firebase, dan jangan minta data sensitif seperti nomor kartu.',
    outOfScope: 'Integrasi rekening bank, sinkronisasi real-time, dan aplikasi mobile native.'
  };

  let samplePrd = null;

  PA.getSamplePrd = function () {
    if (samplePrd) return samplePrd;
    samplePrd = buildPrdFromDraft({
      idea: PA.SAMPLE_IDEA,
      projectType: 'web-crud',
      answers: PA.SAMPLE_ANSWERS,
      skipped: {},
      sample: true
    }, {
      sample: true,
      title: 'Aplikasi Pencatat Pengeluaran Mahasiswa'
    });
    return samplePrd;
  };

  PA.regenerateSectionContent = function (prd, sectionId, instruction) {
    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const ctx = {
      title: prd.title,
      idea: prd.idea || '',
      type: type,
      answers: prd.answers || {}
    };
    const variant = (prd.versions ? prd.versions.length : 0) % 3;
    return buildSectionContent(sectionId, ctx, { variant: variant, instruction: instruction || '' });
  };

  /* ---------- Markdown rendering for PRD sections ---------- */

  function renderInline(text) {
    const codes = [];
    let s = PA.escapeHtml(text).replace(/`([^`]+)`/g, function (match, code) {
      codes.push(code);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\u0000(\d+)\u0000/g, function (match, index) {
      return '<code>' + codes[Number(index)] + '</code>';
    });
    return s;
  }

  PA.renderMarkdown = function (markdown) {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    let html = '';
    let paragraph = [];
    let listType = null;
    let listItems = [];

    function flushParagraph() {
      if (!paragraph.length) return;
      html += '<p>' + paragraph.map(renderInline).join(' ') + '</p>';
      paragraph = [];
    }

    function flushList() {
      if (!listType || !listItems.length) {
        listType = null;
        listItems = [];
        return;
      }
      html += '<' + listType + '>' + listItems.map(function (item) {
        return '<li>' + renderInline(item) + '</li>';
      }).join('') + '</' + listType + '>';
      listType = null;
      listItems = [];
    }

    lines.forEach(function (rawLine) {
      const line = rawLine.replace(/\s+$/g, '');
      const trimmed = line.trim();

      if (!trimmed) {
        flushParagraph();
        flushList();
        return;
      }

      const heading = trimmed.match(/^(#{3,4})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = heading[1].length === 3 ? 'h3' : 'h4';
        html += '<' + level + '>' + renderInline(heading[2]) + '</' + level + '>';
        return;
      }

      const unordered = trimmed.match(/^[-*]\s+(.+)$/);
      if (unordered) {
        flushParagraph();
        if (listType !== 'ul') {
          flushList();
          listType = 'ul';
        }
        listItems.push(unordered[1]);
        return;
      }

      const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
      if (ordered) {
        flushParagraph();
        if (listType !== 'ol') {
          flushList();
          listType = 'ol';
        }
        listItems.push(ordered[1]);
        return;
      }

      flushList();
      paragraph.push(trimmed);
    });

    flushParagraph();
    flushList();
    return html;
  };

  /* ---------- Export builders ---------- */

  function sectionMap(sections) {
    const map = {};
    (sections || []).forEach(function (section) { map[section.id] = section; });
    return map;
  }

  function describePrd(prd, sections) {
    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const ordered = (PA.SECTION_DEFS || []).map(function (def, index) {
      const found = (sections || []).find(function (s) { return s.id === def.id; });
      return {
        id: def.id,
        title: found ? found.title : def.title,
        content: found ? found.content : '',
        n: index + 1
      };
    });
    return { type: type, sections: ordered };
  }

  function buildPrdMarkdown(prd, sections, versionNumber) {
    const info = describePrd(prd, sections);
    const head = '# ' + prd.title + '\n\n' +
      '> Jenis proyek: ' + info.type.label + ' · Versi: ' + versionNumber + ' · Diperbarui: ' + PA.formatDateTime(prd.updatedAt) + '\n' +
      '> Dibuat dengan Promptin.Aja mode preview. Alur AI disimulasikan di browser.\n';
    const body = info.sections.map(function (section) {
      return '## ' + section.n + '. ' + section.title + '\n\n' + section.content.trim();
    }).join('\n\n');
    return head + '\n' + body + '\n';
  }

  function buildAgentsMarkdown(prd, sections, versionNumber) {
    const info = describePrd(prd, sections);
    const raw = sectionMap(info.sections);
    function get(id) { return raw[id] ? raw[id].content.trim() : ''; }
    return '# AGENTS.md\n\n' +
      'Panduan kerja untuk AI coding tools berdasarkan PRD **' + prd.title + '** (' + info.type.label + ', versi ' + versionNumber + ').\n\n' +
      '## Aturan wajib\n\n' +
      '- Baca ringkasan dan batas ruang lingkup di dokumen ini sebelum mengubah kode.\n' +
      '- Kerjakan satu task kecil dalam satu waktu. Jangan mencampur beberapa tahap dalam satu perubahan besar.\n' +
      '- Jangan menambah fitur di luar daftar Must, Should, Could, dan ketentuan Out of scope tanpa persetujuan.\n' +
      '- Jika kebutuhan ambigu, tanyakan dulu alih-alih menebak.\n' +
      '- Jaga perubahan tetap kecil, jelaskan rencana singkat, lalu laporkan hasil verifikasi dengan jujur.\n\n' +
      '## Ringkasan produk\n\n' + get('ringkasan') + '\n\n' +
      '## Daftar fitur\n\n' + get('fitur') + '\n\n' +
      '## Alur pengguna\n\n' + get('alur') + '\n\n' +
      '## Kebutuhan teknis\n\n' + get('teknis') + '\n\n' +
      '## Batas ruang lingkup\n\n' + get('outscope') + '\n\n' +
      '## Asumsi dan risiko\n\n' + get('asumsi') + '\n\n' +
      '---\n\nDibuat dengan Promptin.Aja mode preview. Alur AI disimulasikan di browser.\n';
  }

  function buildClaudeMarkdown(prd, sections, versionNumber) {
    const info = describePrd(prd, sections);
    const raw = sectionMap(info.sections);
    function get(id) { return raw[id] ? raw[id].content.trim() : ''; }
    return '# CLAUDE.md\n\n' +
      'Panduan kerja untuk Claude Code berdasarkan PRD **' + prd.title + '** (' + info.type.label + ', versi ' + versionNumber + ').\n\n' +
      '## Ringkasan proyek\n\n' + get('ringkasan') + '\n\n' +
      '## Perintah proyek\n\n' +
      '- Belum ada perintah yang terverifikasi dari PRD ini. Periksa package.json atau dokumentasi proyek sebelum menjalankan perintah build, test, atau lint.\n' +
      '- Jangan mengarang nama skrip. Jika daftar perintah belum tersedia, tanyakan dulu.\n\n' +
      '## Aturan pengembangan\n\n' +
      '- Mulai dari task terkecil dan selesaikan satu tahap sebelum lanjut ke tahap berikutnya.\n' +
      '- Ikuti batas ruang lingkup di bagian Out of scope. Jangan menambah fitur yang tidak diminta.\n' +
      '- Untuk perubahan antarmuka, tangani keadaan kosong, memuat, error, dan akses keyboard.\n' +
      '- Jangan menaruh rahasia, API key, atau token di kode frontend maupun log.\n' +
      '- Setelah mengubah kode, jelaskan berkas yang disentuh dan hasil pengecekan.\n\n' +
      '## Fokus fitur\n\n' + get('fitur') + '\n\n' +
      '## Batas ruang lingkup\n\n' + get('outscope') + '\n\n' +
      '## Catatan teknis\n\n' + get('teknis') + '\n\n' +
      '## Alur kerja yang disarankan\n\n' +
      '1. Baca bagian PRD yang relevan dengan task.\n' +
      '2. Rencanakan perubahan sekecil mungkin dan sebutkan berkas yang akan disentuh.\n' +
      '3. Implementasikan lalu uji alur utama dan kasus tepi.\n' +
      '4. Laporkan hasil, keterbatasan, dan risiko yang belum terverifikasi.\n\n' +
      '---\n\nDibuat dengan Promptin.Aja mode preview. Alur AI disimulasikan di browser.\n';
  }

  PA.buildExportDoc = function (kind, prd, sections, versionNumber) {
    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const version = Number(versionNumber) || prd.currentVersion || 1;
    if (kind === 'agents') {
      return {
        kind: kind,
        filename: 'AGENTS.md',
        label: 'AGENTS.md',
        description: 'Aturan kerja umum untuk AI coding tools, diturunkan dari PRD ' + type.label + '.',
        content: buildAgentsMarkdown(prd, sections, version)
      };
    }
    if (kind === 'claude') {
      return {
        kind: kind,
        filename: 'CLAUDE.md',
        label: 'CLAUDE.md',
        description: 'Panduan kerja untuk Claude Code, diturunkan dari PRD yang sama.',
        content: buildClaudeMarkdown(prd, sections, version)
      };
    }
    return {
      kind: 'prd',
      filename: 'PRD.md',
      label: 'PRD.md',
      description: 'Dokumen PRD lengkap dalam Markdown, siap ditempel ke editor atau repositori.',
      content: buildPrdMarkdown(prd, sections, version)
    };
  };

  /* ---------- Task prompt builder ---------- */

  function buildTaskPrompts(prd) {
    const type = PA.PROJECT_TYPES[prd.projectType] || PA.PROJECT_TYPES['web-crud'];
    const title = prd.title;
    const stack = STACK_SHORT[type.id];
    const typeTasks = TYPE_TASKS[type.id];

    const setup = {
      title: 'Siapkan fondasi proyek',
      tag: '[FONDASI]',
      body: 'Tugas: siapkan fondasi proyek untuk "' + title + '", sebuah ' + type.noun + ' yang dibuat berdasarkan PRD.\n\n' +
        'Lingkup:\n' +
        '- Buat proyek baru dengan stack yang disarankan PRD: ' + stack + '.\n' +
        '- Siapkan struktur folder dasar, konfigurasi lingkungan, dan skrip untuk menjalankan aplikasi.\n' +
        '- Tampilkan satu halaman atau layar kosong berisi judul "' + title + '" untuk memastikan aplikasi bisa dijalankan.\n\n' +
        'Batasan:\n' +
        '- Jangan membuat fitur produk apa pun di task ini.\n' +
        '- Jangan mengarang kredensial layanan. Gunakan variabel lingkungan dan catat nama variabel yang dibutuhkan.\n\n' +
        'Kriteria selesai:\n' +
        '- Aplikasi dapat dijalankan secara lokal dan halaman awal tampil tanpa error di konsol.'
    };

    const polish = {
      title: 'Rapikan antarmuka dan keadaan kosong',
      tag: '[TAMPILAN]',
      body: 'Lengkapi tampilan untuk "' + title + '" tanpa mengubah alur yang sudah berjalan.\n\n' +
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

    const harden = {
      title: 'Uji validasi, error, dan batas pemakaian',
      tag: '[PENGUJIAN]',
      body: 'Periksa dan perbaiki penanganan kasus bermasalah untuk "' + title + '".\n\n' +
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

    const release = {
      title: 'Audit akhir dan siapkan rilis',
      tag: '[RILIS]',
      body: 'Lakukan pemeriksaan akhir terhadap PRD untuk "' + title + '".\n\n' +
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

    const list = [setup].concat(typeTasks, [polish, harden, release]);

    return list.map(function (task, index) {
      const n = index + 1;
      const preamble = 'Kamu sedang mengerjakan Task ' + n + ' dari 7 untuk "' + title + '", sebuah ' + type.noun + '. Bekerja hanya pada lingkup task ini.\n\n';
      const closing = '\n\nSetelah selesai, laporkan berkas yang diubah, cara menguji hasilnya, dan hal yang belum terverifikasi.';
      return {
        n: n,
        num: String(n).padStart(2, '0'),
        title: task.title,
        tag: task.tag,
        text: preamble + task.body + closing
      };
    });
  }
  PA.buildTaskPrompts = buildTaskPrompts;
})();
