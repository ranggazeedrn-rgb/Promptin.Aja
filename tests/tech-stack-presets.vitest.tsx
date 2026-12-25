import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/hooks/useToast';
import { WorkspaceModeProvider } from '../src/hooks/useWorkspaceMode';
import { buildExportDoc } from '../src/lib/export-builders';
import { TECH_STACK_PRESETS, findTechStackPresetByValue } from '../src/lib/tech-stack-presets';
import { BuatPRD } from '../src/pages/BuatPRD';
import type { PrdDocument } from '../src/types';

const mockUseAuth = vi.fn();
const mockUsePrdStore = vi.fn();
const mockCreateDraft = vi.fn();
const mockSetDraft = vi.fn();
const mockSyncQuota = vi.fn();
const mockRequestClarify = vi.fn();
const mockFetchAiSlots = vi.fn();

vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('../src/hooks/usePrdStore', () => ({
  usePrdStore: () => mockUsePrdStore()
}));

vi.mock('../src/services/firestore', () => ({
  loadUserWorkspaceMode: vi.fn().mockResolvedValue(null),
  saveUserWorkspaceMode: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('../src/services/api', () => ({
  requestClarifyQuestions: (...args: unknown[]) => mockRequestClarify(...args),
  fetchAiSlots: (...args: unknown[]) => mockFetchAiSlots(...args)
}));

vi.mock('../src/components/AppTopline', () => ({
  AppTopline: ({ right }: { right?: React.ReactNode }) => <div data-testid="topline">{right}</div>
}));

vi.mock('../src/components/AppFooter', () => ({
  AppFooter: () => <footer />
}));

vi.mock('../src/components/AuthDialog', () => ({
  AuthDialog: () => null
}));

vi.mock('../src/components/ModelSelector', () => ({
  ModelSelector: () => <div data-testid="model-selector" />
}));

vi.mock('../src/components/AnimatedHeading', () => ({
  AnimatedHeading: ({ text }: { text: string }) => <h2>{text}</h2>
}));

function renderBuatPrd() {
  return render(
    <MemoryRouter initialEntries={['/buat']}>
      <ToastProvider>
        <WorkspaceModeProvider>
          <BuatPRD />
        </WorkspaceModeProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Compact Tech Stack pill + Bottom Sheet on #/buat', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();

    mockUseAuth.mockReturnValue({
      user: null,
      authReady: true,
      ensureAnonymous: vi.fn().mockResolvedValue(undefined)
    });
    mockCreateDraft.mockImplementation((idea, projectType, questions, techStack) => ({
      idea,
      projectType,
      questions,
      techStack,
      answers: {},
      skipped: {},
      index: 0,
      startedAt: '2026-12-22T00:00:00.000Z'
    }));
    mockUsePrdStore.mockReturnValue({
      draft: null,
      prds: [],
      quota: { date: '2026-12-22', used: 0, limit: 5, remaining: 5, isAdmin: false },
      createDraft: mockCreateDraft,
      setDraft: mockSetDraft,
      syncQuota: mockSyncQuota
    });
    mockRequestClarify.mockResolvedValue({ questions: [] });
    mockFetchAiSlots.mockResolvedValue({ slots: [], isAdmin: false, isPro: false });
  });

  it('defines all 18 compatible combo presets (10 free, 8 pro) with unique IDs and matches values case-insensitively', () => {
    expect(TECH_STACK_PRESETS).toHaveLength(18);
    expect(new Set(TECH_STACK_PRESETS.map((p) => p.id)).size).toBe(18);
    expect(TECH_STACK_PRESETS.filter((p) => p.tier === 'free')).toHaveLength(10);
    expect(TECH_STACK_PRESETS.filter((p) => p.tier === 'pro')).toHaveLength(8);
    const matched = findTechStackPresetByValue(
      '  react, vite, typescript, tailwind css, firebase auth & firestore, vercel '
    );
    expect(matched?.id).toBe('firebase-serverless');
    expect(matched?.shortName).toBe('Firebase Serverless');
  });

  it('stays hidden in Simple Mode and shows a single compact trigger pill in Developer Mode', async () => {
    const user = userEvent.setup();
    const { container } = renderBuatPrd();

    const collapseEl = container.querySelector('.mode-collapse');
    expect(collapseEl).toHaveAttribute('aria-hidden', 'true');
    expect(collapseEl).not.toHaveClass('is-open');

    await user.click(screen.getByRole('button', { name: 'Developer' }));
    expect(collapseEl).toHaveAttribute('aria-hidden', 'false');
    expect(collapseEl).toHaveClass('is-open');

    const trigger = screen.getByRole('button', { name: 'Pilih Tech Stack' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens portal bottom sheet with all official logos, selects preset, auto-closes, and supports Escape', async () => {
    window.localStorage.setItem('promptin_workspace_mode', 'developer');
    const user = userEvent.setup();
    renderBuatPrd();

    const trigger = screen.getByRole('button', { name: 'Pilih Tech Stack' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /Pilih paket kombinasi stack/i });
    expect(dialog).toBeInTheDocument();

    for (const preset of TECH_STACK_PRESETS) {
      const escapedName = preset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const card = within(dialog).getByRole('button', {
        name: new RegExp(escapedName),
        pressed: false
      });
      expect(card.querySelectorAll('[data-tech-icon]')).toHaveLength(preset.icons.length);
    }

    // Filter by category tabs inside the sheet
    await user.click(within(dialog).getByRole('tab', { name: /Backend & API/i }));
    expect(
      within(dialog).getByRole('button', {
        name: /Edge API \(Hono \+ Bun \+ Drizzle\)/i,
        pressed: false
      })
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', {
        name: /Firebase Serverless \(Promptin Style\)/i,
        pressed: false
      })
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('tab', { name: /AI & Data/i }));
    expect(
      within(dialog).getByRole('button', {
        name: /AI \/ RAG Agent \(LangChain \+ pgvector\)/i,
        pressed: false
      })
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('tab', { name: /Semua/i }));

    // Select Firebase Serverless -> closes sheet and updates pill with stacked icons
    await user.click(
      within(dialog).getByRole('button', {
        name: /Firebase Serverless \(Promptin Style\)/i,
        pressed: false
      })
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const updatedTrigger = screen.getByRole('button', { name: 'Stack: Firebase Serverless' });
    expect(updatedTrigger.querySelectorAll('[data-stacked-icon]')).toHaveLength(5);

    // Re-open, toggle info drawer without closing dialog, then close with Escape
    await user.click(updatedTrigger);
    const reopened = screen.getByRole('dialog');
    const infoBtn = within(reopened).getByRole('button', {
      name: /Detail estimasi Firebase Serverless \(Promptin Style\)/i
    });
    expect(infoBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(infoBtn);
    expect(infoBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(reopened).getByText(/1–2 hari MVP/i)).toBeInTheDocument();
    expect(within(reopened).getByText(/2\/5 · Rendah/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('autocompletes custom tech stack tags via click and keyboard and applies clean comma-separated stack', async () => {
    window.localStorage.setItem('promptin_workspace_mode', 'developer');
    const user = userEvent.setup();
    renderBuatPrd();

    await user.click(screen.getByRole('button', { name: 'Pilih Tech Stack' }));
    const dialog = screen.getByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /Kustom \/ Tulis Sendiri/i }));
    const customInput = within(dialog).getByLabelText(/Stack kustom/i) as HTMLInputElement;

    // Type partial query and click suggestion
    await user.type(customInput, 'Supa');
    const supabaseOpt = within(dialog).getByRole('option', { name: /Supabase/i });
    await user.click(supabaseOpt);
    expect(customInput.value).toBe('Supabase, ');

    // Type second partial query and insert via ArrowDown + Enter
    await user.type(customInput, 'Hon');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(customInput.value).toBe('Supabase, Hono, ');

    await user.click(within(dialog).getByRole('button', { name: 'Terapkan' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stack: Supabase, Hono/i })).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Ide singkat proyek/i),
      'Aplikasi kasir kafe kecil dengan pencatatan stok harian dan laporan penjualan.'
    );
    await user.click(screen.getByRole('button', { name: /Lanjut ke Klarifikasi PRD/i }));

    expect(mockCreateDraft).toHaveBeenCalledWith(
      expect.stringContaining('[Tech Stack pilihan: Supabase, Hono]'),
      'web-crud',
      [],
      'Supabase, Hono'
    );
  });

  it('gates 8 Pro presets behind upgrade modal for regular users and unlocks all 18 for Admin/Pro', async () => {
    window.localStorage.setItem('promptin_workspace_mode', 'developer');
    const user = userEvent.setup();
    const { unmount } = renderBuatPrd();

    await user.click(screen.getByRole('button', { name: 'Pilih Tech Stack' }));
    const sheet = screen.getByRole('dialog', { name: /Pilih paket kombinasi stack/i });
    const proCards = sheet.querySelectorAll('button[data-preset-tier="pro"]');
    expect(proCards).toHaveLength(8);
    expect(sheet.querySelectorAll('button[data-locked="true"]')).toHaveLength(8);

    // Clicking a Pro preset opens the Pro upgrade modal and does not select it
    await user.click(
      within(sheet).getByRole('button', { name: /T3 \/ Type-Safe SaaS/i, pressed: false })
    );
    const upgradeDialog = await screen.findByRole('dialog', { name: /Akses Tech Stack Pro/i });
    expect(upgradeDialog).toBeInTheDocument();

    // First Escape closes only the upgrade modal, keeping the picker sheet open
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Akses Tech Stack Pro/i })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /Pilih paket kombinasi stack/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pilih Tech Stack' })).toBeInTheDocument();
    unmount();

    // Verified Admin unlocks all 18 presets without lock badges or upgrade modal
    mockFetchAiSlots.mockResolvedValue({ slots: [], isAdmin: true, isPro: true });
    renderBuatPrd();

    await user.click(screen.getByRole('button', { name: 'Pilih Tech Stack' }));
    const adminSheet = screen.getByRole('dialog', { name: /Pilih paket kombinasi stack/i });
    expect(await within(adminSheet).findAllByRole('button', { pressed: false })).toHaveLength(18);
    expect(adminSheet.querySelectorAll('button[data-locked="true"]')).toHaveLength(0);

    await user.click(
      within(adminSheet).getByRole('button', { name: /T3 \/ Type-Safe SaaS/i, pressed: false })
    );
    expect(screen.queryByRole('dialog', { name: /Akses Tech Stack Pro/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stack: T3 SaaS' })).toBeInTheDocument();
  });

  it('propagates techStack into ARCHITECTURE.md, DATABASE.md, API_SPEC.md, and DESIGN.md exports', () => {
    const samplePrd: PrdDocument = {
      id: 'prd-stack-test',
      title: 'Sistem Kasir',
      projectType: 'web-crud',
      idea: 'Aplikasi kasir web modern.',
      techStack: 'FastAPI, Python, PostgreSQL, React, Tailwind CSS',
      answers: {},
      skipped: {},
      sections: [
        { id: 'ringkasan', title: 'Ringkasan', content: 'Aplikasi kasir cepat.' },
        { id: 'fitur', title: 'Fitur', content: 'Transaksi dan laporan.' }
      ],
      currentVersion: 1,
      versions: [],
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z'
    };

    for (const kind of ['architecture', 'database', 'api-spec', 'design'] as const) {
      const doc = buildExportDoc(kind, samplePrd, samplePrd.sections, 1);
      expect(doc.content).toContain('FastAPI, Python, PostgreSQL, React, Tailwind CSS');
    }
  });
});
