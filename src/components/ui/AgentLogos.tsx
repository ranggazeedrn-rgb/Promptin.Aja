import { Terminal } from 'lucide-react';

export type McpAgentId =
  | 'opencode'
  | 'claude'
  | 'antigravity'
  | 'hermes'
  | 'cursor'
  | 'windsurf'
  | 'cline'
  | 'codex'
  | 'gemini'
  | 'other';

export interface McpAgentMeta {
  id: McpAgentId;
  name: string;
  subtitle: string;
  manualFormat: 'json' | 'yaml' | 'cli';
  configFileLabel: string;
}

export const MCP_AGENTS: ReadonlyArray<McpAgentMeta> = [
  {
    id: 'opencode',
    name: 'OpenCode',
    subtitle: 'opencode.json',
    manualFormat: 'json',
    configFileLabel: '~/.config/opencode/opencode.json'
  },
  {
    id: 'claude',
    name: 'Claude Code',
    subtitle: 'CLI / Global',
    manualFormat: 'cli',
    configFileLabel: 'Terminal (Claude Code)'
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    subtitle: 'agy / IDE',
    manualFormat: 'json',
    configFileLabel: '~/.gemini/config/mcp_config.json'
  },
  {
    id: 'hermes',
    name: 'Hermes Agent',
    subtitle: 'config.yaml',
    manualFormat: 'yaml',
    configFileLabel: '~/.hermes/config.yaml'
  },
  {
    id: 'cursor',
    name: 'Cursor',
    subtitle: 'mcp.json',
    manualFormat: 'json',
    configFileLabel: '~/.cursor/mcp.json'
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    subtitle: 'Cascade MCP',
    manualFormat: 'json',
    configFileLabel: '~/.codeium/windsurf/mcp_config.json'
  },
  {
    id: 'cline',
    name: 'Cline / Roo Code',
    subtitle: 'VS Code MCP',
    manualFormat: 'json',
    configFileLabel: 'cline_mcp_settings.json'
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    subtitle: 'OpenAI Codex',
    manualFormat: 'json',
    configFileLabel: 'Konfigurasi MCP Codex'
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    subtitle: 'settings.json',
    manualFormat: 'json',
    configFileLabel: '~/.gemini/settings.json'
  },
  {
    id: 'other',
    name: 'Agen Lain',
    subtitle: 'Generic MCP',
    manualFormat: 'json',
    configFileLabel: 'mcp.json (Streamable HTTP)'
  }
];

const AGENT_LOGO_FILES: Record<Exclude<McpAgentId, 'other'>, string> = {
  opencode: '/agent-logos/opencode.svg',
  claude: '/agent-logos/claude.svg',
  antigravity: '/agent-logos/antigravity.svg',
  hermes: '/agent-logos/hermes.svg',
  cursor: '/agent-logos/cursor.svg',
  windsurf: '/agent-logos/windsurf.svg',
  cline: '/agent-logos/cline.svg',
  codex: '/agent-logos/codex.svg',
  gemini: '/agent-logos/gemini.svg'
};

interface AgentLogoProps {
  id: McpAgentId;
  size?: number;
  className?: string;
}

export function AgentLogo({ id, size = 28, className = '' }: AgentLogoProps) {
  const isCompact = size < 20;
  const wrapperClasses = isCompact
    ? `inline-flex items-center justify-center w-4 h-4 rounded-sm bg-white border border-[#e5e5e5] p-[1.5px] shrink-0 overflow-hidden${className ? ` ${className}` : ''}`
    : `inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-[#e5e5e5] p-1 shrink-0 overflow-hidden${className ? ` ${className}` : ''}`;

  if (id === 'other') {
    return (
      <span className={wrapperClasses} aria-hidden="true">
        <Terminal
          size={isCompact ? 11 : 15}
          strokeWidth={1.9}
          className="text-[#4338ca]"
          aria-hidden="true"
        />
      </span>
    );
  }

  return (
    <span className={wrapperClasses} aria-hidden="true">
      <img
        src={AGENT_LOGO_FILES[id]}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="w-full h-full object-contain block"
      />
    </span>
  );
}
