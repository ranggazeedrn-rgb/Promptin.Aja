import { Check, Copy } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { copyText } from '../lib/clipboard';

export function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex =
    /(`[^`\n]+`|\*\*\*(?!\s)((?:(?!\*\*\*).)+?)(?<!\s)\*\*\*|\*\*(?!\s)((?:`[^`\n]+`|\*(?!\s)[^*\n]+?(?<!\s)\*|(?:(?!\*\*).))+?)(?<!\s)\*\*|\*(?!\s)((?:`[^`\n]+`|(?:(?!\*).))+?)(?<!\s)\*|(?<![\w])_([^_\n\s](?:[^_\n]*?[^_\n\s])?)_(?![\w]))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);
  let keyCounter = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(<Fragment key={`t-${keyCounter++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(<code key={`c-${keyCounter++}`}>{token.slice(1, -1)}</code>);
    } else if (match[2] !== undefined) {
      parts.push(
        <strong key={`bi-${keyCounter++}`}>
          <em>{renderInline(match[2])}</em>
        </strong>
      );
    } else if (match[3] !== undefined) {
      parts.push(<strong key={`b-${keyCounter++}`}>{renderInline(match[3])}</strong>);
    } else if (match[4] !== undefined) {
      parts.push(<em key={`i-${keyCounter++}`}>{renderInline(match[4])}</em>);
    } else if (match[5] !== undefined) {
      parts.push(<em key={`ui-${keyCounter++}`}>{renderInline(match[5])}</em>);
    } else {
      parts.push(<Fragment key={`f-${keyCounter++}`}>{token}</Fragment>);
    }

    lastIndex = match.index + token.length;
    match = tokenRegex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={`tail-${keyCounter++}`}>{text.slice(lastIndex)}</Fragment>);
  }

  return parts;
}

const CODE_KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'def',
  'delete',
  'do',
  'elif',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'interface',
  'is',
  'let',
  'new',
  'null',
  'of',
  'pass',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'select',
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'TABLE',
  'static',
  'switch',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'with',
  'yield'
]);

const CODE_TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|#[a-zA-Z0-9_-]{3,8}\b|\b\d+(?:\.\d+)?\b|<\/?[a-zA-Z][a-zA-Z0-9:-]*|\b[A-Z][a-zA-Z0-9_]*\b|\b[a-zA-Z_$][a-zA-Z0-9_$]*\b)/g;

function highlightCodeLine(line: string, lang: string): ReactNode[] {
  const trimmed = line.trimStart();
  const normalizedLang = lang.toLowerCase();
  const hashCommentLang =
    normalizedLang === 'bash' ||
    normalizedLang === 'sh' ||
    normalizedLang === 'shell' ||
    normalizedLang === 'zsh' ||
    normalizedLang === 'python' ||
    normalizedLang === 'py' ||
    normalizedLang === 'yaml' ||
    normalizedLang === 'yml';

  if (hashCommentLang && trimmed.startsWith('#')) {
    return [
      <span key="hc" className="tok-comment">
        {line}
      </span>
    ];
  }

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = CODE_TOKEN_REGEX.exec(line);
  let keyCounter = 0;
  CODE_TOKEN_REGEX.lastIndex = 0;
  match = CODE_TOKEN_REGEX.exec(line);

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <Fragment key={`plain-${keyCounter++}`}>{line.slice(lastIndex, match.index)}</Fragment>
      );
    }

    const token = match[0];
    let cls: string | null = null;

    if (token.startsWith('//') || token.startsWith('/*')) {
      cls = 'tok-comment';
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      cls = 'tok-string';
    } else if (token.startsWith('<')) {
      cls = 'tok-tag';
    } else if (token.startsWith('#') && /^#[0-9a-fA-F]{3,8}$/.test(token)) {
      cls = 'tok-number';
    } else if (/^\d/.test(token)) {
      cls = 'tok-number';
    } else if (CODE_KEYWORDS.has(token)) {
      cls = 'tok-keyword';
    } else if (/^[A-Z][a-zA-Z0-9_]*$/.test(token)) {
      cls = 'tok-type';
    }

    if (cls) {
      nodes.push(
        <span key={`tok-${keyCounter++}`} className={cls}>
          {token}
        </span>
      );
    } else {
      nodes.push(<Fragment key={`id-${keyCounter++}`}>{token}</Fragment>);
    }

    lastIndex = match.index + token.length;
    match = CODE_TOKEN_REGEX.exec(line);
  }

  if (lastIndex < line.length) {
    nodes.push(<Fragment key={`end-${keyCounter++}`}>{line.slice(lastIndex)}</Fragment>);
  }

  return nodes.length > 0 ? nodes : [<Fragment key="empty">{' '}</Fragment>];
}

