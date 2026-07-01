// Pure converters: Postgres text-COPY output (tab-delimited, \N = NULL, backslash
// escapes) -> SQLite/D1 INSERT statements. No fs, no deps: unit-testable alone.

/** One text-COPY field -> a SQL literal. */
export function fieldToSqlLiteral(raw) {
  if (raw === "\\N") return "NULL";
  const unescaped = raw.replace(/\\(.)/g, (_, c) => {
    switch (c) {
      case "t": return "\t";
      case "n": return "\n";
      case "r": return "\r";
      case "\\": return "\\";
      default: return c;
    }
  });
  if (/^-?\d+$/.test(unescaped)) return unescaped;      // integer
  if (/^-?\d+\.\d+$/.test(unescaped)) return unescaped; // decimal (cpi idx)
  return "'" + unescaped.replace(/'/g, "''") + "'";
}

/** A tab-delimited COPY body -> chunked multi-row INSERT statements. */
export function tsvToInserts(table, columns, tsv, { chunkSize = 500 } = {}) {
  const lines = tsv.split("\n").filter((l) => l.length > 0);
  if (lines.length === 0) return "";
  if (chunkSize < 1) throw new Error("tsvToInserts: chunkSize must be >= 1");
  const cols = "(" + columns.join(", ") + ")";
  const statements = [];
  for (let i = 0; i < lines.length; i += chunkSize) {
    const rows = lines
      .slice(i, i + chunkSize)
      .map((line) => "(" + line.split("\t").map(fieldToSqlLiteral).join(", ") + ")");
    statements.push(`INSERT INTO ${table} ${cols} VALUES\n` + rows.join(",\n") + ";");
  }
  return statements.join("\n");
}
