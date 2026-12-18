import { isIP } from 'node:net';
import { siteUrl } from './shared.ts';

function stripBlocks(text: string) {
  const lines: string[] = [];
  let fence = '';
  for (const line of text.split('\n')) {
    const content = line.replace(/^(?:[ \t]*>[ \t]?)+/, '');
    if (fence) {
      const end = content.trim();
      if (end.startsWith(fence) && /^(`+|~+)$/.test(end)) fence = '';
      continue;
    }
    const start = /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?(`{3,}|~{3,})/.exec(content);
    if (start) {
      fence = start[1];
      lines.push('[code]');
    } else if (/^(?: {4}| *\t)/.test(content)) {
      if (lines.at(-1) !== '[code]') lines.push('[code]');
    } else {
      lines.push(line);
    }
  }
  return lines.join('\n');
}

function splitPunctuation(value: string) {
  const suffix = value.match(/[.,!?;:]+$/)?.[0] ?? '';
  return { path: value.slice(0, value.length - suffix.length), suffix };
}

function link(value: string, pages: Set<string>) {
  const { path, suffix } = splitPunctuation(value);
  const url = URL.parse(path, siteUrl);
  const known = url?.origin === siteUrl && pages.has(url.pathname);
  return `${known ? url.pathname : '[url]'}${suffix}`;
}

const urlPattern =
  /(?:\b[a-z][\w+.-]{0,20}:\/\/|\/\/|\/docs\b|(?<![@\w.-])localhost\b|(?<![@\w.-])[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|dev|app|internal|local|lan|test|corp|cloud|intranet|example)\b|(?<![@\w.-])[\w.-]+:\d+\/)[^\s<>"'`()]*/gi;
const credential =
  /\b[\w-]{0,64}(?:api[ _-]?key|access[ _-]?key|password|passwd|secret(?:[ _-]?key)?|token|authorization|cookie|private[ _-]?key|credentials?)["'`]*\s*(?:[:=]|\bis\b(?:[ \t]*[:=])?)\s*(?:token[ \t]+)?(?:"[^"\n]*"|'[^'\n]*'|`[^`\n]*`|[^\s,;]+)/gi;
const token =
  /\b(?:sk[-_]|pk_(?:live|test)_|gh[pousr]_|github_pat_|glpat-|xox[baprs]-|AKIA|AIza|ph[cxp]_)[\w.-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+/g;

/** Best-effort redaction for chat analytics. */
export function sanitizeChatText(input: string, pages: Set<string>) {
  if (input.length > 64_000) throw new RangeError('Chat text too long');
  const text = input
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cf}/gu, '')
    .replace(/-----BEGIN [^-\n]+-----[\s\S]*?(?:-----END [^-\n]+-----|$)/gi, '[key]');
  return stripBlocks(text)
    .replace(/\S{513,}/g, '[encoded data]')
    .replace(urlPattern, (value) => link(value, pages))
    .replace(/[\w.+%-]+@[\w.-]+/g, '[email]')
    .replace(/\b(?:set-cookie|cookie)\s*:[^\n]*/gi, '[credential]')
    .replace(/\b(?:bearer|basic)\s+[\w.+/=-]+/gi, '[credential]')
    .replace(credential, '[credential]')
    .replace(token, '[credential]')
    .replace(
      /(?<!\w)(?:(?:[\da-f:]*:)?(?:\d{1,3}\.){3}\d{1,3}\b|[\da-f:]*:[\da-f:]+)/gi,
      (value) => (isIP(value) ? '[ip]' : value),
    )
    .replace(/(?:[a-z]:\\|\\\\|(?<![\w@])(?:~|\.{1,2})?\/)[^\s<>"'`()[\]]+/gi, (value) => {
      const { path, suffix } = splitPunctuation(value);
      return pages.has(path) ? value : `[path]${suffix}`;
    })
    .replace(/[\w+/=-]{48,}/g, (value) => (pages.has(value) ? value : '[encoded data]'))
    .replace(/(`+)([^`\n]*)\1/g, (value, _ticks, code) =>
      /^[\w@.$/-]{1,80}(?:\(\))?$/.test(code) ? value : '[code]',
    )
    .trim();
}
