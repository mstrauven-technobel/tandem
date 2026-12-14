/** A piece of a text, written as code or not. */
export interface TextSpan {
  text: string;
  code: boolean;
}

/**
 * Cuts a text of the LLM at its backquotes: `prixHt` becomes a span of code. Only cut, never turned
 * into HTML: each span is still interpolated, so escaped (OWASP LLM05). A backquote left alone
 * stays as it is, in the text.
 */
export function codeSpans(text: string): TextSpan[] {
  const parts = text.split('`');
  // An even number of parts: one backquote has no pair, so the last part is not code.
  const unpaired = parts.length % 2 === 0 ? parts.pop() : undefined;
  const spans = parts.map((part, index) => ({ text: part, code: index % 2 === 1 }));
  if (unpaired !== undefined) spans.push({ text: `\`${unpaired}`, code: false });
  return spans.filter((span) => span.text !== '');
}
