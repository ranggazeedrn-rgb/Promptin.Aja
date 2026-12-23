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

interface AgentLogoProps {
  id: McpAgentId;
  size?: number;
  className?: string;
}

export function AgentLogo({ id, size = 22, className = '' }: AgentLogoProps) {
  const baseProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true as const,
    focusable: 'false' as const,
    className: className || undefined
  };

  switch (id) {
    case 'opencode':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#171717" />
          <path d="M9.2 8.5L6.2 12l3 3.5" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14.8 8.5l3 3.5-3 3.5" stroke="#a5b4fc" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 7.8l-2 8.4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        </svg>
      );

    case 'claude':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#fff7ed" stroke="#fed7aa" strokeWidth="1" />
          <path
            d="M12 6.2v11.6M6.2 12h11.6M7.9 7.9l8.2 8.2M16.1 7.9l-8.2 8.2"
            stroke="#d97757"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'antigravity':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#eef2ff" stroke="#c7d2fe" strokeWidth="1" />
          <path
            d="M12 5.8L17.4 17h-2.5L12 10.6 9.1 17H6.6L12 5.8z"
            fill="#4338ca"
          />
          <circle cx="12" cy="15.9" r="1.5" fill="#6366f1" />
        </svg>
      );

    case 'hermes':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#f0fdf4" stroke="#bbf7d0" strokeWidth="1" />
          <path
            d="M6.5 14.5c2.2-5 6.8-7.4 11-7-1 2.2-2.6 3.7-4.8 4.6 1.5.2 2.8.1 4.1-.4-1.3 2.5-3.9 4.5-7.4 4.8l-1.5 1.8H6.2l.3-3.8z"
            fill="#15803d"
          />
        </svg>
      );

    case 'cursor':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#171717" />
          <path
            d="M12 5.8l5.6 3.2v6L12 18.2 6.4 15V9L12 5.8z"
            stroke="#fff"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M12 5.8V12m0 0l5.6-3m-5.6 3L6.4 9"
            stroke="#e5e7eb"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <path d="M12 12l5.6 3-5.6 3.2V12z" fill="#6366f1" opacity="0.9" />
        </svg>
      );

    case 'windsurf':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#ecfeff" stroke="#a5f3fc" strokeWidth="1" />
          <path
            d="M6.5 15.5c2.2-4.8 4.6-7.6 8.3-8.5-1.2 2.2-1.8 4-1.8 6.2 1.6-2 3.1-2.8 4.8-3.1-1.3 3.4-3.7 5.8-7.4 6.5-1.4.2-2.7 0-3.9-1.1z"
            fill="#0e7490"
          />
        </svg>
      );

    case 'cline':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#f5f3ff" stroke="#ddd6fe" strokeWidth="1" />
          <rect x="6.5" y="8" width="11" height="8" rx="3" fill="#6d28d9" />
          <circle cx="9.8" cy="12" r="1.1" fill="#fff" />
          <circle cx="14.2" cy="12" r="1.1" fill="#fff" />
          <path d="M12 5.8V8" stroke="#6d28d9" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'codex':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#f4f4f5" stroke="#d4d4d8" strokeWidth="1" />
          <circle cx="12" cy="12" r="5.3" stroke="#18181b" strokeWidth="1.6" strokeDasharray="3.2 2.2" />
          <path d="M10.4 10.2l1.8 1.8-1.8 1.8M12.6 14h1.6" stroke="#18181b" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'gemini':
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1" />
          <path
            d="M12 5.5c.4 3.4 2.9 6.1 6.5 6.5-3.6.4-6.1 3.1-6.5 6.5-.4-3.4-2.9-6.1-6.5-6.5 3.6-.4 6.1-3.1 6.5-6.5z"
            fill="#2563eb"
          />
        </svg>
      );

    case 'other':
    default:
      return (
        <svg {...baseProps}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#f7f5ef" stroke="#d6d3cb" strokeWidth="1" />
          <path d="M8.5 9.5l2.5 2.5-2.5 2.5M12.5 14.5H16" stroke="#4338ca" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
