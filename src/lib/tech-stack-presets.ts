import type { TechStackIconId } from '../components/ui/TechStackIcons';

export type TechStackPresetId =
  | 'firebase-serverless'
  | 'fullstack-modern'
  | 'nextjs-saas'
  | 'laravel-crud'
  | 'python-fastapi'
  | 'mobile-cross-platform'
  | 'supabase-starter'
  | 't3-typesafe-saas'
  | 'nuxt-vue-web'
  | 'sveltekit-lightweight'
  | 'astro-content-site'
  | 'hono-bun-edge'
  | 'nestjs-enterprise'
  | 'go-gin-microservice'
  | 'django-fullstack'
  | 'expo-react-native'
  | 'tauri-rust-desktop'
  | 'ai-rag-pgvector'
  | 'custom';

export type TechStackPresetCategory =
  | 'all'
  | 'web'
  | 'backend'
  | 'mobile-desktop'
  | 'ai-data';

export const TECH_STACK_PRESET_CATEGORIES: ReadonlyArray<{
  id: TechStackPresetCategory;
  label: string;
}> = [
  { id: 'all', label: 'Semua' },
  { id: 'web', label: 'Web & SaaS' },
  { id: 'backend', label: 'Backend & API' },
  { id: 'mobile-desktop', label: 'Mobile & Desktop' },
  { id: 'ai-data', label: 'AI & Data' }
] as const;

export type TechStackPresetTier = 'free' | 'pro';

export interface TechStackPreset {
  id: Exclude<TechStackPresetId, 'custom'>;
  category: Exclude<TechStackPresetCategory, 'all'>;
  tier: TechStackPresetTier;
  name: string;
  shortName: string;
  stackLabel: string;
  value: string;
  bestFor: string;
  icons: ReadonlyArray<TechStackIconId>;
  estimatedBuildTime: string;
  complexityScore: 1 | 2 | 3 | 4 | 5;
  complexityLabel: string;
  complexityNote: string;
}

export interface TechStackSuggestion {
  label: string;
  category:
    | 'Frontend'
    | 'Backend'
    | 'Database'
    | 'Mobile'
    | 'Desktop'
    | 'Styling'
    | 'UI / State'
    | 'Cloud'
    | 'Auth & SaaS'
    | 'Testing'
    | 'AI / Data'
    | 'Maps / Viz';
  iconId?: TechStackIconId;
}

