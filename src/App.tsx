import { useEffect, useRef } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { AuthProvider } from './hooks/useAuth';
import { PrdStoreProvider } from './hooks/usePrdStore';
import { ToastProvider } from './hooks/useToast';
import { Admin } from './pages/Admin';
import { BuatPRD } from './pages/BuatPRD';
import { CaraKerja } from './pages/CaraKerja';
import { ChatAI } from './pages/ChatAI';
import { DesignWorkspace } from './pages/DesignWorkspace';
import { EditorPRD } from './pages/EditorPRD';
import { FAQ } from './pages/FAQ';
import { Harga } from './pages/Harga';
import { Klarifikasi } from './pages/Klarifikasi';
import { Landing } from './pages/Landing';
import { NotFound } from './pages/NotFound';
import { Privasi } from './pages/Privasi';
import { Riwayat } from './pages/Riwayat';
import { Syarat } from './pages/Syarat';
import { TaskPrompt } from './pages/TaskPrompt';
import { Template } from './pages/Template';

function getPageTitle(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  switch (pathname) {
    case '/':
      return '';
    case '/cara-kerja':
      return 'Cara Kerja';
    case '/harga':
      return 'Paket & Kuota';
    case '/template':
      return 'Template';
    case '/faq':
      return 'Tanya Jawab';
    case '/buat':
      return 'Buat PRD';
    case '/klarifikasi':
      return 'Klarifikasi';
    case '/editor':
      return params.get('sample') === '1' ? 'Contoh PRD' : 'Editor PRD';
    case '/task-prompt':
      return 'Task Prompt';
    case '/riwayat':
      return 'Riwayat';
    case '/chat':
      return 'Asisten AI';
    case '/desain':
    case routeMatchDesain(pathname):
      return 'Live Design Canvas';
    case '/admin':
      return 'Admin Provider AI';
    case '/privasi':
      return 'Kebijakan Privasi';
    case '/syarat':
      return 'Syarat & Ketentuan';
    default:
      return 'Halaman tidak ditemukan';
  }
}

function routeMatchDesain(pathname: string): string {
  if (pathname.startsWith('/desain/')) return '/desain';
  return pathname;
}

function AppShell() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const title = getPageTitle(location.pathname, location.search);
    document.title = title ? `${title} · Promptin.Aja` : 'Promptin.Aja · Tulis ide, jadi PRD';
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  return (
    <>
      <a
        className="skip-link"
        href="#konten"
        onClick={(event) => {
          event.preventDefault();
          const main = mainRef.current;
          if (!main) return;
          main.focus({ preventScroll: true });
          if (main.getBoundingClientRect().top < 0) {
            window.scrollTo(0, 0);
          }
        }}
      >
        Langsung ke konten
      </a>

      <Header />

      <main id="konten" tabIndex={-1} ref={mainRef}>
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/cara-kerja" element={<CaraKerja />} />
            <Route path="/harga" element={<Harga />} />
            <Route path="/template" element={<Template />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/buat" element={<BuatPRD />} />
            <Route path="/klarifikasi" element={<Klarifikasi />} />
            <Route path="/editor" element={<EditorPRD />} />
            <Route path="/task-prompt" element={<TaskPrompt />} />
            <Route path="/riwayat" element={<Riwayat />} />
            <Route path="/chat" element={<ChatAI />} />
            <Route path="/desain" element={<DesignWorkspace />} />
            <Route path="/desain/:prdId" element={<DesignWorkspace />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/privasi" element={<Privasi />} />
            <Route path="/syarat" element={<Syarat />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>
    </>
  );
}

export function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <ToastProvider>
          <PrdStoreProvider>
            <AppShell />
          </PrdStoreProvider>
        </ToastProvider>
      </AuthProvider>
    </HashRouter>
  );
}
