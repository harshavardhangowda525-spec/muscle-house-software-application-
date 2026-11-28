/**
 * Terms content format (plain text, entered by the owner):
 *   # Heading            -> section heading
 *   ## Sub-heading       -> sub-heading
 *   1. / 1.1 / a) text   -> numbered clause (number kept as written)
 *   - text               -> bullet
 *   anything else        -> paragraph (blank line separates paragraphs)
 */
export type TermsBlock =
  | { type: 'h1' | 'h2' | 'p'; text: string }
  | { type: 'clause'; number: string; text: string }
  | { type: 'bullet'; text: string };

export function parseTerms(content: string): TermsBlock[] {
  const blocks: TermsBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  for (const rawLine of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) { flush(); continue; }
    let m: RegExpExecArray | null;
    if ((m = /^##\s+(.*)$/.exec(line))) { flush(); blocks.push({ type: 'h2', text: m[1] }); continue; }
    if ((m = /^#\s+(.*)$/.exec(line))) { flush(); blocks.push({ type: 'h1', text: m[1] }); continue; }
    if ((m = /^((?:\d+\.)+\d*|\d+\)|[a-z]\))\s+(.*)$/i.exec(line))) { flush(); blocks.push({ type: 'clause', number: m[1], text: m[2] }); continue; }
    if ((m = /^[-•*]\s+(.*)$/.exec(line))) { flush(); blocks.push({ type: 'bullet', text: m[1] }); continue; }
    para.push(line);
  }
  flush();
  return blocks;
}
