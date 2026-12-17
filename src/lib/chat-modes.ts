import type { ChatRoleId } from '../types';

export type ChatThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

const THINKING_TO_MODE_LABEL: Record<ChatThinkingLevel, string> = {
  minimal: 'Mode Ringkas',
  low: 'Mode Standar',
  medium: 'Mode Seimbang',
  high: 'Mode Mendalam'
};

const ROLE_DEFAULT_THINKING: Record<ChatRoleId, ChatThinkingLevel> = {
  general: 'low',
  fast: 'minimal',
  reasoning: 'high',
  interactive: 'medium',
  custom: 'low'
};

export function getChatModeLabel(
  thinkingLevel?: string | null,
  fallbackRoleId: ChatRoleId = 'general'
): string {
  const normalized = typeof thinkingLevel === 'string' ? thinkingLevel.trim().toLowerCase() : '';
  if (normalized in THINKING_TO_MODE_LABEL) {
    return THINKING_TO_MODE_LABEL[normalized as ChatThinkingLevel];
  }
  const roleThinking = ROLE_DEFAULT_THINKING[fallbackRoleId] ?? 'low';
  return THINKING_TO_MODE_LABEL[roleThinking];
}
