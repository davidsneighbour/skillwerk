// A small parser for skill frontmatter. It reads top-level keys with plain,
// quoted, or block scalar values, and one level of nested `key: value` pairs
// (as in `metadata`). Lists and deeper structures are kept as raw text. Fettle
// has no runtime dependencies, so it does not use a full YAML parser.

export interface Scalar {
  value: string;
  quoted: boolean;
  line: number;
}

export interface Frontmatter {
  /** First line of the frontmatter body in the file, counted from 1. */
  startLine: number;
  scalars: Map<string, Scalar>;
  mappings: Map<string, Map<string, Scalar>>;
  keys: string[];
}

const frontmatterPattern = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const keyPattern = /^([A-Za-z0-9_-]+):(?:\s+(.*))?$/;

function unquote(raw: string): { value: string; quoted: boolean } {
  const trimmed = raw.replace(/\s+#.*$/, "").trim();
  const quote = trimmed[0];
  if (
    (quote === '"' || quote === "'") &&
    trimmed.endsWith(quote) &&
    trimmed.length >= 2
  ) {
    const inner = trimmed.slice(1, -1);
    return {
      value:
        quote === "'"
          ? inner.replaceAll("''", "'")
          : inner.replaceAll('\\"', '"'),
      quoted: true,
    };
  }
  return { value: trimmed, quoted: false };
}

export function parseFrontmatter(contents: string): Frontmatter | undefined {
  const match = contents.match(frontmatterPattern);
  if (match?.[1] === undefined) return undefined;
  const lines = match[1].split(/\r?\n/);
  const result: Frontmatter = {
    startLine: 2,
    scalars: new Map(),
    mappings: new Map(),
    keys: [],
  };
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const key = line.match(keyPattern);
    if (!key?.[1]) {
      index += 1;
      continue;
    }
    const name = key[1];
    const raw = key[2] ?? "";
    const lineNumber = result.startLine + index;
    result.keys.push(name);
    const block: string[] = [];
    let next = index + 1;
    while (next < lines.length && /^(\s+\S|\s*$)/.test(lines[next] ?? "")) {
      block.push(lines[next] ?? "");
      next += 1;
    }
    if (/^[|>][+-]?$/.test(raw.trim())) {
      const folded = raw.trim().startsWith(">");
      const text = block.map((item) => item.trim());
      result.scalars.set(name, {
        value: (folded ? text.join(" ") : text.join("\n")).trim(),
        quoted: false,
        line: lineNumber,
      });
    } else if (raw.trim() === "") {
      const mapping = new Map<string, Scalar>();
      block.forEach((item, offset) => {
        const nested = item.match(/^\s{2}([A-Za-z0-9_-]+):(?:\s+(.*))?$/);
        if (nested?.[1] && nested[2] !== undefined)
          mapping.set(nested[1], {
            ...unquote(nested[2]),
            line: lineNumber + offset + 1,
          });
      });
      result.mappings.set(name, mapping);
    } else {
      result.scalars.set(name, { ...unquote(raw), line: lineNumber });
    }
    index = next;
  }
  return result;
}