function isLikelyUnifiedDiff(lang: string, code: string): boolean {
  const lower = lang.toLowerCase();
  if (lower === 'diff' || lower === 'patch') return true;
  if (lower && lower !== 'text' && lower !== 'txt') return false;

  const lines = code.split('\n').slice(0, 40);
  let markers = 0;
  for (const line of lines) {
    if (/^(@@\s.*@@|diff --git |\+\+\+\s|---\s)/.test(line)) {
      markers += 2;
    } else if (/^[+-][^+-]/.test(line)) {
      markers += 1;
    }
  }
  return markers >= 2;
}

function CodeBlockView({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await copyText(code);
      setCopied(true);
    } catch {
      // Ignore clipboard failure
    }
  };

  const isDiff = isLikelyUnifiedDiff(lang, code);
  const lines = code.split('\n');
  let addedCount = 0;
  let removedCount = 0;
  if (isDiff) {
    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) addedCount += 1;
      else if (line.startsWith('-') && !line.startsWith('---')) removedCount += 1;
    }
  }

  const label = isDiff ? 'DIFF PREVIEW' : lang ? lang.toUpperCase() : 'KODE';

  return (
    <div className={`md-code ${isDiff ? 'md-code--diff' : ''}`}>
      <div className="md-code__head">
        <div className="md-code__meta">
          <span className="md-code__lang">{label}</span>
          {isDiff && (
            <span className="md-code__diff-stats">
              <span className="md-diff-stat md-diff-stat--add">+{addedCount}</span>
              <span className="md-diff-stat md-diff-stat--del">-{removedCount}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          className="md-code__copy"
          onClick={handleCopy}
          aria-label="Salin blok kode"
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? 'Tersalin' : 'Salin'}</span>
        </button>
      </div>

      {isDiff ? (
        <pre className="md-code__pre md-code__pre--diff">
          <code>
            {lines.map((line, idx) => {
              let lineClass = 'md-diff-line';
              if (line.startsWith('@@')) {
                lineClass += ' md-diff-line--hunk';
              } else if (
                line.startsWith('+++') ||
                line.startsWith('---') ||
                line.startsWith('diff --git') ||
                line.startsWith('index ')
              ) {
                lineClass += ' md-diff-line--meta';
              } else if (line.startsWith('+')) {
                lineClass += ' md-diff-line--add';
              } else if (line.startsWith('-')) {
                lineClass += ' md-diff-line--del';
              }
              return (
                <span key={idx} className={lineClass}>
                  {line || ' '}
                </span>
              );
            })}
          </code>
        </pre>
      ) : (
        <pre className="md-code__pre">
          <code>
            {lines.map((line, idx) => (
              <span key={idx} className="md-code__line">
                <span className="md-code__ln" aria-hidden="true">
                  {idx + 1}
                </span>
                <span className="md-code__lc">{highlightCodeLine(line, lang)}</span>
              </span>
            ))}
          </code>
        </pre>
      )}
    </div>
  );
}

type Block =
  | { type: 'h3'; text: string }
  | { type: 'h4'; text: string }
  | { type: 'p'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'code'; lang: string; code: string };

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  return /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*\|?)?$/.test(trimmed);
}

