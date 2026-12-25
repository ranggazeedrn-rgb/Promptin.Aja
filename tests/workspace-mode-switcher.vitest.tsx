import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceModeSwitcher } from '../src/components/WorkspaceModeSwitcher';
import { ToastProvider } from '../src/hooks/useToast';
import { WorkspaceModeProvider, useWorkspaceMode } from '../src/hooks/useWorkspaceMode';
import type { WorkspaceMode } from '../src/types';

const mockUseAuth = vi.fn();
const mockLoadUserWorkspaceMode = vi.fn<() => Promise<WorkspaceMode | null>>();
const mockSaveUserWorkspaceMode = vi.fn<(mode: WorkspaceMode) => Promise<void>>();

vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('../src/services/firestore', () => ({
  loadUserWorkspaceMode: () => mockLoadUserWorkspaceMode(),
  saveUserWorkspaceMode: (mode: WorkspaceMode) => mockSaveUserWorkspaceMode(mode)
}));

function renderSwitcher(props: Parameters<typeof WorkspaceModeSwitcher>[0] = {}) {
  return render(
    <WorkspaceModeProvider>
      <WorkspaceModeSwitcher {...props} />
    </WorkspaceModeProvider>
  );
}

describe('WorkspaceModeSwitcher', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockUseAuth.mockReturnValue({
      user: null,
      authReady: true
    });
    mockLoadUserWorkspaceMode.mockResolvedValue(null);
    mockSaveUserWorkspaceMode.mockResolvedValue(undefined);
  });

  it('renders Simple as active by default with proper ARIA attributes and sliding thumb', () => {
    const { container } = renderSwitcher();

    const group = screen.getByRole('group', { name: /Mode tampilan workspace/i });
    expect(group).toHaveAttribute('data-mode', 'simple');
    expect(container.querySelector('.workspace-mode-switcher__thumb')).toHaveAttribute(
      'aria-hidden',
      'true'
    );

    const simpleBtn = screen.getByRole('button', { name: /Simple/i });
    const devBtn = screen.getByRole('button', { name: /Developer/i });

    expect(simpleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(simpleBtn).toHaveClass('is-active');
    expect(devBtn).toHaveAttribute('aria-pressed', 'false');
    expect(devBtn).not.toHaveClass('is-active');
  });

  it('initializes from persisted localStorage value when set to developer', () => {
    window.localStorage.setItem('promptin_workspace_mode', 'developer');

    renderSwitcher();

    const group = screen.getByRole('group', { name: /Mode tampilan workspace/i });
    expect(group).toHaveAttribute('data-mode', 'developer');
    expect(screen.getByRole('button', { name: /Developer/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: /Simple/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('toggles between Simple and Developer modes on click and persists to localStorage', async () => {
    const user = userEvent.setup();
    renderSwitcher();

    const group = screen.getByRole('group', { name: /Mode tampilan workspace/i });
    const simpleBtn = screen.getByRole('button', { name: /Simple/i });
    const devBtn = screen.getByRole('button', { name: /Developer/i });

    await user.click(devBtn);
    expect(group).toHaveAttribute('data-mode', 'developer');
    expect(devBtn).toHaveAttribute('aria-pressed', 'true');
    expect(devBtn).toHaveClass('is-active');
    expect(simpleBtn).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('promptin_workspace_mode')).toBe('developer');

    await user.click(simpleBtn);
    expect(group).toHaveAttribute('data-mode', 'simple');
    expect(simpleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(simpleBtn).toHaveClass('is-active');
    expect(devBtn).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('promptin_workspace_mode')).toBe('simple');
  });

  it('ignores clicks on the already-active mode button', async () => {
    mockUseAuth.mockReturnValue({
      user: { uid: 'user-123', isAnonymous: false },
      authReady: true
    });
    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByRole('button', { name: /Simple/i }));
    expect(mockSaveUserWorkspaceMode).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Developer/i }));
    expect(mockSaveUserWorkspaceMode).toHaveBeenCalledTimes(1);
    expect(mockSaveUserWorkspaceMode).toHaveBeenCalledWith('developer');

    await user.click(screen.getByRole('button', { name: /Developer/i }));
    expect(mockSaveUserWorkspaceMode).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard activation with Enter and Space', async () => {
    const user = userEvent.setup();
    renderSwitcher();

    const simpleBtn = screen.getByRole('button', { name: /Simple/i });
    const devBtn = screen.getByRole('button', { name: /Developer/i });

    devBtn.focus();
    await user.keyboard('{Enter}');
    expect(devBtn).toHaveAttribute('aria-pressed', 'true');

    simpleBtn.focus();
    await user.keyboard(' ');
    expect(simpleBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('applies compact, dark tone, custom className, and responsive mobile label variants', () => {
    const { container } = renderSwitcher({
      compact: true,
      tone: 'dark',
      shortLabelOnMobile: true,
      className: 'workspace-mode-switcher--topline'
    });

    const group = screen.getByRole('group', { name: /Mode tampilan workspace/i });
    expect(group).toHaveClass(
      'workspace-mode-switcher',
      'is-compact',
      'is-dark',
      'is-responsive-label',
      'workspace-mode-switcher--topline'
    );

    const desktopLabel = container.querySelector('.workspace-mode-switcher__label-desktop');
    const mobileLabel = container.querySelector('.workspace-mode-switcher__label-mobile');
    expect(desktopLabel).toHaveTextContent('Developer');
    expect(mobileLabel).toHaveTextContent('Dev');
    expect(mobileLabel).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: 'Developer' })).toBeInTheDocument();
  });

  it('syncs cloud preference for permanent signed-in users but not for anonymous users', async () => {
    const { unmount } = renderSwitcher();
    expect(mockLoadUserWorkspaceMode).not.toHaveBeenCalled();
    unmount();

    mockUseAuth.mockReturnValue({
      user: { uid: 'anon-1', isAnonymous: true },
      authReady: true
    });
    const anonRender = renderSwitcher();
    expect(mockLoadUserWorkspaceMode).not.toHaveBeenCalled();
    anonRender.unmount();

    mockUseAuth.mockReturnValue({
      user: { uid: 'perm-1', isAnonymous: false },
      authReady: true
    });
    mockLoadUserWorkspaceMode.mockResolvedValueOnce('developer');
    renderSwitcher();

    await waitFor(() => {
      expect(screen.getByRole('group', { name: /Mode tampilan workspace/i })).toHaveAttribute(
        'data-mode',
        'developer'
      );
    });
    expect(mockLoadUserWorkspaceMode).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('promptin_workspace_mode')).toBe('developer');
  });

  it('does not overwrite a manual user toggle with a late cloud response', async () => {
    let resolveCloud!: (val: WorkspaceMode | null) => void;
    mockLoadUserWorkspaceMode.mockImplementationOnce(
      () =>
        new Promise<WorkspaceMode | null>((resolve) => {
          resolveCloud = resolve;
        })
    );
    mockUseAuth.mockReturnValue({
      user: { uid: 'perm-2', isAnonymous: false },
      authReady: true
    });

    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByRole('button', { name: /Developer/i }));
    expect(screen.getByRole('group')).toHaveAttribute('data-mode', 'developer');

    resolveCloud('simple');
    await waitFor(() => {
      expect(mockLoadUserWorkspaceMode).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole('group')).toHaveAttribute('data-mode', 'developer');
  });

  it('handles cloud save/load failures and localStorage errors gracefully', async () => {
    mockUseAuth.mockReturnValue({
      user: { uid: 'perm-3', isAnonymous: false },
      authReady: true
    });
    mockLoadUserWorkspaceMode.mockRejectedValueOnce(new Error('network error'));
    mockSaveUserWorkspaceMode.mockRejectedValueOnce(new Error('offline'));

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByRole('button', { name: /Developer/i }));
    expect(screen.getByRole('group')).toHaveAttribute('data-mode', 'developer');
    expect(setItemSpy).toHaveBeenCalled();
  });

  it('exposes toggleMode via useWorkspaceMode and throws outside provider', async () => {
    function ToggleProbe() {
      const { mode, isDeveloperMode, toggleMode } = useWorkspaceMode();
      return (
        <button type="button" onClick={toggleMode}>
          {`${mode}:${String(isDeveloperMode)}`}
        </button>
      );
    }

    const user = userEvent.setup();
    const { unmount } = render(
      <WorkspaceModeProvider>
        <ToggleProbe />
      </WorkspaceModeProvider>
    );

    const probe = screen.getByRole('button');
    expect(probe).toHaveTextContent('simple:false');
    await user.click(probe);
    expect(probe).toHaveTextContent('developer:true');
    unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<WorkspaceModeSwitcher />)).toThrow(
      'useWorkspaceMode must be used inside WorkspaceModeProvider.'
    );
    errorSpy.mockRestore();
  });

  it('shows exact toast feedback messages when switching modes inside ToastProvider', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <WorkspaceModeProvider>
          <WorkspaceModeSwitcher />
        </WorkspaceModeProvider>
      </ToastProvider>
    );

    await user.click(screen.getByRole('button', { name: /Developer/i }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mode Developer aktif — opsi Tech Stack & dokumen teknis dibuka.'
    );

    await user.click(screen.getByRole('button', { name: /Simple/i }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mode Simple aktif — tampilan diringkas tanpa istilah teknis.'
    );
  });
});
