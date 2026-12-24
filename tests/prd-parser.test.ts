import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDiagnosticSnippet,
  extractJsonObject,
  parseGeneratePrdResponse,
  parseGeneratePrdResponseDetailed
} from '../server/gateway/prompts.js';
import { extractGeminiNativeText } from '../server/gateway/openai-client.js';

const FULL_TEN_SECTIONS = [
  { id: 'ringkasan', title: 'Ringkasan dan tujuan', content: 'Ringkasan aplikasi kasir UMKM.' },
  { id: 'masalah', title: 'Masalah yang diselesaikan', content: 'Pencatatan manual rawan salah hitung.' },
  { id: 'persona', title: 'User persona', content: 'Pemilik warung usia 25-45 tahun.' },
  { id: 'fitur', title: 'Daftar fitur', content: '- **Must**: Catat transaksi & struk digital.' },
  { id: 'alur', title: 'Alur pengguna', content: '1. Buka kasir 2. Pilih produk 3. Simpan.' },
  { id: 'teknis', title: 'Kebutuhan teknis dan tech stack', content: 'React, TypeScript, Firebase.' },
  { id: 'data', title: 'Struktur data', content: 'Koleksi products dan transactions.' },
  { id: 'nonfungsional', title: 'Kebutuhan non-fungsional', content: 'Respons cepat di HP 360px.' },
  { id: 'outscope', title: 'Out of scope', content: 'Tidak termasuk integrasi akuntansi pajak.' },
  { id: 'asumsi', title: 'Asumsi dan risiko', content: 'Koneksi internet bisa tidak stabil.' }
];

test('parseGeneratePrdResponse parses valid JSON wrapped in markdown code fence', () => {
  const payload = JSON.stringify({
    title: 'KasirKita UMKM',
    sections: FULL_TEN_SECTIONS
  });
  const fenced = `\`\`\`json\n${payload}\n\`\`\``;
  const result = parseGeneratePrdResponse(fenced);
  assert.ok(result);
  assert.equal(result.title, 'KasirKita UMKM');
  assert.equal(result.sections.length, 10);
  assert.equal(result.sections[0].id, 'ringkasan');
  assert.equal(result.sections[0].content, 'Ringkasan aplikasi kasir UMKM.');
});

test('parseGeneratePrdResponse extracts JSON safely despite prose before and after JSON', () => {
  const payload = JSON.stringify({
    title: 'Catatan Belajar Pintar',
    sections: FULL_TEN_SECTIONS
  });
  const noisy = [
    '<think>Menyusun struktur {draft} terlebih dahulu...</think>',
    'Berikut adalah hasil dokumen PRD lengkap sesuai permintaan Anda:',
    payload,
    'Semoga membantu! Catatan: field {contoh} di atas dapat langsung dipakai.'
  ].join('\n\n');

  const result = parseGeneratePrdResponse(noisy);
  assert.ok(result);
  assert.equal(result.title, 'Catatan Belajar Pintar');
  assert.equal(result.sections.length, 10);
  assert.equal(result.sections[3].id, 'fitur');
});

test('parseGeneratePrdResponse coerces missing optional sections, alias IDs, array content, and trailing commas', () => {
  const rawWithTrailingComma = `{
    "prd": {
      "judul": "Antrean Klinik Cepat",
      "sections": [
        { "id": "summary", "content": "Sistem antrean online puskesmas." },
        { "id": "problem_statement", "content": ["Antrean menumpuk di pagi hari", "Nomor tidak transparan"] },
        { "id": "user_persona", "content": "Pasien dan petugas loket." },
        { "id": "daftar_fitur", "content": [{ "title": "Must", "description": "Ambil nomor antrean" }] },
        { "id": "user_flow", "content": "Daftar -> dapat nomor -> dipanggil." },
        { "id": "tech_stack", "content": "React + Express + Postgres" },
        { "id": "struktur_data", "content": "Tabel patients dan queues." },
        { "id": "out_of_scope", "content": "Tidak termasuk pembayaran BPJS otomatis." },
      ]
    }
  }`;

  const extracted = extractJsonObject(rawWithTrailingComma);
  assert.ok(extracted);

  const parsed = parseGeneratePrdResponse(rawWithTrailingComma);
  assert.ok(parsed);
  assert.equal(parsed.title, 'Antrean Klinik Cepat');
  assert.equal(parsed.sections.length, 10);

  const byId = new Map(parsed.sections.map((s) => [s.id, s.content]));
  assert.equal(byId.get('ringkasan'), 'Sistem antrean online puskesmas.');
  assert.match(byId.get('masalah') || '', /Antrean menumpuk/);
  assert.match(byId.get('fitur') || '', /\*\*Must\*\*: Ambil nomor antrean/);
  assert.equal(byId.get('outscope'), 'Tidak termasuk pembayaran BPJS otomatis.');
  // Missing sections receive safe default text instead of causing HTTP 502
  assert.match(byId.get('nonfungsional') || '', /Belum dirinci otomatis/);
  assert.match(byId.get('asumsi') || '', /Belum dirinci otomatis/);
});

test('parseGeneratePrdResponseDetailed reports clear diagnostic reason on truncated JSON and scrubs secrets', () => {
  const truncated =
    '{"title": "Proyek Terpotong", "sections": [{"id":"ringkasan","content":"Mulai... AIzaSyABCDEF12345678901234567890';
  const res = parseGeneratePrdResponseDetailed(truncated, 'length');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.reason, /terpotong/i);
    assert.match(res.reason, /finish_reason=length/);
    assert.equal(res.snippet.includes('AIzaSyABCDEF'), false);
    assert.match(res.snippet, /\[REDACTED_KEY\]/);
  }

  const tooFewSections = JSON.stringify({
    title: 'Tidak Lengkap',
    sections: [{ id: 'ringkasan', content: 'Hanya satu bagian.' }]
  });
  const sparseRes = parseGeneratePrdResponseDetailed(tooFewSections, 'MAX_TOKENS');
  assert.equal(sparseRes.ok, false);
  if (!sparseRes.ok) {
    assert.match(sparseRes.reason, /Hanya 1\/10 bagian PRD valid/);
    assert.match(sparseRes.reason, /finish_reason=MAX_TOKENS/);
  }

  const bearerSnippet = buildDiagnosticSnippet('Authorization: Bearer super_secret_token_12345');
  assert.equal(bearerSnippet.includes('super_secret_token_12345'), false);
  assert.match(bearerSnippet, /Bearer \[REDACTED\]/);
});

test('extractGeminiNativeText skips thought/reasoning parts and keeps final JSON text', () => {
  const res = extractGeminiNativeText({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [
            { thought: true, text: 'Let me think carefully about the schema...' },
            { type: 'thought', text: 'Drafting 10 sections...' },
            { text: '{"title":"Ok","sections":[]}' }
          ]
        }
      }
    ],
    usageMetadata: {
      promptTokenCount: 120,
      candidatesTokenCount: 45,
      totalTokenCount: 165
    }
  });

  assert.equal(res.text, '{"title":"Ok","sections":[]}');
  assert.equal(res.finishReason, 'STOP');
  assert.equal(res.totalTokens, 165);
});
