import { Plug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { AuthDialog } from './AuthDialog';
import { HarnessBridgeDialog } from './HarnessBridgeDialog';
import { WorkspaceModeSwitcher } from './WorkspaceModeSwitcher';

interface NavItem {
  key: string;
  label: string;
  to: string;
}

const PRIMARY_NAV: NavItem[] = [
  { key: 'buat', label: 'Buat PRD', to: '/buat' },
  { key: 'template', label: 'Template', to: '/template' },
  { key: 'chat', label: 'Tanya Pomi', to: '/chat' },
  { key: 'riwayat', label: 'Riwayat', to: '/riwayat' },
  { key: 'admin', label: 'Admin', to: '/admin' }
];

const MOBILE_NAV: NavItem[] = [
  { key: '', label: 'Beranda', to: '/' },
  { key: 'buat', label: 'Buat PRD', to: '/buat' },
  { key: 'template', label: 'Template', to: '/template' },
  { key: 'chat', label: 'Tanya Pomi', to: '/chat' },
  { key: 'riwayat', label: 'Riwayat', to: '/riwayat' },
  { key: 'admin', label: 'Admin', to: '/admin' },
  { key: 'cara-kerja', label: 'Cara Kerja', to: '/cara-kerja' },
  { key: 'harga', label: 'Harga', to: '/harga' },
  { key: 'faq', label: 'Tanya Jawab', to: '/faq' }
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
  if (pathname === '/harga') return 'harga';
  if (pathname === '/template') return 'template';
  if (pathname === '/faq') return 'faq';
  return '';
}

function formatShortAccountLabel(email: string | null | undefined): string {
  if (!email) return 'Akun Aktif';
  const local = email.split('@')[0]?.trim() || email;
  return local.length > 16 ? `${local.slice(0, 14)}…` : local;
}

export function Header() {
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const activeKey = getActiveKey(location.pathname);
  const isAdminRoute =
    location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  const isAnon = !user || user.isAnonymous;
  const accountLabel = formatShortAccountLabel(user?.email);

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

    const desktopQuery = window.matchMedia('(min-width: 1021px)');
    const onDesktopChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    desktopQuery.addEventListener('change', onDesktopChange);

    return () => {
      desktopQuery.removeEventListener('change', onDesktopChange);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const getFocusable = (): HTMLElement[] => {
      const container = mobileMenuRef.current;
      if (!container) return [];
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
      );
    };

    const initialFocusables = getFocusable();
    initialFocusables[0]?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
        return;
      }

      if (event.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (
            !(active instanceof HTMLElement) ||
            !mobileMenuRef.current?.contains(active) ||
            active === first
          ) {
            event.preventDefault();
            last?.focus();
          }
        } else if (
          !(active instanceof HTMLElement) ||
          !mobileMenuRef.current?.contains(active) ||
          active === last
        ) {
          event.preventDefault();
          first?.focus();
        }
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

  const handleSignOut = async () => {
    await signOut();
    setMenuOpen(false);
    showToast('Keluar sesi berhasil.');
  };

  const mobileMenuPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <>
            {menuOpen ? (
              <div
                className="mobile-menu-backdrop z-[90]"
                aria-hidden="true"
                onClick={() => setMenuOpen(false)}
              />
            ) : null}
            <div
              ref={mobileMenuRef}
              className="mobile-menu z-[100]"
              id="mobile-menu"
              role="dialog"
              aria-modal={menuOpen ? 'true' : 'false'}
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

              <div className="mobile-menu__mode">
                <span className="mono mobile-menu__mode-label">MODE WORKSPACE</span>
                <WorkspaceModeSwitcher tone="dark" />
              </div>

              <div className="mobile-menu__auth">
                {isAnon ? (
                  <button
                    type="button"
                    className="btn btn--on-dark btn--sm"
                    onClick={() => {
                      setMenuOpen(false);
                      setAuthOpen(true);
                    }}
                  >
                    +2 Kuota Gratis · Masuk
                  </button>
                ) : (
                  <div className="mobile-menu__account">
                    <span className="mono">{user?.email || 'Akun Aktif'}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="btn btn--on-dark btn--xs inline-flex items-center gap-1"
                        onClick={() => {
                          setMenuOpen(false);
                          setMcpOpen(true);
                        }}
                      >
                        <Plug size={12} aria-hidden="true" />
                        <span>MCP Global</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--outline-dark btn--xs"
                        onClick={() => {
                          void handleSignOut();
                        }}
                      >
                        Keluar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <p className="mono mobile-menu__note">
                PROMPTIN.AJA · TULIS IDE, JADI PRD
              </p>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <>
      <div className={`site-header__blend${isAdminRoute ? ' site-header__blend--admin' : ''}`}>
        <Link className="brand font-serif" to="/" aria-label="Promptin.Aja Beranda">
          Promptin.Aja
        </Link>
        <nav className="primary-nav" id="primary-nav" aria-label="Navigasi utama">
          {PRIMARY_NAV.map((item) => (
            <Link
              key={item.key}
              className="nav-link font-sans"
              to={item.to}
              aria-current={item.key === activeKey ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <header
        className={`site-header${
          isAdminRoute
            ? ' site-header--admin bg-[#fcfbf9]/92 backdrop-blur-md border-b border-black/5'
            : ''
        }`}
        id="site-header"
        ref={headerRef}
      >
        <div className="site-header__inner">
          <div className="site-header__actions">
            <div className="header-mode-wrap">
              <WorkspaceModeSwitcher compact />
            </div>

            <div className="header-auth-wrap">
              {isAnon ? (
                <button
                  type="button"
                  className="header-auth-btn"
                  onClick={() => setAuthOpen(true)}
                >
                  +2 Kuota Gratis
                </button>
              ) : (
                <div
                  className="header-account-pill"
                  role="group"
                  aria-label={`Masuk sebagai ${user?.email || 'Akun Aktif'}`}
                >
                  <span className="header-account-pill__dot" aria-hidden="true" />
                  <span className="header-account-pill__name" title={user?.email || undefined}>
                    {accountLabel}
                  </span>
                  <button
                    type="button"
                    className="header-account-pill__logout"
                    onClick={() => setMcpOpen(true)}
                    title="Buka setup MCP Global Akun (Setup 1×)"
                  >
                    MCP
                  </button>
                  <button
                    type="button"
                    className="header-account-pill__logout"
                    onClick={() => {
                      void handleSignOut();
                    }}
                  >
                    Keluar
                  </button>
                </div>
              )}
            </div>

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

      {mobileMenuPortal}

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      <HarnessBridgeDialog
        open={mcpOpen}
        onClose={() => setMcpOpen(false)}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
      />
    </>
  );
}
