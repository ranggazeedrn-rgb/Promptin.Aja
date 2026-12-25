import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Admin } from '../src/pages/Admin';

const mockUseAuth = vi.fn();
const mockShowToast = vi.fn();
const mockSyncHealth = vi.fn().mockResolvedValue(undefined);
const mockSyncQuota = vi.fn().mockResolvedValue(undefined);

const mockFetchAdminProviders = vi.fn();
const mockFetchAdminLogs = vi.fn();
const mockFetchAdminSkills = vi.fn();
const mockFetchAdminAiSlots = vi.fn();
const mockFetchAdminOutputConfig = vi.fn();

vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('../src/hooks/usePrdStore', () => ({
  usePrdStore: () => ({
    quota: { limit: 5, used: 1, remaining: 4, resetsAt: new Date().toISOString() },
    syncHealth: mockSyncHealth,
    syncQuota: mockSyncQuota
  })
}));

vi.mock('../src/hooks/useToast', () => ({
  useToast: () => ({ showToast: mockShowToast })
}));

vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/api')>();
  return {
    ...actual,
    fetchAdminProviders: () => mockFetchAdminProviders(),
    fetchAdminLogs: () => mockFetchAdminLogs(),
    fetchAdminSkills: () => mockFetchAdminSkills(),
    fetchAdminAiSlots: () => mockFetchAdminAiSlots(),
    fetchAdminOutputConfig: () => mockFetchAdminOutputConfig()
  };
});

const DEFAULT_OUTPUT_CONFIG = {
  extraSections: [],
  exportFormats: ['markdown']
};

function renderAdmin() {
  return render(
    <MemoryRouter>
      <Admin />
    </MemoryRouter>
  );
}

describe('Admin page hook order stability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchAdminProviders.mockResolvedValue({
      providers: [],
      storage: 'memory'
    });
    mockFetchAdminLogs.mockResolvedValue({
      logs: [],
      quota: {
        dailyLimit: 5,
        totalToday: 0,
        activeUsersToday: 0,
        exhaustedUsersToday: 0,
        users: []
      }
    });
    mockFetchAdminSkills.mockResolvedValue({ skills: [] });
    mockFetchAdminAiSlots.mockResolvedValue({ slots: [] });
    mockFetchAdminOutputConfig.mockResolvedValue({
      config: DEFAULT_OUTPUT_CONFIG,
      defaults: DEFAULT_OUTPUT_CONFIG
    });
  });

  it('transitions from authReady=false to signed-out to loaded admin and switches all 6 tabs without hook errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // 1. Initial auth check (early return: !authReady)
    mockUseAuth.mockReturnValue({
      user: null,
      authReady: false,
      redirectPending: false,
      redirectError: null,
      clearRedirectError: vi.fn(),
      signInGoogle: vi.fn(),
      signOut: vi.fn()
    });

    const { rerender } = renderAdmin();
    expect(screen.getByText(/Memeriksa autentikasi/i)).toBeInTheDocument();

    // 2. Signed out (early return: !googleAdmin)
    mockUseAuth.mockReturnValue({
      user: null,
      authReady: true,
      redirectPending: false,
      redirectError: null,
      clearRedirectError: vi.fn(),
      signInGoogle: vi.fn(),
      signOut: vi.fn()
    });
    rerender(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /Masuk dengan Google/i })).toBeInTheDocument();

    // 3. Authenticated admin (transitions through loading -> loaded with empty data)
    mockUseAuth.mockReturnValue({
      user: {
        uid: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Admin User',
        isAnonymous: false
      },
      authReady: true,
      redirectPending: false,
      redirectError: null,
      clearRedirectError: vi.fn(),
      signInGoogle: vi.fn(),
      signOut: vi.fn()
    });
    rerender(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Ringkasan/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    const tabLabels = [
      /Provider AI/i,
      /Slot Model/i,
      /Skill AI/i,
      /Output AI/i,
      /Log/i,
      /Ringkasan/i
    ];

    for (const label of tabLabels) {
      await user.click(screen.getByRole('tab', { name: label }));
    }

    const hookErrors = consoleErrorSpy.mock.calls.filter((args) =>
      args.some((arg) =>
        /more hooks|fewer hooks|order of hooks|error #310|error #300/i.test(String(arg))
      )
    );
    expect(hookErrors).toHaveLength(0);
    consoleErrorSpy.mockRestore();
  });

  it('switches all 6 tabs with populated provider/log/slot data without hook errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mockFetchAdminProviders.mockResolvedValue({
      providers: [
        {
          id: 'prov-1',
          name: 'Gemini Test',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: 'gemini-2.5-flash',
          keyMask: 'AIza...1234',
          isActive: true,
          priority: 1,
          dailyLimit: 100,
          usedToday: 2,
          createdAt: new Date().toISOString()
        }
      ],
      storage: 'memory'
    });
    mockFetchAdminLogs.mockResolvedValue({
      logs: [
        {
          id: 'log-1',
          kind: 'generate',
          providerId: 'prov-1',
          providerName: 'Gemini Test',
          modelId: 'gemini-2.5-flash',
          slotId: 'standar',
          statusCode: 200,
          latencyMs: 420,
          tokens: 1200,
          createdAt: new Date().toISOString()
        }
      ],
      quota: {
        dailyLimit: 5,
        totalToday: 1,
        activeUsersToday: 1,
        exhaustedUsersToday: 0,
        users: []
      }
    });
    mockFetchAdminAiSlots.mockResolvedValue({
      slots: [
        {
          id: 'standar',
          label: 'Standar',
          order: 3,
          providerId: 'prov-1',
          modelId: 'gemini-2.5-flash',
          enabled: true,
          description: 'Default'
        }
      ]
    });

    mockUseAuth.mockReturnValue({
      user: {
        uid: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Admin User',
        isAnonymous: false
      },
      authReady: true,
      redirectPending: false,
      redirectError: null,
      clearRedirectError: vi.fn(),
      signInGoogle: vi.fn(),
      signOut: vi.fn()
    });

    renderAdmin();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Ringkasan/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    for (const label of [
      /Provider AI/i,
      /Slot Model/i,
      /Skill AI/i,
      /Output AI/i,
      /Log/i,
      /Ringkasan/i
    ]) {
      await user.click(screen.getByRole('tab', { name: label }));
    }

    const hookErrors = consoleErrorSpy.mock.calls.filter((args) =>
      args.some((arg) =>
        /more hooks|fewer hooks|order of hooks|error #310|error #300/i.test(String(arg))
      )
    );
    expect(hookErrors).toHaveLength(0);
    consoleErrorSpy.mockRestore();
  });
});
