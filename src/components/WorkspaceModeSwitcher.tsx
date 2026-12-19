import { Code2, Sparkles } from 'lucide-react';
import { useOptionalToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import type { WorkspaceMode } from '../types';

export interface WorkspaceModeSwitcherProps {
  compact?: boolean;
  tone?: 'light' | 'dark';
  shortLabelOnMobile?: boolean;
  className?: string;
}

export function WorkspaceModeSwitcher({
  compact = false,
  tone = 'light',
  shortLabelOnMobile = false,
  className = ''
}: WorkspaceModeSwitcherProps) {
  const { mode, setMode } = useWorkspaceMode();
  const toast = useOptionalToast();

  const handleSelect = (next: WorkspaceMode) => {
    if (next === mode) return;
    setMode(next);
    toast?.showToast(
      next === 'developer'
        ? 'Mode Developer aktif — opsi Tech Stack & dokumen teknis dibuka.'
        : 'Mode Simple aktif — tampilan diringkas tanpa istilah teknis.'
    );
  };

  return (
    <div
      className={`workspace-mode-switcher${compact ? ' is-compact' : ''}${
        tone === 'dark' ? ' is-dark' : ''
      }${shortLabelOnMobile ? ' is-responsive-label' : ''}${className ? ` ${className}` : ''}`}
      role="group"
      aria-label="Mode tampilan workspace"
      data-mode={mode}
    >
      <span className="workspace-mode-switcher__thumb" aria-hidden="true" />
      <button
        type="button"
        className={`workspace-mode-switcher__btn${mode === 'simple' ? ' is-active' : ''}`}
        aria-pressed={mode === 'simple'}
        onClick={() => handleSelect('simple')}
        title="Mode Simple: fokus pada alur Ide ke PRD, DESIGN.md, dan Task Prompt"
      >
        <Sparkles size={13} aria-hidden="true" />
        <span>Simple</span>
      </button>
      <button
        type="button"
        className={`workspace-mode-switcher__btn${mode === 'developer' ? ' is-active' : ''}`}
        aria-pressed={mode === 'developer'}
        onClick={() => handleSelect('developer')}
        title="Mode Developer: dokumen teknis lengkap, Tech Stack, Live Canvas, dan Harness Bridge"
      >
        <Code2 size={13} aria-hidden="true" />
        {shortLabelOnMobile ? (
          <>
            <span className="workspace-mode-switcher__label-desktop">Developer</span>
            <span className="workspace-mode-switcher__label-mobile" aria-hidden="true">
              Dev
            </span>
          </>
        ) : (
          <span>Developer</span>
        )}
      </button>
    </div>
  );
}