export const TECH_STACK_PRESETS: ReadonlyArray<TechStackPreset> = [
  {
    id: 'firebase-serverless',
    category: 'web',
    tier: 'free',
    name: 'Firebase Serverless (Promptin Style)',
    shortName: 'Firebase Serverless',
    stackLabel: 'React · Vite · TS · Tailwind · Firebase · Vercel',
    value: 'React, Vite, TypeScript, Tailwind CSS, Firebase Auth & Firestore, Vercel',
    bestFor: 'MVP cepat, real-time, tanpa urus server database.',
    icons: ['react', 'vite', 'typescript', 'tailwindcss', 'firebase', 'vercel'],
    estimatedBuildTime: '1–2 hari MVP',
    complexityScore: 2,
    complexityLabel: 'Rendah',
    complexityNote: 'Setup minimal karena auth, Firestore, dan hosting sudah terkelola penuh.'
  },
  {
    id: 'fullstack-modern',
    category: 'web',
    tier: 'free',
    name: 'Fullstack Modern (Neon / Postgres)',
    shortName: 'Fullstack Modern',
    stackLabel: 'React · Vite · TS · Tailwind · Express · PostgreSQL',
    value: 'React, Vite, TypeScript, Tailwind CSS, Express, PostgreSQL (Neon)',
    bestFor: 'Aplikasi data relasional, API sendiri, dan dashboard.',
    icons: ['react', 'vite', 'typescript', 'tailwindcss', 'express', 'postgresql'],
    estimatedBuildTime: '3–5 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Perlu menyiapkan kontrak REST API, migrasi tabel, serta koneksi environment database.'
  },
  {
    id: 'nextjs-saas',
    category: 'web',
    tier: 'free',
    name: 'Next.js Fullstack / SaaS',
    shortName: 'Next.js SaaS',
    stackLabel: 'Next.js · TS · Tailwind · Prisma · PostgreSQL',
    value: 'Next.js, TypeScript, Tailwind CSS, Prisma, PostgreSQL',
    bestFor: 'Web publik butuh SEO, landing + dashboard dalam 1 repo.',
    icons: ['nextjs', 'typescript', 'tailwindcss', 'prisma', 'postgresql'],
    estimatedBuildTime: '3–6 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Menyatukan SSR/SEO dan API dalam satu repo, namun perlu disiplin boundary server/client.'
  },
  {
    id: 'laravel-crud',
    category: 'web',
    tier: 'free',
    name: 'Laravel CRUD / Web Kampus & Bisnis',
    shortName: 'Laravel CRUD',
    stackLabel: 'Laravel · PHP · Tailwind · MySQL',
    value: 'Laravel, PHP, Tailwind CSS, MySQL',
    bestFor: 'Sistem admin, absensi, inventaris, dan CRUD cepat.',
    icons: ['laravel', 'php', 'tailwindcss', 'mysql'],
    estimatedBuildTime: '2–4 hari MVP',
    complexityScore: 2,
    complexityLabel: 'Rendah',
    complexityNote: 'Ekosistem siap pakai (auth, migration, validation) mempercepat pembuatan panel admin.'
  },
  {
    id: 'python-fastapi',
    category: 'ai-data',
    tier: 'pro',
    name: 'Python FastAPI / AI Service',
    shortName: 'FastAPI / AI',
    stackLabel: 'FastAPI · Python · PostgreSQL · React',
    value: 'FastAPI, Python, PostgreSQL, React, Tailwind CSS',
    bestFor: 'Backend data, otomasi, atau integrasi AI/ML.',
    icons: ['fastapi', 'python', 'postgresql', 'react'],
    estimatedBuildTime: '4–7 hari MVP',
    complexityScore: 4,
    complexityLabel: 'Menengah–Tinggi',
    complexityNote: 'Ideal untuk layanan data/AI, tetapi memerlukan pengelolaan dua runtime (Python & Node).'
  },
  {
    id: 'mobile-cross-platform',
    category: 'mobile-desktop',
    tier: 'pro',
    name: 'Mobile Cross-Platform',
    shortName: 'Flutter Mobile',
    stackLabel: 'Flutter · Dart · Firebase',
    value: 'Flutter, Dart, Firebase',
    bestFor: 'Aplikasi Android & iOS dari 1 codebase.',
    icons: ['flutter', 'dart', 'firebase'],
    estimatedBuildTime: '5–10 hari MVP',
    complexityScore: 4,
    complexityLabel: 'Menengah–Tinggi',
    complexityNote: 'Mencakup build Android/iOS, navigasi mobile, serta pengujian perangkat asli.'
  },
  {
    id: 'supabase-starter',
    category: 'web',
    tier: 'free',
    name: 'Supabase Fullstack Starter',
    shortName: 'Supabase Starter',
    stackLabel: 'Next.js · TS · Tailwind · shadcn/ui · Supabase',
    value: 'Next.js, TypeScript, Tailwind CSS, shadcn/ui, Supabase',
    bestFor: 'SaaS modern dengan Auth, Postgres, dan Storage instan.',
    icons: ['nextjs', 'typescript', 'tailwindcss', 'shadcnui', 'supabase'],
    estimatedBuildTime: '2–4 hari MVP',
    complexityScore: 2,
    complexityLabel: 'Rendah',
    complexityNote: 'Row-Level Security, Auth, dan storage terintegrasi memangkas boilerplate backend.'
  },
  {
    id: 't3-typesafe-saas',
    category: 'web',
    tier: 'pro',
    name: 'T3 / Type-Safe SaaS',
    shortName: 'T3 SaaS',
    stackLabel: 'Next.js · TS · tRPC · Drizzle · PostgreSQL · Clerk',
    value: 'Next.js, TypeScript, Tailwind CSS, tRPC, Drizzle ORM, PostgreSQL, Clerk',
    bestFor: 'Tim kecil yang butuh end-to-end type safety & auth cepat.',
    icons: ['nextjs', 'typescript', 'tailwindcss', 'trpc', 'drizzle', 'postgresql', 'clerk'],
    estimatedBuildTime: '3–6 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Skema database hingga UI tersinkron otomatis, namun butuh pemahaman tRPC & Drizzle.'
  },
  {
    id: 'nuxt-vue-web',
    category: 'web',
    tier: 'free',
    name: 'Nuxt / Vue Modern Web',
    shortName: 'Nuxt / Vue',
    stackLabel: 'Vue.js · Nuxt · TS · Tailwind · Supabase',
    value: 'Vue.js, Nuxt, TypeScript, Tailwind CSS, Supabase',
    bestFor: 'Tim Vue yang butuh SSR, SEO, dan CRUD cepat.',
    icons: ['vuejs', 'nuxt', 'typescript', 'tailwindcss', 'supabase'],
    estimatedBuildTime: '2–5 hari MVP',
    complexityScore: 2,
    complexityLabel: 'Rendah',
    complexityNote: 'Konvensi auto-import dan file-based routing Nuxt mempercepat iterasi fitur.'
  },
  {
    id: 'sveltekit-lightweight',
    category: 'web',
    tier: 'free',
    name: 'SvelteKit Lightweight Fullstack',
    shortName: 'SvelteKit',
    stackLabel: 'SvelteKit · TS · Tailwind · Drizzle · Turso',
    value: 'SvelteKit, TypeScript, Tailwind CSS, Drizzle ORM, Turso',
    bestFor: 'Web super ringan, cepat dimuat, dan hemat biaya hosting.',
    icons: ['svelte', 'typescript', 'tailwindcss', 'drizzle', 'turso'],
    estimatedBuildTime: '2–4 hari MVP',
    complexityScore: 2,
    complexityLabel: 'Rendah',
    complexityNote: 'Bundle frontend sangat kecil dengan SQLite edge (Turso) yang mudah di-deploy.'
  },
  {
    id: 'astro-content-site',
    category: 'web',
    tier: 'free',
    name: 'Astro Content / Company Profile',
    shortName: 'Astro Content',
    stackLabel: 'Astro · React · TS · Tailwind · Cloudflare',
    value: 'Astro, React, TypeScript, Tailwind CSS, Cloudflare Workers',
    bestFor: 'Landing page, blog, dokumentasi, dan web profil cepat.',
    icons: ['astro', 'react', 'typescript', 'tailwindcss', 'cloudflare'],
    estimatedBuildTime: '1–2 hari MVP',
    complexityScore: 1,
    complexityLabel: 'Sangat Rendah',
    complexityNote: 'HTML statis default dengan pulau interaktif React seperlunya — skor Lighthouse tinggi.'
  },
  {
    id: 'hono-bun-edge',
    category: 'backend',
    tier: 'free',
    name: 'Edge API (Hono + Bun + Drizzle)',
    shortName: 'Hono + Bun',
    stackLabel: 'Hono · Bun · TS · Drizzle · PostgreSQL',
    value: 'Hono, Bun, TypeScript, Drizzle ORM, PostgreSQL',
    bestFor: 'REST API cepat, webhook, dan backend ringan modern.',
    icons: ['hono', 'bun', 'typescript', 'drizzle', 'postgresql'],
    estimatedBuildTime: '2–4 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Performa sangat tinggi dan kode ringkas, cocok untuk layanan API terfokus.'
  },
  {
    id: 'nestjs-enterprise',
    category: 'backend',
    tier: 'pro',
    name: 'Enterprise API (NestJS + Redis)',
    shortName: 'NestJS API',
    stackLabel: 'NestJS · TS · Prisma · PostgreSQL · Redis · Docker',
    value: 'NestJS, TypeScript, Prisma, PostgreSQL, Redis, Docker',
    bestFor: 'Backend skala tim besar, multi-modul, dan terstruktur.',
    icons: ['nestjs', 'typescript', 'prisma', 'postgresql', 'redis', 'docker'],
    estimatedBuildTime: '5–8 hari MVP',
    complexityScore: 4,
    complexityLabel: 'Menengah–Tinggi',
    complexityNote: 'Arsitektur modular kuat untuk jangka panjang, tapi setup awal lebih rinci.'
  },
  {
    id: 'go-gin-microservice',
    category: 'backend',
    tier: 'pro',
    name: 'Go High-Throughput API',
    shortName: 'Go + Gin',
    stackLabel: 'Go · Gin · PostgreSQL · Redis · Docker',
    value: 'Go, Gin, PostgreSQL, Redis, Docker',
    bestFor: 'Layanan trafik tinggi, real-time, dan penggunaan RAM kecil.',
    icons: ['go', 'gin', 'postgresql', 'redis', 'docker'],
    estimatedBuildTime: '4–8 hari MVP',
    complexityScore: 4,
    complexityLabel: 'Menengah–Tinggi',
    complexityNote: 'Kinerja konkurensi unggul, tetapi membutuhkan penulisan tipe dan error handling eksplisit.'
  },
  {
    id: 'django-fullstack',
    category: 'backend',
    tier: 'free',
    name: 'Django Data & Admin Portal',
    shortName: 'Django Portal',
    stackLabel: 'Django · Python · PostgreSQL · Tailwind · Docker',
    value: 'Django, Python, PostgreSQL, Tailwind CSS, Docker',
    bestFor: 'Portal internal, ORM kuat, dan panel admin bawaan.',
    icons: ['django', 'python', 'postgresql', 'tailwindcss', 'docker'],
    estimatedBuildTime: '3–5 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Django Admin dan auth bawaan sangat menghemat waktu untuk aplikasi back-office.'
  },
  {
    id: 'expo-react-native',
    category: 'mobile-desktop',
    tier: 'pro',
    name: 'React Native / Expo Mobile',
    shortName: 'Expo Mobile',
    stackLabel: 'React Native · Expo · TS · Supabase',
    value: 'React Native, Expo, TypeScript, Supabase',
    bestFor: 'Tim web/React yang ingin merilis aplikasi Android & iOS.',
    icons: ['react', 'expo', 'typescript', 'supabase'],
    estimatedBuildTime: '4–8 hari MVP',
    complexityScore: 3,
    complexityLabel: 'Menengah',
    complexityNote: 'Expo menyederhanakan build mobile dan OTA update tanpa banyak konfigurasi native.'
  },
  {
    id: 'tauri-rust-desktop',
    category: 'mobile-desktop',
    tier: 'pro',
    name: 'Desktop App (Tauri + Rust)',
    shortName: 'Tauri Desktop',
    stackLabel: 'Tauri · Rust · React · TS · SQLite',
    value: 'Tauri, Rust, React, TypeScript, SQLite',
    bestFor: 'Aplikasi desktop offline-first ringan (Windows/macOS/Linux).',
    icons: ['tauri', 'rust', 'react', 'typescript', 'sqlite'],
    estimatedBuildTime: '5–10 hari MVP',
    complexityScore: 5,
    complexityLabel: 'Tinggi',
    complexityNote: 'Ukuran installer jauh lebih kecil dari Electron, namun melibatkan bridge Rust & web.'
  },
  {
    id: 'ai-rag-pgvector',
    category: 'ai-data',
    tier: 'pro',
    name: 'AI / RAG Agent (LangChain + pgvector)',
    shortName: 'AI / RAG Stack',
    stackLabel: 'Next.js · FastAPI · LangChain · PostgreSQL · Gemini',
    value: 'Next.js, FastAPI, Python, LangChain, PostgreSQL, pgvector, Gemini API',
    bestFor: 'Chatbot dokumen, pencarian semantik, dan workflow AI.',
    icons: ['nextjs', 'fastapi', 'python', 'langchain', 'postgresql', 'gemini'],
    estimatedBuildTime: '5–9 hari MVP',
    complexityScore: 5,
    complexityLabel: 'Tinggi',
    complexityNote: 'Menggabungkan pipeline embedding/vektor, prompt orchestration, serta evaluasi output AI.'
  }
] as const;

