import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePrdStore } from '../hooks/usePrdStore';

interface NavItem {
  key: string;
  label: string;
  to: string;
}

const APP_NAV: NavItem[] = [
  { key: 'buat', label: 'Buat PRD', to: '/buat' },
  { key: 'template', label: 'Template', to: '/template' },
  { key: 'chat', label: 'Asisten AI', to: '/chat' },
  { key: 'riwayat', label: 'Riwayat', to: '/riwayat' },
  { key: 'admin', label: 'Admin', to: '/admin' }
];

const LANDING_NAV: NavItem[] = [
  { key: 'cara-kerja', label: 'Cara Kerja', to: '/cara-kerja' },
  { key: 'template', label: 'Template', to: '/template' },
  { key: 'faq', label: 'Tanya Jawab', to: '/faq' },
  { key: 'chat', label: 'Asisten AI', to: '/chat' },
  { key: 'buat', label: 'Buat PRD', to: '/buat' }
];

const MOBILE_NAV: NavItem[] = [
  { key: '', label: 'Beranda', to: '/' },
  { key: 'cara-kerja', label: 'Cara Kerja', to: '/cara-kerja' },
  { key: 'template', label: 'Template', to: '/template' },
  { key: 'faq', label: 'Tanya Jawab', to: '/faq' },
  { key: 'chat', label: 'Asisten AI', to: '/chat' },
  { key: 'buat', label: 'Buat PRD', to: '/buat' },
  { key: 'riwayat', label: 'Riwayat', to: '/riwayat' },
  { key: 'admin', label: 'Admin', to: '/admin' }
];

function getActiveKey(pathname: string): string {
  if (
    pathname === '/buat' ||
    pathname === '/klarifikasi' ||
    pathname === '/editor' ||
    pathname === '/task-prompt'
  ) {
    return 'buat';
  }
  if (pathname === '/chat') return 'chat';
  if (pathname === '/riwayat') return 'riwayat';
  if (pathname === '/admin') return 'admin';
  if (pathname === '/cara-kerja') return 'cara-kerja';
  if (pathname === '/template') return 'template';
  if (pathname === '/faq') return 'faq';
  return '';
}

function isInfoRoute(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/cara-kerja' ||
    pathname === '/template' ||
    pathname === '/faq'
  );
}

export function Header() {
  const location = useLocation();
  const { health, healthStatusText } = usePrdStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobilePill, setIsMobilePill] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 768px)').matches
      : false
  );

  const headerRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const activeKey = getActiveKey(location.pathname);
  const desktopNav = isInfoRoute(location.pathname) ? LANDING_NAV : APP_NAV;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.body.classList.toggle('is-locked', menuOpen);
    return () => {
      document.body.classList.remove('is-locked');
    };
  }, [menuOpen]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const mobileQuery = window.matchMedia('(max-width: 768px)');
    const onMobileChange = (event: MediaQueryListEvent) => setIsMobilePill(event.matches);
    setIsMobilePill(mobileQuery.matches);
    mobileQuery.addEventListener('change', onMobileChange);

    const desktopQuery = window.matchMedia('(min-width: 1021px)');
    const onDesktopChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    desktopQuery.addEventListener('change', onDesktopChange);

    return () => {
      mobileQuery.removeEventListener('change', onMobileChange);
      desktopQuery.removeEventListener('change', onDesktopChange);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const firstLink = mobileMenuRef.current?.querySelector<HTMLElement>('a, button');
    firstLink?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };

    const onDocClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        headerRef.current &&
        !headerRef.current.contains(target) &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    };
  }, [menuOpen]);

  const pillLabel = isMobilePill ? 'AI AKTIF' : 'Provider AI Aktif';

  return (
    <>
      <div className="site-header__blend">
        <Link className="brand" to="/" aria-label="Promptin.Aja Beranda">
          Promptin.Aja
        </Link>
        <nav className="primary-nav" id="primary-nav" aria-label="Navigasi utama">
          {desktopNav.map((item) => (
            <Link
              key={item.key}
              className="nav-link"
              to={item.to}
              aria-current={item.key === activeKey ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <header className="site-header" id="site-header" ref={headerRef}>
        <div className="site-header__inner">
          <div className="site-header__actions">
            <span
              className="status-pill"
              id="status-pill"
              title={healthStatusText}
              data-gateway-active={health.active ? 'true' : 'false'}
            >
              <span
                className={`status-pill__dot${health.active ? '' : ' is-off'}`}
                aria-hidden="true"
              />
              <span className="status-pill__label">{pillLabel}</span>
            </span>
            <button
              ref={toggleRef}
              className="menu-toggle"
              id="menu-toggle"
              type="button"
              aria-expanded={menuOpen ? 'true' : 'false'}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? 'Tutup' : 'Menu'}
            </button>
          </div>
        </div>
      </header>

      <div
        ref={mobileMenuRef}
        className="mobile-menu"
        id="mobile-menu"
        role="dialog"
        aria-modal="false"
        aria-label="Menu navigasi"
        hidden={!menuOpen}
      >
        <nav className="mobile-menu__nav" id="mobile-nav" aria-label="Menu navigasi">
          {MOBILE_NAV.map((item, index) => {
            const current = Boolean(item.key && item.key === activeKey);
            return (
              <Link
                key={item.to}
                className="mobile-nav-link"
                to={item.to}
                aria-current={current ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <span>{item.label}</span>
                <span className="mono">{String(index + 1).padStart(2, '0')}</span>
              </Link>
            );
          })}
        </nav>
        <p className="mono mobile-menu__note">
          PROMPTIN.AJA · TULIS IDE, JADI PRD · PROVIDER AI AKTIF
        </p>
      </div>
    </>
  );
}
