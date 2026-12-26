/** Blood metin sabiti. Görünmeyen, birleşen ve ASCII'ye benzeyen karakterler \u{…} olarak yazılır. */
export function str(s: string): string {
  const escaped = s.replace(/[\\"$\p{C}\p{M}\u212A]|[^\P{Z} ]/gu, (c) => {
    if (c === "$") return "$$";
    if (c === "\\" || c === '"') return `\\${c}`;
    return `\\u{${c.codePointAt(0)!.toString(16)}}`;
  });
  return `"${escaped}"`;
}
