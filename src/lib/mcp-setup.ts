import type { McpAgentId } from '../components/ui/AgentLogos';

export const MCP_ENDPOINT_URL = 'https://promptinaja.my.id/api/bridge/mcp';
export const MCP_TOKEN_FALLBACK = 'pa_live_TEMPEL_TOKEN_ANDA';

export const MCP_PROMPT_CLOSING_LINES = [
  'Setelah terpasang, uji koneksi dengan memanggil `list_projects` (atau `curl` `tools/list` ke endpoint MCP) dan laporkan status berhasil/gagalnya.',
  'Aturan kerja: selalu baca dulu (`list_projects` / `get_project`), jangan mengubah file lokal atau frame kanvas sebelum saya minta secara eksplisit.'
].join('\n');

export function sanitizeMcpToken(rawToken?: string | null): string {
  const cleaned = (rawToken ?? '').trim().replace(/[<>]/g, '').trim();
  return cleaned || MCP_TOKEN_FALLBACK;
}

export function buildAgentInstallPrompt(agentId: McpAgentId, rawToken?: string | null): string {
  const token = sanitizeMcpToken(rawToken);
  const authHeader = `Bearer ${token}`;

  let body: string;

  switch (agentId) {
    case 'opencode':
      body = [
        'Tolong pasangkan remote MCP server global bernama `promptin-aja` untuk OpenCode:',
        '- Edit file `~/.config/opencode/opencode.json` (atau `.jsonc` jika itu yang dipakai).',
        '- WAJIB merge langsung di bawah key `"mcp"` (BUKAN di dalam `"mcp.servers"`) tanpa menghapus server MCP atau konfigurasi lain yang sudah ada.',
        '- Gunakan properti wajib berikut untuk `"promptin-aja"`:',
        `  - "type": "remote"`,
        `  - "url": "${MCP_ENDPOINT_URL}"`,
        '  - "oauth": false',
        '  - "enabled": true',
        `  - "headers": { "Authorization": "${authHeader}" }`
      ].join('\n');
      break;

    case 'claude':
      body = [
        'Tolong tambahkan remote HTTP MCP server global bernama `promptin-aja` di Claude Code tanpa menghapus server MCP lain yang sudah ada.',
        'Jalankan perintah CLI resmi berikut:',
        `claude mcp add --scope user --transport http promptin-aja ${MCP_ENDPOINT_URL} --header "Authorization: ${authHeader}"`,
        'Setelah ditambahkan, pastikan `promptin-aja` muncul di `claude mcp list`.'
      ].join('\n');
      break;

    case 'antigravity':
      body = [
        'Tolong pasangkan remote MCP server global bernama `promptin-aja` untuk Antigravity (`agy` / IDE):',
        '- Merge ke `~/.gemini/config/mcp_config.json` (atau gunakan `agy mcp add` / `.agents/mcp_config.json` untuk workspace aktif) tanpa menghapus server MCP lain yang sudah ada.',
        '- Tambahkan entri Streamable HTTP `"promptin-aja"` dengan:',
        `  - "url": "${MCP_ENDPOINT_URL}"`,
        `  - "headers": { "Authorization": "${authHeader}" }`
      ].join('\n');
      break;

    case 'hermes':
      body = [
        'Tolong pasangkan remote MCP server global bernama `promptin-aja` untuk Hermes Agent:',
        '- Edit `~/.hermes/config.yaml` dan merge **di bawah key `mcp_servers`** tanpa menghapus server MCP atau konfigurasi lain yang sudah ada:',
        '```yaml',
        'mcp_servers:',
        '  promptin-aja:',
        `    url: "${MCP_ENDPOINT_URL}"`,
        '    headers:',
        `      Authorization: "${authHeader}"`,
        '```',
        '- Setelah disimpan, jalankan `/reload-mcp` atau `hermes mcp test promptin-aja` untuk memuat ulang dan memverifikasi.'
      ].join('\n');
      break;

    case 'cursor':
      body = [
        'Tolong pasangkan remote MCP server global bernama `promptin-aja` di Cursor:',
        '- Merge ke `~/.cursor/mcp.json` (atau `.cursor/mcp.json` untuk workspace) di bawah key `"mcpServers"` tanpa menimpa atau menghapus server MCP lain yang sudah ada.',
        '- Gunakan entri berikut untuk `"promptin-aja"`:',
        `  - "url": "${MCP_ENDPOINT_URL}"`,
        `  - "headers": { "Authorization": "${authHeader}" }`
      ].join('\n');
      break;

    case 'windsurf':
    case 'cline':
    case 'codex':
    case 'gemini':
    case 'other':
    default: {
      const targetName =
        agentId === 'windsurf'
          ? 'Windsurf'
          : agentId === 'cline'
            ? 'Cline / Roo Code'
            : agentId === 'codex'
              ? 'Codex CLI'
              : agentId === 'gemini'
                ? 'Gemini CLI'
                : 'agen MCP ini';
      body = [
        `Tolong pasangkan remote Streamable HTTP MCP server global bernama \`promptin-aja\` untuk ${targetName}:`,
        '- Cari file konfigurasi MCP global milik agen ini.',
        '- Lakukan **merge** (jangan menghapus server MCP lain yang sudah ada) dengan detail berikut:',
        `  - Nama server: promptin-aja`,
        `  - URL: ${MCP_ENDPOINT_URL}`,
        `  - Header: Authorization: ${authHeader}`,
        '- Muat ulang konfigurasi MCP dan uji koneksi.'
      ].join('\n');
      break;
    }
  }

  return `${body}\n\n${MCP_PROMPT_CLOSING_LINES}`;
}