export const POPULAR_TECH_SUGGESTIONS: ReadonlyArray<TechStackSuggestion> = [
  // Frontend Frameworks & Runtimes
  { label: 'React', category: 'Frontend', iconId: 'react' },
  { label: 'Next.js', category: 'Frontend', iconId: 'nextjs' },
  { label: 'Vite', category: 'Frontend', iconId: 'vite' },
  { label: 'TypeScript', category: 'Frontend', iconId: 'typescript' },
  { label: 'Vue.js', category: 'Frontend', iconId: 'vuejs' },
  { label: 'Nuxt', category: 'Frontend', iconId: 'nuxt' },
  { label: 'Angular', category: 'Frontend', iconId: 'angular' },
  { label: 'SvelteKit', category: 'Frontend', iconId: 'svelte' },
  { label: 'Astro', category: 'Frontend', iconId: 'astro' },
  { label: 'SolidJS', category: 'Frontend', iconId: 'solid' },
  { label: 'Remix', category: 'Frontend', iconId: 'remix' },
  { label: 'Qwik', category: 'Frontend', iconId: 'qwik' },
  { label: 'htmx', category: 'Frontend', iconId: 'htmx' },
  { label: 'React Router', category: 'Frontend', iconId: 'reactrouter' },

  // Styling & Design Systems
  { label: 'Tailwind CSS', category: 'Styling', iconId: 'tailwindcss' },
  { label: 'shadcn/ui', category: 'Styling', iconId: 'shadcnui' },
  { label: 'Radix UI', category: 'Styling', iconId: 'radixui' },
  { label: 'Bootstrap', category: 'Styling', iconId: 'bootstrap' },
  { label: 'MUI', category: 'Styling', iconId: 'mui' },
  { label: 'Chakra UI', category: 'Styling', iconId: 'chakraui' },
  { label: 'Framer Motion', category: 'Styling', iconId: 'framer' },
  { label: 'Sass', category: 'Styling', iconId: 'sass' },

  // State, Forms, Fetching & Validation
  { label: 'TanStack Query', category: 'UI / State', iconId: 'reactquery' },
  { label: 'Zustand', category: 'UI / State' },
  { label: 'Redux Toolkit', category: 'UI / State', iconId: 'redux' },
  { label: 'React Hook Form', category: 'UI / State', iconId: 'reacthookform' },
  { label: 'Zod', category: 'UI / State', iconId: 'zod' },
  { label: 'Axios', category: 'UI / State', iconId: 'axios' },

  // Backend Frameworks & Runtimes
  { label: 'Node.js', category: 'Backend', iconId: 'nodejs' },
  { label: 'Express', category: 'Backend', iconId: 'express' },
  { label: 'Bun', category: 'Backend', iconId: 'bun' },
  { label: 'Deno', category: 'Backend', iconId: 'deno' },
  { label: 'NestJS', category: 'Backend', iconId: 'nestjs' },
  { label: 'Fastify', category: 'Backend', iconId: 'fastify' },
  { label: 'Hono', category: 'Backend', iconId: 'hono' },
  { label: 'ElysiaJS', category: 'Backend' },
  { label: 'tRPC', category: 'Backend', iconId: 'trpc' },
  { label: 'GraphQL', category: 'Backend', iconId: 'graphql' },
  { label: 'Socket.io', category: 'Backend', iconId: 'socketio' },
  { label: 'FastAPI', category: 'Backend', iconId: 'fastapi' },
  { label: 'Django', category: 'Backend', iconId: 'django' },
  { label: 'Flask', category: 'Backend', iconId: 'flask' },
  { label: 'Python', category: 'Backend', iconId: 'python' },
  { label: 'Laravel', category: 'Backend', iconId: 'laravel' },
  { label: 'CodeIgniter', category: 'Backend', iconId: 'codeigniter' },
  { label: 'PHP', category: 'Backend', iconId: 'php' },
  { label: 'WordPress', category: 'Backend', iconId: 'wordpress' },
  { label: 'Ruby on Rails', category: 'Backend', iconId: 'rails' },
  { label: 'Spring Boot', category: 'Backend', iconId: 'springboot' },
  { label: '.NET / ASP.NET', category: 'Backend', iconId: 'dotnet' },
  { label: 'Go', category: 'Backend', iconId: 'go' },
  { label: 'Gin', category: 'Backend', iconId: 'gin' },
  { label: 'Rust', category: 'Backend', iconId: 'rust' },
  { label: 'Actix Web', category: 'Backend', iconId: 'actix' },

  // Databases & ORMs
  { label: 'PostgreSQL', category: 'Database', iconId: 'postgresql' },
  { label: 'MySQL', category: 'Database', iconId: 'mysql' },
  { label: 'MariaDB', category: 'Database', iconId: 'mariadb' },
  { label: 'SQLite', category: 'Database', iconId: 'sqlite' },
  { label: 'Neon', category: 'Database', iconId: 'neon' },
  { label: 'Turso', category: 'Database', iconId: 'turso' },
  { label: 'PlanetScale', category: 'Database', iconId: 'planetscale' },
  { label: 'Prisma', category: 'Database', iconId: 'prisma' },
  { label: 'Drizzle ORM', category: 'Database', iconId: 'drizzle' },
  { label: 'MongoDB', category: 'Database', iconId: 'mongodb' },
  { label: 'Redis', category: 'Database', iconId: 'redis' },
  { label: 'Elasticsearch', category: 'Database', iconId: 'elasticsearch' },

  // Cloud, BaaS & Hosting
  { label: 'Firebase', category: 'Cloud', iconId: 'firebase' },
  { label: 'Supabase', category: 'Cloud', iconId: 'supabase' },
  { label: 'Convex', category: 'Cloud', iconId: 'convex' },
  { label: 'Appwrite', category: 'Cloud', iconId: 'appwrite' },
  { label: 'PocketBase', category: 'Cloud', iconId: 'pocketbase' },
  { label: 'Vercel', category: 'Cloud', iconId: 'vercel' },
  { label: 'Netlify', category: 'Cloud', iconId: 'netlify' },
  { label: 'Cloudflare Workers', category: 'Cloud', iconId: 'cloudflare' },
  { label: 'Railway', category: 'Cloud', iconId: 'railway' },
  { label: 'Render', category: 'Cloud', iconId: 'render' },
  { label: 'Fly.io', category: 'Cloud', iconId: 'flyio' },
  { label: 'Google Cloud', category: 'Cloud', iconId: 'googlecloud' },
  { label: 'AWS', category: 'Cloud' },
  { label: 'Docker', category: 'Cloud', iconId: 'docker' },
  { label: 'Kubernetes', category: 'Cloud', iconId: 'kubernetes' },
  { label: 'NGINX', category: 'Cloud', iconId: 'nginx' },
  { label: 'GitHub Actions', category: 'Cloud', iconId: 'githubactions' },

  // Mobile & Desktop
  { label: 'Flutter', category: 'Mobile', iconId: 'flutter' },
  { label: 'Dart', category: 'Mobile', iconId: 'dart' },
  { label: 'React Native', category: 'Mobile', iconId: 'react' },
  { label: 'Expo', category: 'Mobile', iconId: 'expo' },
  { label: 'Kotlin', category: 'Mobile', iconId: 'kotlin' },
  { label: 'Swift', category: 'Mobile', iconId: 'swift' },
  { label: 'Ionic', category: 'Mobile', iconId: 'ionic' },
  { label: 'Tauri', category: 'Desktop', iconId: 'tauri' },
  { label: 'Electron', category: 'Desktop', iconId: 'electron' },

  // Auth, Payments, Email & Monitoring
  { label: 'Clerk', category: 'Auth & SaaS', iconId: 'clerk' },
  { label: 'Auth0', category: 'Auth & SaaS', iconId: 'auth0' },
  { label: 'Better Auth', category: 'Auth & SaaS' },
  { label: 'Stripe', category: 'Auth & SaaS', iconId: 'stripe' },
  { label: 'Midtrans', category: 'Auth & SaaS' },
  { label: 'Xendit', category: 'Auth & SaaS' },
  { label: 'Resend', category: 'Auth & SaaS', iconId: 'resend' },
  { label: 'Sentry', category: 'Auth & SaaS', iconId: 'sentry' },
  { label: 'PostHog', category: 'Auth & SaaS', iconId: 'posthog' },

  // Maps, Charts & 3D
  { label: 'Three.js', category: 'Maps / Viz', iconId: 'threejs' },
  { label: 'D3.js', category: 'Maps / Viz', iconId: 'd3' },
  { label: 'Chart.js', category: 'Maps / Viz', iconId: 'chartjs' },
  { label: 'Recharts', category: 'Maps / Viz' },
  { label: 'Leaflet', category: 'Maps / Viz', iconId: 'leaflet' },
  { label: 'Mapbox', category: 'Maps / Viz', iconId: 'mapbox' },

  // Testing
  { label: 'Vitest', category: 'Testing', iconId: 'vitest' },
  { label: 'Jest', category: 'Testing', iconId: 'jest' },
  { label: 'Playwright', category: 'Testing' },
  { label: 'Cypress', category: 'Testing', iconId: 'cypress' },

  // AI / ML & Data
  { label: 'LangChain', category: 'AI / Data', iconId: 'langchain' },
  { label: 'LlamaIndex', category: 'AI / Data' },
  { label: 'Vercel AI SDK', category: 'AI / Data', iconId: 'vercel' },
  { label: 'OpenAI SDK', category: 'AI / Data' },
  { label: 'Gemini API', category: 'AI / Data', iconId: 'gemini' },
  { label: 'Anthropic SDK', category: 'AI / Data', iconId: 'anthropic' },
  { label: 'Hugging Face', category: 'AI / Data', iconId: 'huggingface' },
  { label: 'Ollama', category: 'AI / Data', iconId: 'ollama' },
  { label: 'PyTorch', category: 'AI / Data', iconId: 'pytorch' },
  { label: 'TensorFlow', category: 'AI / Data', iconId: 'tensorflow' },
  { label: 'scikit-learn', category: 'AI / Data', iconId: 'scikitlearn' },
  { label: 'pandas', category: 'AI / Data', iconId: 'pandas' },
  { label: 'NumPy', category: 'AI / Data', iconId: 'numpy' },
  { label: 'Jupyter', category: 'AI / Data', iconId: 'jupyter' },
  { label: 'pgvector', category: 'AI / Data', iconId: 'postgresql' }
] as const;

