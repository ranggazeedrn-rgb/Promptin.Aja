(function () {
  'use strict';

  const PA = (window.Promptin = window.Promptin || {});

  PA.STORAGE_KEY = 'promptin-aja-preview-v1';

  PA.PROJECT_TYPE_ORDER = ['web-crud', 'mobile-app', 'landing-page', 'chatbot'];

  PA.PROJECT_TYPES = {
    'web-crud': {
      id: 'web-crud',
      label: 'Web CRUD',
      category: 'Aplikasi data',
      word: 'data',
      tone: 1,
      shortDesc: 'Dasbor dan aplikasi berbasis data.',
      desc: 'Untuk dasbor, inventaris, pencatatan, dan aplikasi yang bergantung pada data.',
      noun: 'aplikasi web',
      q1: 'Siapa pengguna utama yang akan mengelola data di aplikasi ini, dan apa yang biasanya mereka lakukan sebelum memakai aplikasi?',
      q1Placeholder: 'Contoh: staf gudang yang masih mencatat stok barang di spreadsheet terpisah.',
      q3: 'Mulai dari membuka aplikasi, langkah apa yang harus bisa diselesaikan pengguna tanpa bantuan?',
      q3Placeholder: 'Contoh: tambah barang, ubah stok, cari barang, lalu lihat barang yang stoknya menipis.',
      goals: [
        'Menyediakan satu tempat untuk mencatat dan mengubah data utama.',
        'Memangkas langkah manual yang saat ini dilakukan berulang.',
        'Menampilkan ringkasan yang bisa langsung dipakai untuk mengambil keputusan.'
      ],
      problemIntro: 'Pencatatan yang dilakukan manual atau tersebar di beberapa berkas membuat data sulit dipercaya dan memakan waktu saat dibutuhkan.',
      problems: [
        'Data penting tersebar di catatan, spreadsheet, atau pesan chat.',
        'Pengecekan status atau rekap harus dilakukan manual berulang kali.',
        'Tidak ada jejak perubahan yang jelas saat ada data yang keliru.'
      ],
      personas: [
        {
          name: 'Pengguna harian',
          role: 'Pencatat data',
          goals: 'Menyelesaikan pencatatan dengan cepat tanpa langkah berulang.',
          needs: 'Form ringkas, validasi jelas, dan daftar data yang mudah dicari.'
        },
        {
          name: 'Peninjau',
          role: 'Pemilik atau pengelola',
          goals: 'Melihat ringkasan dan menemukan data yang perlu ditindaklanjuti.',
          needs: 'Filter, status yang jelas, dan ringkasan yang bisa dipercaya.'
        }
      ],
      features: {
        must: [
          'Pengguna dapat membuat, melihat, mengubah, dan menghapus data utama lewat form dengan validasi yang jelas.',
          'Daftar data dapat dicari, diurutkan, dan difilter berdasarkan status atau tanggal.',
          'Ringkasan beranda menampilkan jumlah data dan status terbaru.',
          'Autentikasi dan pembatasan akses sehingga data hanya dapat dibuka oleh pengguna yang berhak.'
        ],
        should: [
          'Ekspor daftar data ke CSV untuk cadangan.',
          'Riwayat perubahan sederhana yang mencatat siapa mengubah data dan kapan.'
        ],
        could: [
          'Impor data awal dari CSV.',
          'Tampilan papan kanban selain tampilan tabel.'
        ],
        wont: [
          'Integrasi langsung dengan layanan pihak ketiga di luar kebutuhan inti.',
          'Kolaborasi real-time antar banyak tim.',
          'Aplikasi mobile native.'
        ]
      },
      flow: [
        'Pengguna membuka aplikasi dan masuk ke akunnya.',
        'Pengguna melihat ringkasan dan daftar data terbaru di beranda.',
        'Pengguna menekan tombol tambah, mengisi form, lalu menyimpan data.',
        'Data baru muncul di daftar dan memperbarui ringkasan.',
        'Pengguna mencari atau memfilter daftar untuk menemukan data tertentu.',
        'Pengguna membuka detail untuk mengubah atau menghapus data.'
      ],
      stack: [
        '**Frontend:** React, TypeScript, Vite, dan Tailwind CSS.',
        '**Backend:** Express atau Cloud Functions untuk validasi dan operasi yang tidak boleh berjalan di klien.',
        '**Database dan autentikasi:** Firestore atau Postgres terkelola dengan aturan akses per pengguna.',
        '**Hosting:** Cloud Run atau Vercel dengan pipeline deploy otomatis dari repositori.'
      ],
      data: [
        '**users:** `id`, `name`, `email`, `role`, `createdAt`.',
        '**records:** `id`, `ownerId`, `title`, `description`, `status`, `dueDate`, `createdAt`, `updatedAt`.',
        '**activityLogs:** `id`, `recordId`, `actorId`, `action`, `changedAt`.'
      ],
      nfr: [
        '**Performa:** daftar pertama tampil dalam dua detik pada koneksi 4G; aksi simpan selesai dalam satu detik.',
        '**Keamanan:** validasi input di klien dan server, aturan akses per pemilik data, serta peran yang dibatasi.',
        '**Aksesibilitas:** semua form dan tabel dapat dioperasikan dengan keyboard dan memiliki fokus yang terlihat.',
        '**Responsif:** tampilan tabel berubah menjadi daftar kartu di layar kecil tanpa kehilangan kolom penting.'
      ],
      outOfScope: [
        'Integrasi dengan sistem eksternal atau API pihak ketiga yang belum disebutkan.',
        'Kolaborasi real-time dan berbagi data publik.',
        'Aplikasi mobile native.',
        'Kustomisasi peran dan izin tingkat lanjut.'
      ],
      assumptions: [
        'Pengguna memiliki koneksi internet yang cukup stabil untuk memakai aplikasi berbasis web.',
        'Peran pengguna cukup satu jenis kecuali jawaban klarifikasi menyebutkan sebaliknya.',
        'Data awal dapat diisi manual; impor massal bukan kebutuhan MVP.'
      ],
      risks: [
        '**Ruang lingkup melebar:** kunci daftar Must dan tolak permintaan di luar Out of scope sampai MVP selesai.',
        '**Kualitas data rendah:** tambahkan validasi di form dan pesan kesalahan yang menjelaskan cara memperbaiki.',
        '**Akses tidak sah:** uji aturan akses per pengguna sebelum rilis dan jangan mengandalkan penyembunyian di frontend.'
      ]
    },

    'mobile-app': {
      id: 'mobile-app',
      label: 'Mobile App',
      category: 'Aplikasi ponsel',
      word: 'saku',
      tone: 2,
      shortDesc: 'Alur cepat untuk dipakai di ponsel.',
      desc: 'Untuk aplikasi di ponsel dengan alur cepat, layar sedikit, dan kebutuhan offline.',
      noun: 'aplikasi mobile',
      q1: 'Siapa yang akan membuka aplikasi ini di ponsel secara rutin, dan masalah apa yang ingin mereka selesaikan saat sedang bergerak?',
      q1Placeholder: 'Contoh: pekerja yang mencatat absensi dan pengeluaran lapangan dari lokasi berbeda.',
      q3: 'Apa tugas utama yang harus selesai dalam beberapa ketukan di ponsel, dari membuka aplikasi sampai hasilnya tersimpan?',
      q3Placeholder: 'Contoh: buka aplikasi, pilih proyek, foto struk, isi nominal, lalu simpan walau sedang offline.',
      goals: [
        'Membantu pengguna menyelesaikan satu tugas utama dalam beberapa ketukan.',
        'Menjaga pengalaman tetap nyaman di layar kecil dan saat koneksi tidak stabil.',
        'Menyimpan progres pengguna secara andal di perangkat.'
      ],
      problemIntro: 'Kebutuhan yang sebenarnya terjadi saat pengguna sedang bergerak sering tertunda karena alur di ponsel terlalu panjang atau bergantung pada koneksi.',
      problems: [
        'Tugas utama butuh terlalu banyak langkah atau berpindah aplikasi.',
        'Pengalaman di layar kecil terasa penuh dan sulit dipakai satu tangan.',
        'Progres hilang saat sinyal buruk atau aplikasi ditutup.'
      ],
      personas: [
        {
          name: 'Pengguna bergerak',
          role: 'Pengguna utama',
          goals: 'Menyelesaikan tugas singkat di sela aktivitas.',
          needs: 'Alur cepat, tombol besar, dan simpan otomatis.'
        },
        {
          name: 'Pengguna berulang',
          role: 'Pengguna setia',
          goals: 'Melihat kembali riwayat dan melanjutkan pekerjaan sebelumnya.',
          needs: 'Sinkronisasi akun dan notifikasi yang relevan.'
        }
      ],
      features: {
        must: [
          'Satu alur utama dari layar awal sampai tugas selesai dalam maksimal empat ketukan.',
          'Data tersimpan otomatis dan tetap bisa dibaca saat koneksi terputus.',
          'Notifikasi lokal untuk pengingat yang diatur pengguna.',
          'Autentikasi akun yang aman dan sinkronisasi data saat kembali online.'
        ],
        should: [
          'Mode gelap yang mengikuti pengaturan perangkat.',
          'Berbagi ringkasan hasil lewat menu bagikan bawaan sistem.'
        ],
        could: [
          'Widget layar utama untuk akses cepat.',
          'Dukungan tablet dengan tata letak dua panel.'
        ],
        wont: [
          'Aplikasi web desktop terpisah.',
          'Fitur sosial atau feed komunitas.',
          'Integrasi perangkat wearable.'
        ]
      },
      flow: [
        'Pengguna membuka aplikasi dan melihat tugas utama di layar awal.',
        'Jika belum masuk, pengguna mendaftar atau masuk dengan cepat.',
        'Pengguna mengikuti alur utama hingga selesai.',
        'Hasil tersimpan otomatis dan langsung terlihat di riwayat.',
        'Saat offline, perubahan disimpan lokal lalu disinkronkan ketika koneksi kembali.'
      ],
      stack: [
        '**Frontend:** React Native dengan Expo dan TypeScript.',
        '**State dan penyimpanan lokal:** Zustand untuk state aplikasi serta SQLite atau AsyncStorage untuk data offline.',
        '**Backend:** API ringan di Cloud Functions atau Express dengan autentikasi token.',
        '**Distribusi:** build internal lewat Expo EAS, lalu rilis ke TestFlight dan Google Play Console.'
      ],
      data: [
        '**users:** `id`, `displayName`, `email`, `createdAt`.',
        '**items:** `id`, `ownerId`, `title`, `notes`, `status`, `updatedAt`, `syncState`.',
        '**reminders:** `id`, `itemId`, `remindAt`, `isEnabled`.'
      ],
      nfr: [
        '**Performa:** layar awal tampil dalam dua detik di perangkat kelas menengah; animasi tetap 60 fps.',
        '**Offline:** data yang sudah pernah dimuat tetap dapat dibaca tanpa koneksi dan disinkronkan saat online.',
        '**Keamanan:** token disimpan di penyimpanan aman perangkat dan data pengguna dienkripsi saat transit.',
        '**Aksesibilitas:** ukuran target sentuh minimal 44px, dukungan pembaca layar, dan teks yang mengikuti pengaturan ukuran perangkat.'
      ],
      outOfScope: [
        'Versi web desktop untuk pengguna umum.',
        'Integrasi wearable atau perangkat IoT.',
        'Langganan berbayar dan pembelian di dalam aplikasi.',
        'Fitur komunitas dan berbagi publik.'
      ],
      assumptions: [
        'Aplikasi menargetkan iOS dan Android dengan satu basis kode.',
        'Pengguna memiliki perangkat dengan versi sistem operasi yang masih didukung.',
        'Fitur offline mencakup data yang sudah pernah dimuat, bukan pencarian data lama yang belum pernah disinkronkan.'
      ],
      risks: [
        '**Kompleksitas sinkronisasi:** mulai dari antrean perubahan lokal yang sederhana dan uji skenario konflik sebelum menambah fitur.',
        '**Performa di perangkat lama:** uji di perangkat kelas menengah sejak awal dan batasi animasi berat.',
        '**Penolakan rilis toko aplikasi:** siapkan kebijakan privasi dan alasan izin perangkat sejak awal.'
      ]
    },

    'landing-page': {
      id: 'landing-page',
      label: 'Landing Page',
      category: 'Halaman kampanye',
      word: 'kabar',
      tone: 3,
      shortDesc: 'Satu halaman, satu tindakan utama.',
      desc: 'Untuk satu halaman yang mengarahkan pengunjung ke satu tindakan.',
      noun: 'landing page',
      q1: 'Siapa calon pengguna yang harus diyakinkan oleh halaman ini, dan apa yang biasanya mereka cari sebelum menghubungi atau membeli?',
      q1Placeholder: 'Contoh: pemilik warung yang ingin tahu apakah aplikasi kasir ini cocok untuk satu toko.',
      q3: 'Setelah membaca halaman, tindakan utama apa yang harus dilakukan pengunjung, dan informasi apa yang perlu mereka isi?',
      q3Placeholder: 'Contoh: mengisi form demo berisi nama, nomor WhatsApp, dan jenis usaha.',
      goals: [
        'Menjelaskan penawaran utama dalam beberapa detik pertama.',
        'Mengarahkan pengunjung ke satu tindakan utama tanpa distraksi.',
        'Menjaga halaman tetap cepat dan mudah dibaca di ponsel.'
      ],
      problemIntro: 'Pengunjung yang datang dari iklan atau media sosial sering tidak menemukan jawaban yang mereka cari dan meninggalkan halaman sebelum memahami penawarannya.',
      problems: [
        'Pesan utama tidak langsung terbaca di layar pertama.',
        'Terlalu banyak tautan dan ajakan yang bersaing.',
        'Halaman lambat dimuat sehingga pengunjung pergi sebelum konten tampil.'
      ],
      personas: [
        {
          name: 'Pengunjung pertama',
          role: 'Calon pengguna',
          goals: 'Cepat memahami manfaat dan apakah penawaran ini cocok.',
          needs: 'Headline jelas, bukti yang relevan, dan tombol tindakan yang mudah ditemukan.'
        },
        {
          name: 'Pengunjung dari iklan',
          role: 'Trafik kampanye',
          goals: 'Mencocokkan janji iklan dengan isi halaman.',
          needs: 'Pesan yang konsisten dan form singkat.'
        }
      ],
      features: {
        must: [
          'Bagian hero berisi headline, penjelasan singkat, dan satu tombol tindakan utama.',
          'Bagian manfaat menjelaskan tiga nilai utama dengan bahasa konkret.',
          'Bagian bukti menampilkan informasi nyata yang tersedia, tanpa angka atau testimoni karangan.',
          'Form tindakan utama dengan validasi dan pesan sukses yang jelas.'
        ],
        should: [
          'Pertanyaan umum yang relevan dengan keberatan calon pengguna.',
          'Integrasi analitik untuk mengukur pengiriman form dan klik tombol utama.'
        ],
        could: [
          'Variasi konten hero untuk kampanye tertentu.',
          'Bagian perbandingan paket jika penawaran memiliki lebih dari satu pilihan.'
        ],
        wont: [
          'Blog atau pusat dokumentasi lengkap.',
          'Area masuk pengguna dan dasbor akun.',
          'Keranjang belanja dan pembayaran langsung di halaman.'
        ]
      },
      flow: [
        'Pengunjung membuka halaman dari tautan kampanye.',
        'Pengunjung membaca headline dan penjelasan singkat di layar pertama.',
        'Pengunjung menggulir untuk melihat manfaat dan bukti.',
        'Pengunjung menekan tombol tindakan utama.',
        'Pengunjung mengisi form singkat dan melihat pesan sukses.'
      ],
      stack: [
        '**Frontend:** Astro atau Next.js dengan TypeScript dan Tailwind CSS untuk halaman statis yang cepat.',
        '**Form:** validasi di klien, pengiriman ke endpoint server, dan notifikasi ke email atau spreadsheet internal.',
        '**Hosting:** Vercel atau Cloud Run dengan CDN dan domain kustom.',
        '**Analitik:** alat analitik ringan yang dimuat dengan skrip async setelah halaman tampil.'
      ],
      data: [
        '**leads:** `id`, `name`, `contact`, `message`, `source`, `createdAt`.',
        '**formEvents:** `id`, `eventName`, `source`, `occurredAt`.',
        '**content:** `sectionKey`, `headline`, `body`, `updatedAt` (opsional jika konten dikelola lewat file).'
      ],
      nfr: [
        '**Performa:** konten hero tampil dalam dua detik pada koneksi 4G; gambar utama dioptimalkan dan diberi ukuran tetap.',
        '**Keamanan:** form dilindungi rate limit dan validasi server; data kontak tidak ditampilkan di halaman publik.',
        '**Aksesibilitas:** urutan heading benar, kontras teks memenuhi AA, dan semua kontrol dapat dioperasikan dengan keyboard.',
        '**Responsif:** tata letak nyaman di lebar 360px sampai layar lebar tanpa geser horizontal.'
      ],
      outOfScope: [
        'Area akun pengguna dan dasbor pelanggan.',
        'Keranjang belanja dan pembayaran langsung.',
        'Blog dengan puluhan artikel dan taksonomi konten.',
        'A/B testing otomatis di luar satu variasi hero.'
      ],
      assumptions: [
        'Satu halaman berfokus pada satu penawaran dan satu tindakan utama.',
        'Konten dan bukti yang ditampilkan sudah diverifikasi pemilik produk.',
        'Form dikirim ke satu tujuan awal; integrasi CRM dapat ditambahkan nanti.'
      ],
      risks: [
        '**Pesan tidak jelas:** uji headline ke beberapa orang dari audiens target sebelum rilis.',
        '**Halaman lambat:** batasi gambar dan skrip pihak ketiga, ukur performa sebelum dan sesudah rilis.',
        '**Data palsu tampak meyakinkan:** jangan menampilkan testimoni, jumlah pelanggan, atau klaim yang tidak punya sumber.'
      ]
    },

    chatbot: {
      id: 'chatbot',
      label: 'Chatbot',
      category: 'Asisten percakapan',
      word: 'tanya',
      tone: 4,
      shortDesc: 'Jawaban terarah untuk pertanyaan berulang.',
      desc: 'Untuk asisten percakapan dengan niat pengguna, konteks, dan batas jawaban.',
      noun: 'chatbot',
      q1: 'Siapa yang akan mengobrol dengan bot ini, dan pertanyaan apa yang paling sering mereka ajukan?',
      q1Placeholder: 'Contoh: calon pembeli yang menanyakan harga, cara kirim, dan status pesanan.',
      q3: 'Apa percakapan utama yang harus berhasil ditangani bot, dari sapaan pertama sampai pengguna mendapat jawaban atau diteruskan ke manusia?',
      q3Placeholder: 'Contoh: pengguna bertanya ongkir, bot menanyakan kota tujuan, lalu menampilkan tarif dan tautan pemesanan.',
      goals: [
        'Menjawab pertanyaan umum yang paling sering muncul dengan jawaban yang konsisten.',
        'Mengarahkan percakapan ke sumber resmi atau tindakan berikutnya saat jawaban tidak tersedia.',
        'Menjaga biaya dan kualitas dengan batas percakapan serta pencatatan yang rapi.'
      ],
      problemIntro: 'Pertanyaan yang sama terus berulang dan tim kesulitan menjawabnya dengan cepat, sementara chatbot tanpa batas yang jelas berisiko mengarang jawaban.',
      problems: [
        'Pertanyaan umum memenuhi kanal dukungan dan memperlambat kasus yang lebih rumit.',
        'Jawaban berbeda-beda tergantung siapa yang menjawab.',
        'Pengguna terjebak ketika bot tidak tahu harus mengarahkan ke mana.'
      ],
      personas: [
        {
          name: 'Penanya baru',
          role: 'Pengguna pertama',
          goals: 'Mendapat jawaban singkat dan langkah berikutnya yang jelas.',
          needs: 'Bahasa sederhana, pertanyaan saran, dan tombol eskalasi.'
        },
        {
          name: 'Pengelola',
          role: 'Admin konten',
          goals: 'Memperbarui pengetahuan bot dan memantau pertanyaan yang gagal dijawab.',
          needs: 'Sumber pengetahuan yang mudah diperbarui serta log percakapan yang dianonimkan.'
        }
      ],
      features: {
        must: [
          'Antarmuka obrolan dengan riwayat pesan, indikator memproses, dan penanganan error yang jelas.',
          'Jawaban hanya berdasarkan basis pengetahuan yang disetujui dan menyertakan rujukan bila tersedia.',
          'Tombol eskalasi ke kontak manusia atau kanal resmi saat bot tidak yakin.',
          'Batas jumlah pesan per pengguna per hari dan validasi panjang input.'
        ],
        should: [
          'Pertanyaan saran yang bisa ditekan di awal percakapan.',
          'Ringkasan percakapan untuk diteruskan ke petugas saat eskalasi.'
        ],
        could: [
          'Umpan balik jempol naik atau turun pada setiap jawaban.',
          'Dukungan dua bahasa jika audiens memang membutuhkannya.'
        ],
        wont: [
          'Integrasi langsung ke sistem tiket internal pada MVP.',
          'Panggilan telepon atau pesan suara.',
          'Pelatihan model dari data pengguna tanpa persetujuan eksplisit.'
        ]
      },
      flow: [
        'Pengguna membuka halaman obrolan dan melihat sapaan singkat serta pertanyaan saran.',
        'Pengguna menulis pertanyaan atau memilih salah satu saran.',
        'Sistem mengirim pertanyaan ke backend gateway dan menampilkan indikator memproses.',
        'Bot menjawab dari basis pengetahuan atau menawarkan eskalasi jika tidak yakin.',
        'Pengguna dapat menyalin jawaban, bertanya lagi, atau memilih eskalasi.'
      ],
      stack: [
        '**Frontend:** Next.js atau React dengan TypeScript dan Tailwind CSS.',
        '**Backend:** gateway AI di Express atau Cloud Functions yang menyimpan API key provider di sisi server.',
        '**Pengetahuan:** berkas Markdown atau tabel FAQ yang diindeks menjadi potongan teks dan dicari sebelum memanggil model.',
        '**Database:** Postgres atau Firestore untuk log percakapan teranonimkan, kuota, dan umpan balik.'
      ],
      data: [
        '**conversations:** `id`, `anonId`, `createdAt`, `updatedAt`.',
        '**messages:** `id`, `conversationId`, `role`, `content`, `sources`, `tokenCount`, `createdAt`.',
        '**feedback:** `id`, `messageId`, `rating`, `createdAt`.',
        '**quotas:** `anonId`, `date`, `messageCount`.'
      ],
      nfr: [
        '**Performa:** respons pertama tampil dalam waktu wajar dan antarmuka menampilkan status memproses; gunakan streaming bila provider mendukung.',
        '**Keamanan:** API key hanya di backend, input divalidasi, dan prompt pengguna tidak dieksekusi sebagai instruksi sistem.',
        '**Privasi:** pengguna diberi peringatan agar tidak memasukkan data rahasia; log untuk evaluasi dianonimkan.',
        '**Keandalan:** jika provider gagal atau kena limit, tampilkan pesan yang jelas dan opsi mencoba lagi.'
      ],
      outOfScope: [
        'Integrasi tiket internal dan CRM pada MVP.',
        'Panggilan suara dan pesan suara.',
        'Pelatihan model khusus dari data pelanggan.',
        'Transaksi pembayaran di dalam percakapan.'
      ],
      assumptions: [
        'Basis pengetahuan awal terdiri dari pertanyaan umum yang sudah diverifikasi pemilik produk.',
        'Bot mengakui ketidaktahuan dan mengarahkan ke kanal resmi alih-alih menebak.',
        'Setiap percakapan baru dimulai tanpa memori jangka panjang dari percakapan sebelumnya.'
      ],
      risks: [
        '**Jawaban mengarang:** batasi jawaban pada sumber yang disetujui, tampilkan rujukan, dan sediakan eskalasi.',
        '**Biaya API membengkak:** batasi panjang input, jumlah pesan per hari, dan token jawaban.',
        '**Data pribadi masuk ke prompt:** tampilkan peringatan sebelum pengguna mulai menulis dan jangan menyimpan data sensitif di log.'
      ]
    }
  };

  PA.SECTION_DEFS = [
    { id: 'ringkasan', title: 'Ringkasan dan tujuan' },
    { id: 'masalah', title: 'Masalah yang diselesaikan' },
    { id: 'persona', title: 'User persona' },
    { id: 'fitur', title: 'Daftar fitur' },
    { id: 'alur', title: 'Alur pengguna' },
    { id: 'teknis', title: 'Kebutuhan teknis dan tech stack' },
    { id: 'data', title: 'Struktur data' },
    { id: 'nonfungsional', title: 'Kebutuhan non-fungsional' },
    { id: 'outscope', title: 'Out of scope' },
    { id: 'asumsi', title: 'Asumsi dan risiko' }
  ];

  PA.SAMPLE_IDEA = 'Aplikasi web untuk mencatat pengeluaran harian mahasiswa. Ada kategori, batas budget bulanan, dan ringkasan mingguan yang mudah dibaca.';

  PA.QUESTIONS = {};
  PA.PROJECT_TYPE_ORDER.forEach(function (typeId) {
    const type = PA.PROJECT_TYPES[typeId];
    PA.QUESTIONS[typeId] = [
      {
        id: 'audience',
        tag: '[PENGGUNA]',
        question: type.q1,
        help: 'Tulis siapa mereka dan apa yang biasa mereka lakukan hari ini. Kalau belum yakin, lewati saja.',
        placeholder: type.q1Placeholder
      },
      {
        id: 'mustFeatures',
        tag: '[FITUR WAJIB]',
        question: 'Sebutkan tiga hal yang wajib bisa dilakukan pengguna di versi pertama. Mana yang <em>paling penting</em>?',
        help: 'Tiga fitur wajib sudah cukup. Fitur lain bisa masuk daftar Should atau Could di PRD.',
        placeholder: 'Contoh: tambah data, cari data, dan lihat ringkasan; yang paling penting adalah input yang cepat.'
      },
      {
        id: 'mainFlow',
        tag: '[ALUR UTAMA]',
        question: type.q3,
        help: 'Tulis urutan langkahnya seperti cerita singkat. Fokus pada satu alur yang paling sering dipakai.',
        placeholder: type.q3Placeholder
      },
      {
        id: 'platform',
        tag: '[PLATFORM]',
        question: 'Di mana ini akan dipakai, dan apakah pengguna perlu <em>membuat akun</em>?',
        help: 'Sebutkan platform utama dan cara masuk yang kamu bayangkan. Jawaban ini memengaruhi tech stack dan keamanan.',
        placeholder: 'Contoh: browser desktop dan HP, login dengan Google untuk pemilik toko saja.'
      },
      {
        id: 'constraints',
        tag: '[BATASAN]',
        question: 'Batasan apa yang sudah pasti: waktu, biaya, layanan yang harus dipakai, atau aturan data?',
        help: 'Batasan membantu AI memilih solusi yang realistis, bukan yang paling canggih.',
        placeholder: 'Contoh: gratis, rilis dua minggu, pakai Firebase, data pelanggan tidak boleh dibagikan.'
      },
      {
        id: 'outOfScope',
        tag: '[DI LUAR LINGKUP]',
        question: 'Apa yang sengaja <em>tidak perlu</em> dibuat di versi pertama, meskipun terlihat berguna?',
        help: 'Menulis hal yang tidak dikerjakan sama pentingnya dengan menulis fitur. Jawabanmu masuk ke bagian Out of scope.',
        placeholder: 'Contoh: integrasi pembayaran, aplikasi native, multi-bahasa, atau mode kolaborasi.'
      }
    ];
  });
})();
