const ENTITIES = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&le;": "<=",
  "&ge;": ">=",
  "&ne;": "!=",
  "&times;": "×",
  "&minus;": "-",
  "&rarr;": "->",
  "&larr;": "<-",
  "&hellip;": "...",
  "&mdash;": "—",
  "&ndash;": "–",
};

export function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&[a-zA-Z]+;|&#\d+;|&#x[0-9a-fA-F]+;/g, (entity) => {
      if (ENTITIES[entity]) return ENTITIES[entity];
      if (entity.startsWith("&#x")) {
        return String.fromCodePoint(parseInt(entity.slice(3, -1), 16));
      }
      if (entity.startsWith("&#")) {
        return String.fromCodePoint(parseInt(entity.slice(2, -1), 10));
      }
      return entity;
    });
}

/**
 * Convert LeetCode HTML question content into clean plain/ANSI terminal text.
 */
export function htmlToTerminalText(html, { color = true } = {}) {
  if (!html) return "";

  const bold = (s) => (color ? `\x1b[1m${s}\x1b[0m` : s);
  const code = (s) => (color ? `\x1b[36m${s}\x1b[0m` : `\`${s}\``);

  let text = String(html);

  // Preserve exponents like 10<sup>4</sup> -> 10^4
  text = text.replace(/<sup>(.*?)<\/sup>/gi, "^$1");
  text = text.replace(/<sub>(.*?)<\/sub>/gi, "_$1");

  // Code blocks (<pre>) — keep entities encoded until after tag stripping
  text = text.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    const stripped = inner.replace(/<[^>]+>/g, "").trim();
    const indented = stripped
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n");
    return `\n${indented}\n\n`;
  });

  // Inline code
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => {
    const stripped = inner.replace(/<[^>]+>/g, "");
    return code(stripped);
  });

  // Bold headings/labels
  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => {
    const clean = inner.replace(/<[^>]+>/g, "");
    return bold(clean);
  });

  // Lists & line breaks
  text = text.replace(/<li[^>]*>/gi, "\n  • ");
  text = text.replace(/<\/(p|div|ul|ol|h[1-6]|tr)>/gi, "\n\n");
  text = text.replace(/<br\s*\/?>/gi, "\n");

  // Strip remaining tags
  text = text.replace(/<[^>]+>/g, "");

  // Decode entities and collapse excess blank lines
  text = decodeHtmlEntities(text)
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

/**
 * Extract expected outputs listed after "Output:" inside LeetCode HTML examples.
 */
export function extractExpectedOutputs(html) {
  if (!html) return [];
  const plain = decodeHtmlEntities(
    String(html)
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|pre|div|li)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  );

  const outputs = [];
  const re = /^\s*Output:\s*(.+)$/gim;
  let match;
  while ((match = re.exec(plain)) !== null) {
    outputs.push(match[1].trim());
  }
  return outputs;
}