export function findTechStackPresetByValue(rawValue: string): TechStackPreset | null {
  const normalized = rawValue.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normalized) return null;
  return (
    TECH_STACK_PRESETS.find(
      (preset) => preset.value.replace(/\s+/g, ' ').trim().toLowerCase() === normalized
    ) ?? null
  );
}

export function getCustomTechSuggestions(
  rawInput: string,
  limit = 6
): TechStackSuggestion[] {
  const parts = rawInput.split(',');
  const activeQuery = (parts.pop() ?? '').trim().toLowerCase();
  const chosenSet = new Set(
    parts.map((part) => part.trim().toLowerCase()).filter(Boolean)
  );

  const filtered = POPULAR_TECH_SUGGESTIONS.filter((item) => {
    const labelLower = item.label.toLowerCase();
    if (chosenSet.has(labelLower)) return false;
    if (!activeQuery) return true;
    return (
      labelLower.includes(activeQuery) ||
      item.category.toLowerCase().includes(activeQuery)
    );
  });

  // Prioritize prefix matches when typing
  if (activeQuery) {
    filtered.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(activeQuery) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(activeQuery) ? 0 : 1;
      return aStarts - bStarts;
    });
  }

  return filtered.slice(0, limit);
}

export function applyCustomTechSuggestion(rawInput: string, suggestionLabel: string): string {
  const parts = rawInput.split(',');
  parts.pop();
  const existing = parts.map((part) => part.trim()).filter(Boolean);
  const exists = existing.some((item) => item.toLowerCase() === suggestionLabel.toLowerCase());
  const next = exists ? existing : [...existing, suggestionLabel];
  return `${next.join(', ')}, `.slice(0, 240);
}