function parseTableCells(line: string): string[] {
  const stripped = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return stripped.split('|').map((cell) => cell.trim());
}

function parseBlocks(markdown: string): Block[] {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: string[] = [];
  let quoteLines: string[] = [];
  let inCodeFence = false;
  let codeLang = '';
  let codeLines: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: 'p', lines: paragraph });
    paragraph = [];
  };

  const flushList = () => {
    if (!listType || !listItems.length) {
      listType = null;
      listItems = [];
      return;
    }
    blocks.push({ type: listType, items: listItems });
    listType = null;
    listItems = [];
  };

  const flushQuote = () => {
    if (!quoteLines.length) return;
    blocks.push({ type: 'blockquote', lines: quoteLines });
    quoteLines = [];
  };

  const flushCode = () => {
    blocks.push({
      type: 'code',
      lang: codeLang,
      code: codeLines.join('\n')
    });
    inCodeFence = false;
    codeLang = '';
    codeLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmedRight = rawLine.replace(/\s+$/g, '');
    const trimmed = trimmedRight.trim();

    if (inCodeFence) {
      if (/^```+\s*$/.test(trimmed)) {
        flushCode();
      } else {
        codeLines.push(trimmedRight);
      }
      continue;
    }

    const fenceOpen = trimmed.match(/^```+([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceOpen) {
      flushParagraph();
      flushList();
      flushQuote();
      inCodeFence = true;
      codeLang = (fenceOpen[1] || '').trim();
      codeLines = [];
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      flushList();
      flushQuote();
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      flushParagraph();
      flushList();
      flushQuote();
      blocks.push({ type: 'hr' });
      continue;
    }

    // Check Markdown table: header line with '|' followed by separator line
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      flushParagraph();
      flushList();
      flushQuote();
      const headers = parseTableCells(trimmed);
      const rows: string[][] = [];
      let rowIdx = i + 2;
      while (rowIdx < lines.length) {
        const candidate = lines[rowIdx].trim();
        if (!candidate || !candidate.includes('|')) break;
        const cells = parseTableCells(candidate);
        rows.push(headers.map((_, colIdx) => cells[colIdx] ?? ''));
        rowIdx += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      i = rowIdx - 1;
      continue;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      quoteLines.push(quote[1]);
      continue;
    }
    flushQuote();

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({
        type: heading[1].length <= 3 ? 'h3' : 'h4',
        text: heading[2]
      });
      continue;
    }

    const unordered = trimmed.match(/^[-*]\s+(.+)$/);
    if (unordered) {
      flushParagraph();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(unordered[1]);
      continue;
    }

    const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
    if (ordered) {
      flushParagraph();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(ordered[1]);
      continue;
    }

    flushList();
    paragraph.push(trimmed);
  }

  if (inCodeFence) {
    flushCode();
  }
  flushParagraph();
  flushList();
  flushQuote();
  return blocks;
}

export function MarkdownView({ content }: { content: string }) {
  const blocks = parseBlocks(content);

  return (
    <div className="prd-prose">
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return <CodeBlockView key={index} lang={block.lang} code={block.code} />;
        }
        if (block.type === 'table') {
          return (
            <div key={index} className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    {block.headers.map((head, hIdx) => (
                      <th key={hIdx}>{renderInline(head)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>{renderInline(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'h3') {
          return <h3 key={index}>{renderInline(block.text)}</h3>;
        }
        if (block.type === 'h4') {
          return <h4 key={index}>{renderInline(block.text)}</h4>;
        }
        if (block.type === 'ul') {
          return (
            <ul key={index}>
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={index}>
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <blockquote key={index} className="md-quote">
              {renderInline(block.lines.join(' '))}
            </blockquote>
          );
        }
        if (block.type === 'hr') {
          return <hr key={index} className="md-hr" />;
        }
        if (block.type === 'p') {
          return <p key={index}>{renderInline(block.lines.join(' '))}</p>;
        }
        return null;
      })}
    </div>
  );
}
