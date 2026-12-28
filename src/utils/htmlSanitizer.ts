const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'a',
  'h3',
  'h4',
  'blockquote',
  'span',
  'div',
]);

const VOID_TAGS = new Set(['br']);

const BLOCK_DANGEROUS_REGEX =
  /<\s*(script|style|iframe|object|embed|svg|math|noscript|textarea|title|meta|link|base|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const SELF_CLOSING_DANGEROUS_REGEX =
  /<\s*(script|style|iframe|object|embed|svg|math|meta|link|base|input|button)\b[^>]*\/?>/gi;

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeRichLinkHref(rawHref: string): boolean {
  const cleaned = rawHref.trim().replace(/[\u0000-\u0020\u007f]/g, '');
  if (!cleaned) return false;
  if (cleaned.startsWith('/') || cleaned.startsWith('#')) {
    return !cleaned.startsWith('//');
  }
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractHrefFromAttributes(attrRaw: string): string | null {
  const match = attrRaw.match(
    /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i
  );
  if (!match) return null;
  const candidate = (match[1] ?? match[2] ?? match[3] ?? '').trim();
  if (!candidate || !isSafeRichLinkHref(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * Pure SSR + Browser safe HTML sanitizer using a strict tag/attribute allowlist.
 * Preserves line breaks in plain text inputs and strips all scripts, event handlers,
 * styles, iframes, and unsafe protocols (javascript:, data:, vbscript:).
 */
export function sanitizeRichHtml(rawInput: string): string {
  const raw = (rawInput || '').trim();
  if (!raw) return '';

  // Remove HTML comments and complete dangerous tag blocks first
  const stripped = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(BLOCK_DANGEROUS_REGEX, '')
    .replace(SELF_CLOSING_DANGEROUS_REGEX, '');

  const hasAllowedHtmlTag =
    /<\s*\/?\s*(p|br|b|strong|i|em|u|ul|ol|li|a|h3|h4|blockquote|span|div)(\s[^>]*)?\s*\/?>/i.test(
      stripped
    );

  // If plain text (no allowlisted HTML tags), render paragraphs cleanly with line breaks
  if (!hasAllowedHtmlTag) {
    const paragraphs = stripped
      .replace(/<[^>]*>/g, '')
      .split(/\n{2,}/)
      .map((para) => para.trim())
      .filter(Boolean);
    return paragraphs
      .map((para) => `<p>${escapeHtmlText(para).replace(/\n/g, '<br />')}</p>`)
      .join('');
  }

  const tagRegex = /<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g;
  let output = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(stripped)) !== null) {
    const textChunk = stripped.slice(lastIndex, match.index);
    if (textChunk) {
      output += escapeHtmlText(textChunk).replace(/\r?\n/g, '<br />');
    }

    const isClosing = match[1] === '/';
    const tagName = match[2].toLowerCase();
    const attrRaw = match[3] || '';

    if (ALLOWED_TAGS.has(tagName)) {
      if (VOID_TAGS.has(tagName)) {
        if (!isClosing) {
          output += `<${tagName} />`;
        }
      } else if (isClosing) {
        output += `</${tagName}>`;
      } else if (tagName === 'a') {
        const safeHref = extractHrefFromAttributes(attrRaw);
        if (safeHref) {
          const isExternal = /^https?:\/\//i.test(safeHref);
          const extraAttrs = isExternal
            ? ' target="_blank" rel="noopener noreferrer"'
            : '';
          output += `<a href="${escapeHtmlText(safeHref)}"${extraAttrs}>`;
        } else {
          output += '<a>';
        }
      } else {
        output += `<${tagName}>`;
      }
    }

    lastIndex = tagRegex.lastIndex;
  }

  const tail = stripped.slice(lastIndex);
  if (tail) {
    output += escapeHtmlText(tail).replace(/\r?\n/g, '<br />');
  }

  return output.trim();
}
