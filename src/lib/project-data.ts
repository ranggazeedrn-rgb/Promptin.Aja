import type {
  AccordionItemData,
  ClarifyQuestion,
  PrdSectionId,
  ProjectTypeConfig,
  ProjectTypeId
} from '../types';

export const DRAFT_STORAGE_KEY = 'promptin-aja-draft-v1';

export const PROJECT_TYPE_ORDER: readonly ProjectTypeId[] = [
  'web-crud',
  'mobile-app',
  'landing-page',
  'chatbot'
];

export const PROJECT_TYPES: Record<ProjectTypeId, ProjectTypeConfig> = {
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
    problemIntro:
      'Pencatatan yang dilakukan manual atau tersebar di beberapa berkas membuat data sulit dipercaya dan memakan waktu saat dibutuhkan.',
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
      could: ['Impor data awal dari CSV.', 'Tampilan papan kanban selain tampilan tabel.'],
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
    problemIntro:
      'Kebutuhan yang sebenarnya terjadi saat pengguna sedang bergerak sering tertunda karena alur di ponsel terlalu panjang atau bergantung pada koneksi.',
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
      could: ['Widget layar utama untuk akses cepat.', 'Dukungan tablet dengan tata letak dua panel.'],
      wont: ['Aplikasi web desktop terpisah.', 'Fitur sosial atau feed komunitas.', 'Integrasi perangkat wearable.']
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
    problemIntro:
      'Pengunjung yang datang dari iklan atau media sosial sering tidak menemukan jawaban yang mereka cari dan meninggalkan halaman sebelum memahami penawarannya.',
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
    problemIntro:
      'Pertanyaan yang sama terus berulang dan tim kesulitan menjawabnya dengan cepat, sementara chatbot tanpa batas yang jelas berisiko mengarang jawaban.',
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

export const SECTION_DEFS: ReadonlyArray<{ id: PrdSectionId; title: string }> = [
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

export const SAMPLE_IDEA =
  'Aplikasi web untuk mencatat pengeluaran harian mahasiswa. Ada kategori, batas budget bulanan, dan ringkasan mingguan yang mudah dibaca.';

export const SAMPLE_ANSWERS: Record<string, string> = {
  audience:
    'Mahasiswa yang ingin tahu ke mana uang bulanannya pergi dan biasanya mencatat pengeluaran di catatan HP.',
  mustFeatures:
    'Tambah pengeluaran dengan kategori, atur batas budget bulanan, dan lihat ringkasan mingguan; yang paling penting adalah input yang cepat.',
  mainFlow:
    'Buka beranda, tambah pengeluaran, pilih kategori, isi nominal, simpan, lalu lihat ringkasan mingguan di beranda.',
  platform: 'Browser di HP dan desktop, perlu akun agar data bisa dibuka lagi di perangkat lain.',
  constraints:
    'Rilis dua minggu, biaya gratis, pakai Firebase, dan jangan minta data sensitif seperti nomor kartu.',
  outOfScope: 'Integrasi rekening bank, sinkronisasi real-time, dan aplikasi mobile native.'
};

export const QUESTIONS: Record<ProjectTypeId, ClarifyQuestion[]> = PROJECT_TYPE_ORDER.reduce(
  (acc, typeId) => {
    const type = PROJECT_TYPES[typeId];
    acc[typeId] = [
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
        question: 'Sebutkan tiga hal yang wajib bisa dilakukan pengguna di versi pertama. Mana yang paling penting?',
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
        question: 'Di mana ini akan dipakai, dan apakah pengguna perlu membuat akun?',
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
        question: 'Apa yang sengaja tidak perlu dibuat di versi pertama, meskipun terlihat berguna?',
        help: 'Menulis hal yang tidak dikerjakan sama pentingnya dengan menulis fitur. Jawabanmu masuk ke bagian Out of scope.',
        placeholder: 'Contoh: integrasi pembayaran, aplikasi native, multi-bahasa, atau mode kolaborasi.'
      }
    ];
    return acc;
  },
  {} as Record<ProjectTypeId, ClarifyQuestion[]>
);

export const QUICK_PICKS: Record<ProjectTypeId, Record<string, string[]>> = {
  'web-crud': {
    audience: [
      'Staf gudang yang mencatat stok di spreadsheet',
      'Admin toko online yang kelola pesanan harian',
      'Manajer proyek yang lacak progres tim'
    ],
    mustFeatures: [
      'Tambah, ubah, hapus data + cari + ringkasan',
      'Input cepat dengan validasi + filter status',
      'Dashboard ringkasan + ekspor CSV'
    ],
    mainFlow: [
      'Masuk → lihat dashboard → tambah data → simpan → filter daftar',
      'Buka app → cari record → edit status → lihat riwayat',
      'Login → ringkasan → aksi cepat → logout'
    ],
    platform: [
      'Browser desktop & HP, login Google/email',
      'Web responsif, akun pemilik & staf terpisah',
      'PWA installable, sync otomatis saat online'
    ],
    constraints: [
      'Gratis, rilis 2 minggu, pakai Firebase',
      'Budget terbatas, host gratis (Vercel/Netlify)',
      'Data sensitif tidak disimpan, hanya ID & nama'
    ],
    outOfScope: [
      'Integrasi bank, real-time sync, app native',
      'Multi-bahasa, kolaborasi tim, pembayaran',
      'AI analytics, webhook, API publik'
    ]
  },
  'mobile-app': {
    audience: [
      'Pekerja lapangan catat absensi & pengeluaran',
      'Kurir input status paket saat di jalan',
      'Teknisi isi checklist perawatan di lokasi'
    ],
    mustFeatures: [
      'Alur 4 ketukan: buka → pilih → foto → simpan',
      'Offline-first + sync otomatis + notifikasi lokal',
      'Auth aman + sinkron akun multi-device'
    ],
    mainFlow: [
      'Buka → lihat tugas → kerjakan → simpan (offline OK)',
      'Masuk → dashboard → aksi utama → history',
      'Notif → buka detail → selesaikan → sinkron'
    ],
    platform: [
      'iOS & Android via Expo, login Google/Apple',
      'PWA + native build, token di secure storage',
      'Tablet support nanti, fokus HP dulu'
    ],
    constraints: [
      'Gratis build Expo, backend Cloud Functions',
      'Rilis TestFlight/Play Console internal',
      'Offline wajib, data pribadi di device only'
    ],
    outOfScope: [
      'Web desktop terpisah, wearable, IoT',
      'Langganan berbayar, IAP, feed sosial',
      'Real-time chat, video call, AR'
    ]
  },
  'landing-page': {
    audience: [
      'Pemilik warung cek cocok app kasir untuk 1 toko',
      'Founder SaaS cari calon user dari iklan',
      'Marketing butuh halaman demo cepat deploy'
    ],
    mustFeatures: [
      'Hero: headline + CTA tunggal + form demo',
      '3 manfaat konkret + bukti terverifikasi + FAQ',
      'Form validasi + rate limit + sukses jelas'
    ],
    mainFlow: [
      'Iklan → hero → manfaat → bukti → CTA → form → sukses',
      'Organik → headline → scroll → FAQ → klik CTA',
      'Referral → landing → paham nilai → daftar demo'
    ],
    platform: [
      'Astro/Next.js statis, form ke Vercel/Sheets',
      'Domain custom, analitik async, CDN global',
      'Tidak perlu login, halaman publik full'
    ],
    constraints: [
      'Gratis hosting, deploy otomatis dari Git',
      'Hero <2dtk 4G, gambar optimasi WebP/AVIF',
      'Konten diverifikasi, no testimoni palsu'
    ],
    outOfScope: [
      'Blog, area akun, dashboard pelanggan',
      'Keranjang, pembayaran, A/B testing otomatis',
      'CMS kompleks, multi-bahasa, SSO'
    ]
  },
  chatbot: {
    audience: [
      'Calon beli tanya harga, kirim, status pesanan',
      'Pelanggan support tanya fitur, error, billing',
      'User baru butuh onboarding & FAQ cepat'
    ],
    mustFeatures: [
      'Chat UI + indikator proses + tombol eskalasi',
      'Jawab dari knowledge base + rujukan sumber',
      'Batas pesan/hari + validasi input + log anonim'
    ],
    mainFlow: [
      'Buka → sapaan + saran → tanya → jawab/eskalasi → salin/copy',
      'Masuk → pertanyaan → processing → jawab + rujukan',
      'Eskalasi → form kontak → notif tim → follow up'
    ],
    platform: [
      'Next.js/React + gateway AI backend (Express)',
      'API key di server, knowledge base Markdown',
      'Postgres log anonim + quota per anonId/hari'
    ],
    constraints: [
      'Gratis tier provider, fallback chain aktif',
      'Input <500 char, jawaban <1000 token',
      'No data sensitif di log, PII warning UI'
    ],
    outOfScope: [
      'Tiket internal, CRM, panggilan suara',
      'Training model custom, transaksi di chat',
      'Multi-bahasa, voice, video call'
    ]
  }
};

export const HOW_IT_WORKS_ITEMS: AccordionItemData[] = [
  {
    id: 'cara-1',
    num: '01',
    title: 'Tulis idemu',
    tag: '[IDE]',
    paragraphs: [
      'Mulai dari satu ide singkat atau pilih template Web CRUD, Mobile App, Landing Page, atau Chatbot. Belum punya ide? Ada contoh ide yang bisa langsung diisi.',
      'Tidak perlu form pendaftaran. Sesi anonim dibuat otomatis agar PRD tersimpan di Riwayat.'
    ]
  },
  {
    id: 'cara-2',
    num: '02',
    title: 'Jawab pertanyaan singkat',
    tag: '[KLARIFIKASI]',
    paragraphs: [
      'AI menyusun pertanyaan klarifikasi tentang pengguna, fitur wajib, alur utama, platform, batasan, dan hal yang di luar lingkup. Jawab yang kamu tahu, lewati yang belum yakin.',
      'Pertanyaan muncul satu per satu dengan bilah kemajuan, jadi tidak terasa seperti mengisi formulir panjang.'
    ]
  },
  {
    id: 'cara-3',
    num: '03',
    title: 'Edit dan ekspor PRD',
    tag: '[EDITOR]',
    paragraphs: [
      'PRD disusun dalam sepuluh bagian, dari ringkasan dan persona sampai out of scope serta risiko. Edit bagian mana pun, minta bagian itu dibuat ulang oleh AI, lalu lihat atau pulihkan versi sebelumnya dari panel riwayat versi.',
      'Ekspor PRD.md, DESIGN.md, AGENTS.md, atau CLAUDE.md sebagai file Markdown. Setiap versi yang dipulihkan disimpan sebagai versi baru, bukan menimpa riwayat lama.'
    ]
  },
  {
    id: 'cara-4',
    num: '04',
    title: 'Salin task prompt',
    tag: '[TASK PROMPT]',
    paragraphs: [
      'PRD dipecah menjadi urutan task kecil yang dikerjakan berurutan: fondasi, data, akses, alur utama, tampilan, pengujian, lalu audit rilis.',
      'Salin satu task ke AI coding tool, periksa hasilnya, baru lanjut ke task berikutnya. Cara ini menjaga perubahan tetap kecil dan mudah dikendalikan.'
    ]
  }
];

export const FAQ_ITEMS: AccordionItemData[] = [
  {
    id: 'faq-1',
    num: '01',
    title: 'Apakah ini memakai AI asli?',
    tag: '[PROVIDER]',
    paragraphs: [
      'Ya. Promptin.Aja memanggil provider AI lewat gateway backend terpadu. Bila provider utama gagal, timeout, atau terkena limit, permintaan otomatis dialihkan ke provider cadangan sesuai prioritas.'
    ]
  },
  {
    id: 'faq-2',
    num: '02',
    title: 'Apakah saya perlu membuat akun?',
    tag: '[AKSES]',
    paragraphs: [
      'Tidak. Semua halaman pengguna bisa dibuka tanpa form login menggunakan sesi Firebase Anonymous Auth otomatis. Riwayat PRD dan versinya disimpan di Cloud Firestore berdasarkan pemilik sesi tersebut.'
    ]
  },
  {
    id: 'faq-3',
    num: '03',
    title: 'Apa saja yang bisa diekspor?',
    tag: '[EKSPOR]',
    paragraphs: [
      'Dari Editor PRD kamu bisa menyalin atau mengunduh PRD.md, DESIGN.md, AGENTS.md, dan CLAUDE.md. Keempatnya dihasilkan dari versi PRD yang sedang tampil, termasuk saat kamu sedang melihat versi lama.'
    ]
  },
  {
    id: 'faq-4',
    num: '04',
    title: 'Berapa batas generate PRD per hari?',
    tag: '[KUOTA]',
    paragraphs: [
      'Bawaannya lima PRD per hari untuk pengguna. Sisa kuota terlihat di halaman Buat PRD, Klarifikasi, dan Riwayat, serta ditegakkan di server per sesi anonim dan IP. Batas harian direset pukul 00.00 WIB.'
    ]
  },
  {
    id: 'faq-5',
    num: '05',
    title: 'Apakah halaman Admin terhubung ke provider sungguhan?',
    tag: '[ADMIN]',
    paragraphs: [
      'Ya. Halaman Admin dilindungi Google Sign-In dan daftar ADMIN_EMAILS di backend. API key provider dienkripsi dengan AES-256-GCM di server dan hanya tampil tersamarkan (...abcd) di dashboard.'
    ]
  },
  {
    id: 'faq-6',
    num: '06',
    title: 'Apakah aman menulis ide di sini?',
    tag: '[PRIVASI]',
    paragraphs: [
      'PRD hanya dapat diakses oleh pemilik sesi anonim yang sama sesuai aturan Firestore Rules. Jangan masukkan data rahasia seperti kata sandi, API key, nomor kartu, atau data pribadi sensitif di teks ide.'
    ]
  }
];
