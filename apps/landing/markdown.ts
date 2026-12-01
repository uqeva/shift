/**
 * STORY 22.5 (AD-28 as amended; P-8). The founder's terms of use and privacy
 * notice arrive as Croatian Markdown, build inputs that are never committed
 * (they name the provider). This renders the small subset those texts use
 * into the HTML of a legal page's `<article>`, with no dependency:
 *
 *   - ATX headings `#` to `####`: the first block is the one `h1`, and a
 *     heading never skips a level;
 *   - paragraphs (lines joined), `---` as a rule;
 *   - lists, `-`, `*` or `+` and `1.` or `1)` (one level, the marker at most one space in;
 *     a marker indented further is refused rather than drawn wrong);
 *   - GFM pipe tables (a header row, the `---` row, body rows of the same
 *     width; `\|` is a literal bar; `:` alignment is read and not drawn);
 *   - inline `**strong**` or `__strong__`, `*em*` or `_em_`, `` `code` ``
 *     and links `[text](target)` whose target is a `mailto:` address or one
 *     of the site's pages (`SITE_PAGES`): the page names no origin but the
 *     build inputs;
 *   - an ordered list starts only after a blank line (or another block), so
 *     a line inside a paragraph that begins `1. siječnja` stays text; a
 *     setext heading (`===`/`---` under a line) is refused;
 *   - `\` before punctuation keeps it literal.
 *
 * SAFE BY CONSTRUCTION. Every character of the input is HTML-escaped before
 * any markup is recognized, so raw HTML (`<script>`, `<b onclick=…>`) is
 * drawn as text. The only tags in the output are the renderer's own, with no
 * attribute but a checked `href`, `scope` and `start`. Anything else is text.
 * A refusal is a `MarkdownError` with the 1-based line; `build.ts` names the
 * input around it.
 */

export const MAX_LEGAL_CHARACTERS = 200_000;

export class MarkdownError extends Error {
  readonly line: number;
  constructor(line: number, reason: string) {
    super(`line ${String(line)}: ${reason}`);
    this.name = 'MarkdownError';
    this.line = line;
  }
}