export interface ManualMcpConfig {
  fileLabel: string;
  hint: string;
  format: 'json' | 'yaml' | 'cli';
  code: string;
  copyLabel: string;
}

export function buildManualMcpConfig(
  agentId: McpAgentId,
  rawToken?: string | null
): ManualMcpConfig {
  const token = sanitizeMcpToken(rawToken);
  const authHeader = `Bearer ${token}`;

  if (agentId === 'opencode') {
    return {
      fileLabel: 'opencode.json',
      hint: 'Merge langsung di bawah key "mcp" (bukan "mcp.servers") di ~/.config/opencode/opencode.json, lalu restart OpenCode.',
      format: 'json',
      code: JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            'promptin-aja': {
              type: 'remote',
              url: MCP_ENDPOINT_URL,
              enabled: true,
              oauth: false,
              headers: {
                Authorization: authHeader
              }
            }
          }
        },
        null,
        2
      ),
      copyLabel: 'Salin JSON OpenCode'
    };
  }

  if (agentId === 'claude') {
    return {
      fileLabel: 'Terminal (Claude Code)',
      hint: 'Jalankan 1 baris perintah ini di terminal, lalu verifikasi dengan claude mcp list.',
      format: 'cli',
      code: `claude mcp add --scope user --transport http promptin-aja ${MCP_ENDPOINT_URL} --header "Authorization: ${authHeader}"`,
      copyLabel: 'Salin Perintah CLI'
    };
  }

  if (agentId === 'hermes') {
    return {
      fileLabel: '~/.hermes/config.yaml',
      hint: 'Merge di bawah key mcp_servers tanpa menghapus server lain, lalu jalankan /reload-mcp atau hermes mcp test promptin-aja.',
      format: 'yaml',
      code: [
        'mcp_servers:',
        '  promptin-aja:',
        `    url: "${MCP_ENDPOINT_URL}"`,
        '    headers:',
        `      Authorization: "${authHeader}"`
      ].join('\n'),
      copyLabel: 'Salin YAML Hermes'
    };
  }

  const labelMap: Record<Exclude<McpAgentId, 'opencode' | 'claude' | 'hermes'>, { fileLabel: string; hint: string; copyLabel: string }> = {
    antigravity: {
      fileLabel: '~/.gemini/config/mcp_config.json',
      hint: 'Merge ke ~/.gemini/config/mcp_config.json (atau .agents/mcp_config.json untuk workspace) tanpa menimpa server lain.',
      copyLabel: 'Salin JSON Antigravity'
    },
    cursor: {
      fileLabel: '~/.cursor/mcp.json',
      hint: 'Merge ke ~/.cursor/mcp.json (atau .cursor/mcp.json) di bawah mcpServers tanpa menimpa server lain.',
      copyLabel: 'Salin JSON Cursor'
    },
    windsurf: {
      fileLabel: '~/.codeium/windsurf/mcp_config.json',
      hint: 'Merge ke konfigurasi MCP global Windsurf tanpa menghapus server lain, lalu muat ulang Cascade.',
      copyLabel: 'Salin JSON Windsurf'
    },
    cline: {
      fileLabel: 'cline_mcp_settings.json',
      hint: 'Merge ke pengaturan MCP Cline / Roo Code tanpa menimpa server yang sudah terpasang.',
      copyLabel: 'Salin JSON Cline'
    },
    codex: {
      fileLabel: 'Konfigurasi MCP Codex',
      hint: 'Tambahkan server Streamable HTTP promptin-aja ke konfigurasi MCP global Codex CLI tanpa menghapus server lain.',
      copyLabel: 'Salin JSON MCP'
    },
    gemini: {
      fileLabel: '~/.gemini/settings.json',
      hint: 'Merge ke bagian mcpServers pada ~/.gemini/settings.json tanpa menghapus konfigurasi lain.',
      copyLabel: 'Salin JSON Gemini CLI'
    },
    other: {
      fileLabel: 'mcp.json (Streamable HTTP)',
      hint: 'Merge ke file konfigurasi MCP global agen kamu tanpa menghapus server MCP yang sudah ada.',
      copyLabel: 'Salin JSON MCP'
    }
  };

  const meta = labelMap[agentId];
  return {
    fileLabel: meta.fileLabel,
    hint: meta.hint,
    format: 'json',
    code: JSON.stringify(
      {
        mcpServers: {
          'promptin-aja': {
            url: MCP_ENDPOINT_URL,
            headers: {
              Authorization: authHeader
            }
          }
        }
      },
      null,
      2
    ),
    copyLabel: meta.copyLabel
  };
}
