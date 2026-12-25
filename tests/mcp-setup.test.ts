import assert from 'node:assert/strict';
import test from 'node:test';
import { MCP_AGENTS } from '../src/components/ui/AgentLogos';
import {
  buildAgentInstallPrompt,
  buildManualMcpConfig,
  MCP_ENDPOINT_URL,
  MCP_PROMPT_CLOSING_LINES,
  sanitizeMcpToken
} from '../src/lib/mcp-setup';

test('MCP setup covers all 10 requested agentic AI entries', () => {
  assert.equal(MCP_AGENTS.length, 10);
  const ids = MCP_AGENTS.map((a) => a.id);
  assert.deepEqual(ids, [
    'opencode',
    'claude',
    'antigravity',
    'hermes',
    'cursor',
    'windsurf',
    'cline',
    'codex',
    'gemini',
    'other'
  ]);
});

test('all agent install prompts include endpoint URL, clean token without angle brackets, and 2 closing lines', () => {
  const dirtyToken = '<pa_live_demo123456>';
  const cleanToken = sanitizeMcpToken(dirtyToken);
  assert.equal(cleanToken, 'pa_live_demo123456');

  for (const agent of MCP_AGENTS) {
    const prompt = buildAgentInstallPrompt(agent.id, dirtyToken);
    assert.ok(prompt.includes(MCP_ENDPOINT_URL), `${agent.id} missing MCP URL`);
    assert.ok(prompt.includes(`Bearer ${cleanToken}`), `${agent.id} missing clean Bearer token`);
    assert.ok(!prompt.includes('<pa_live_'), `${agent.id} contains < around token`);
    assert.ok(!prompt.includes('demo123456>'), `${agent.id} contains > around token`);
    assert.ok(
      prompt.endsWith(MCP_PROMPT_CLOSING_LINES),
      `${agent.id} missing exact 2 closing lines`
    );

    const manual = buildManualMcpConfig(agent.id, dirtyToken);
    assert.ok(manual.code.includes(MCP_ENDPOINT_URL), `${agent.id} manual config missing URL`);
    assert.ok(manual.code.includes(`Bearer ${cleanToken}`), `${agent.id} manual config missing token`);
    assert.ok(!manual.code.includes('<pa_live_'), `${agent.id} manual config has <`);
    assert.ok(!manual.code.includes('demo123456>'), `${agent.id} manual config has >`);
  }
});

test('OpenCode, Claude Code, Antigravity, Hermes, and Cursor snippets follow agent-specific formats', () => {
  const token = 'pa_live_secret_token';

  const openCodePrompt = buildAgentInstallPrompt('opencode', token);
  assert.ok(openCodePrompt.includes('~/.config/opencode/opencode.json'));
  assert.ok(openCodePrompt.includes('"mcp"'));
  assert.ok(openCodePrompt.includes('BUKAN di dalam `"mcp.servers"`'));
  assert.ok(openCodePrompt.includes('"type": "remote"'));
  assert.ok(openCodePrompt.includes('"oauth": false'));
  assert.ok(openCodePrompt.includes('"enabled": true'));

  const openCodeManual = buildManualMcpConfig('opencode', token);
  assert.equal(openCodeManual.format, 'json');
  const parsedOc = JSON.parse(openCodeManual.code);
  assert.equal(parsedOc.mcp['promptin-aja'].type, 'remote');
  assert.equal(parsedOc.mcp['promptin-aja'].oauth, false);
  assert.equal(parsedOc.mcp['promptin-aja'].enabled, true);
  assert.equal(parsedOc.mcp['promptin-aja'].url, MCP_ENDPOINT_URL);
  assert.equal(parsedOc.mcp['promptin-aja'].headers.Authorization, `Bearer ${token}`);
  assert.equal(parsedOc.mcp.servers, undefined);

  const claudeManual = buildManualMcpConfig('claude', token);
  assert.equal(claudeManual.format, 'cli');
  assert.ok(claudeManual.code.startsWith('claude mcp add'));

  const antigravityPrompt = buildAgentInstallPrompt('antigravity', token);
  assert.ok(antigravityPrompt.includes('~/.gemini/config/mcp_config.json'));
  assert.ok(antigravityPrompt.includes('agy mcp add'));
  assert.ok(antigravityPrompt.includes('.agents/mcp_config.json'));

  const hermesPrompt = buildAgentInstallPrompt('hermes', token);
  assert.ok(hermesPrompt.includes('~/.hermes/config.yaml'));
  assert.ok(hermesPrompt.includes('mcp_servers'));
  assert.ok(hermesPrompt.includes('/reload-mcp'));
  assert.ok(hermesPrompt.includes('hermes mcp test promptin-aja'));

  const hermesManual = buildManualMcpConfig('hermes', token);
  assert.equal(hermesManual.format, 'yaml');
  assert.ok(hermesManual.code.includes('mcp_servers:'));
  assert.ok(hermesManual.code.includes(`url: "${MCP_ENDPOINT_URL}"`));
  assert.ok(hermesManual.code.includes(`Authorization: "Bearer ${token}"`));

  const cursorPrompt = buildAgentInstallPrompt('cursor', token);
  assert.ok(cursorPrompt.includes('~/.cursor/mcp.json'));
  assert.ok(cursorPrompt.includes('.cursor/mcp.json'));
});