export interface LegalDocument {
  /** The `h1`'s text, as plain text (for the page's `<title>`). */
  readonly title: string;
  /** The article's HTML: the `h1` first, then the blocks. */
  readonly html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function unescapeHtml(value: string): string {
  return value
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

/** The same address shape as the landing's contact input (`build.ts`). */
const EMAIL =
  /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
/**
 * The same-site pages a text may link (review of 22.5: a path the image does
 * not serve would build and answer 404): the page and the two legal pages,
 * each with an optional `#fragment`.
 */
export const SITE_PAGES = ['/', '/uvjeti-koristenja', '/privatnost'] as const;
const FRAGMENT = /^#[a-z0-9-]+$/;

/** A link target the page may name, or a refusal. Takes the raw (unescaped) target. */
export function checkLinkTarget(target: string, line: number): string {
  if (target.startsWith('mailto:') && EMAIL.test(target.slice('mailto:'.length))) return target;
  const hash = target.indexOf('#');
  const path = hash === -1 ? target : target.slice(0, hash);
  if ((SITE_PAGES as readonly string[]).includes(path) && (hash === -1 || FRAGMENT.test(target.slice(hash)))) return target;
  throw new MarkdownError(
    line,
    `the link target ${JSON.stringify(target)} is not a mailto: address or one of the site's pages (${SITE_PAGES.join(', ')})`,
  );
}

/** Private-use characters stand in for backslash escapes and code spans while markup is recognized. */
const HOLD_START = 0xe000;

function inline(raw: string, line: number): string {
  const held: string[] = [];
  const hold = (html: string): string => {
    if (held.length >= 0xf8ff - HOLD_START) throw new MarkdownError(line, 'holds too many escapes and code spans');
    held.push(html);
    return String.fromCodePoint(HOLD_START + held.length - 1);
  };
  if (/[\uE000-\uF8FF]/u.test(raw)) throw new MarkdownError(line, 'holds a private-use character');

  // 1. Backslash escapes and code spans, on the raw text, held out of the rest.
  let text = raw
    .replace(/\\([\\`*_[\]()#+\-.!|>~])/g, (_, char: string) => hold(escapeHtml(char)))
    .replace(/`([^`]+)`/g, (_, code: string) => hold(`<code>${escapeHtml(code)}</code>`));

  // 2. Everything else escaped, so no input character can be markup.
  text = escapeHtml(text);

  // 3. Links: the text is already escaped; the target is checked raw, written
  //    escaped, and the opening tag held, so no later pass can touch the href
  //    (review of 22.5: `_` in an address would have become `<em>`).
  text = text.replace(/\[([^\]]+)\]\(([^()\s]+)\)/g, (_, label: string, target: string) => {
    const href = checkLinkTarget(unescapeHtml(target), line);
    return `${hold(`<a href="${escapeHtml(href)}">`)}${label}${hold('</a>')}`;
  });

  // 4. Emphasis: strong before em; never across a space at the inside edge.
  text = text
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/(^|[^_\p{L}\p{N}])_(?=[^\s_])([\s\S]*?[^\s_])_(?![_\p{L}\p{N}])/gu, '$1<em>$2</em>');

  return text.replace(/[\uE000-\uF8FF]/gu, (char) => held[char.codePointAt(0)! - HOLD_START] ?? '');
}

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const BULLET = /^( ?)([-*+])[ \t]+(.*)$/;
const ORDERED = /^( ?)(\d{1,9})[.)][ \t]+(.*)$/;
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const TABLE_DIVIDER = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const NESTED_MARKER = /^[ \t]{2,}(?:[-*+]|\d{1,9}[.)])[ \t]+/;
/** A CommonMark setext underline (`===`, or `---` right under a text line): not in the subset. */
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;

/** A table row's cells: outer bars dropped, split on bars not escaped. */
function cellsOf(row: string): string[] {
  let body = row.trim();
  if (body.startsWith('|')) body = body.slice(1);
  if (body.endsWith('|') && !body.endsWith('\\|')) body = body.slice(0, -1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

/** The 1-based heading level a line opens, or 0. */
function headingOf(text: string): { level: number; text: string } | null {
  const match = HEADING.exec(text);
  if (match === null) return null;
  return { level: match[1]!.length, text: (match[2] ?? '').trim() };
}

export function renderLegalMarkdown(source: string): LegalDocument {
  if (source.length > MAX_LEGAL_CHARACTERS) {
    throw new MarkdownError(1, `is longer than ${String(MAX_LEGAL_CHARACTERS)} characters`);
  }
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: string[] = [];
  let title: string | null = null;
  let previousLevel = 0;
  let at = 0;

  const blank = (line: string | undefined): boolean => line === undefined || line.trim() === '';
  const startsBlock = (index: number): boolean => {
    const line = lines[index] ?? '';
    return (
      blank(line) ||
      headingOf(line) !== null ||
      BULLET.test(line) ||
      RULE.test(line) ||
      (line.trim().startsWith('|') && TABLE_DIVIDER.test(lines[index + 1] ?? ''))
    );
  };

  while (at < lines.length) {
    const line = lines[at]!;
    const number = at + 1;

    if (blank(line)) {
      at += 1;
      continue;
    }

    const heading = headingOf(line);
    if (heading !== null) {
      if (heading.text === '') throw new MarkdownError(number, 'is an empty heading');
      if (heading.level > 4) throw new MarkdownError(number, 'is a heading deeper than ####');
      if (title === null && heading.level !== 1) throw new MarkdownError(number, 'the text must open with its one # heading');
      if (title !== null && heading.level === 1) throw new MarkdownError(number, 'is a second # heading (a page has one)');
      if (heading.level > previousLevel + 1) {
        throw new MarkdownError(number, `skips a heading level (#${'#'.repeat(previousLevel - 1)} to ${'#'.repeat(heading.level)})`);
      }
      const html = inline(heading.text, number);
      if (heading.level === 1) {
        title = unescapeHtml(html.replace(/<[^>]+>/g, '')).trim();
        blocks.push(`<h1 id="naslov">${html}</h1>`);
      } else {
        blocks.push(`<h${String(heading.level)}>${html}</h${String(heading.level)}>`);
      }
      previousLevel = heading.level;
      at += 1;
      continue;
    }

    if (title === null) throw new MarkdownError(number, 'the text must open with its one # heading');

    if (RULE.test(line)) {
      blocks.push('<hr />');
      at += 1;
      continue;
    }

    if (line.trim().startsWith('|') && TABLE_DIVIDER.test(lines[at + 1] ?? '')) {
      const header = cellsOf(line);
      const width = header.length;
      if (cellsOf(lines[at + 1]!).length !== width) {
        throw new MarkdownError(at + 2, `the table's divider has ${String(cellsOf(lines[at + 1]!).length)} cells, its header ${String(width)}`);
      }
      const rows: string[] = [];
      at += 2;
      while (at < lines.length && !blank(lines[at]) && lines[at]!.trim().startsWith('|')) {
        const cells = cellsOf(lines[at]!);
        if (cells.length !== width) {
          throw new MarkdownError(at + 1, `the table row has ${String(cells.length)} cells, its header ${String(width)}`);
        }
        rows.push(`<tr>${cells.map((cell) => `<td>${inline(cell, at + 1)}</td>`).join('')}</tr>`);
        at += 1;
      }
      blocks.push(
        [
          '<table>',
          `<thead><tr>${header.map((cell) => `<th scope="col">${inline(cell, number)}</th>`).join('')}</tr></thead>`,
          `<tbody>${rows.join('')}</tbody>`,
          '</table>',
        ].join(''),
      );
      continue;
    }

    const bullet = BULLET.exec(line);
    const ordered = bullet === null ? ORDERED.exec(line) : null;
    if (bullet !== null || ordered !== null) {
      const marker = bullet === null ? ORDERED : BULLET;
      const items: { text: string; line: number }[] = [];
      while (at < lines.length) {
        const current = lines[at]!;
        const match = marker.exec(current);
        if (match !== null) {
          items.push({ text: match[3]!.trim(), line: at + 1 });
          at += 1;
          continue;
        }
        if (blank(current)) {
          // A blank line between two items of the same list keeps it one list.
          let next = at;
          while (next < lines.length && blank(lines[next])) next += 1;
          if (next < lines.length && marker.exec(lines[next]!) !== null) {
            at = next;
            continue;
          }
          break;
        }
        if (startsBlock(at)) break;
        if (NESTED_MARKER.test(current)) throw new MarkdownError(at + 1, 'is a nested list, which the legal pages do not draw');
        // A continuation line of the last item.
        items[items.length - 1]!.text += ` ${current.trim()}`;
        at += 1;
      }
      const body = items.map((item) => `<li>${inline(item.text, item.line)}</li>`).join('');
      if (ordered !== null) {
        const start = Number(ordered[2]);
        blocks.push(start === 1 ? `<ol>${body}</ol>` : `<ol start="${String(start)}">${body}</ol>`);
      } else {
        blocks.push(`<ul>${body}</ul>`);
      }
      continue;
    }

    // A paragraph: this line and every following one that starts no block.
    // An ordered marker inside it (a Croatian ordinal date, `1. siječnja`) is
    // text: an ordered list starts only after a blank line or another block.
    const text: string[] = [line.trim()];
    at += 1;
    while (at < lines.length) {
      if (SETEXT.test(lines[at]!)) {
        throw new MarkdownError(at + 1, 'underlines a heading (=== or ---); write it as a # heading, or leave a blank line before a --- rule');
      }
      if (startsBlock(at)) break;
      if (NESTED_MARKER.test(lines[at]!)) throw new MarkdownError(at + 1, 'is a nested list, which the legal pages do not draw');
      text.push(lines[at]!.trim());
      at += 1;
    }
    blocks.push(`<p>${inline(text.join(' '), number)}</p>`);
  }

  if (title === null || title === '') throw new MarkdownError(1, 'the text must open with its one # heading');
  if (blocks.length < 2) throw new MarkdownError(1, 'has a heading and nothing else');
  return { title, html: blocks.join('\n') };
}
