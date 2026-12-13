import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const informalFrench = [
  /(?<![\p{L}\p{N}_])(?:tu(?!['"]|\s*:)|tes|toi)(?![\p{L}\p{N}_])/iu,
  /\b(?:ton(?:\s|@)|ta\s+(?:boîte|route)\b|t['’](?:alertera|attend|écrit)\b|te\s+(?:contactera|désabonner)\b)/iu,
  /\b(?:acc[eè]de\s+(?:à|en)|continue\s+à\s+partager|g[eè]re\s+(?:mes|les|tes|vos)\s+alertes|partage\s+Xalifly|invite\s+un\s+ami)\b/iu,
  /\b(?:utilise\s+(?:le\s+cash|Xalifly)|clique\s+sur|r[eé]essaie|suis\s+les\s+prix|ne\s+rate\s+rien|explore\s+le\s+monde|compare\s+le\s+vrai\s+coût)\b/iu,
  /\b(?:s[eé]lectionne\s+jusqu|v[eé]rifie\s+le\s+programme|profite\s+des|sois\s+pr[eé]venu)\b/iu,
];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".env")) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:tsx?|jsx?|mdx?|html|svg)$/.test(entry.name) ? [path] : [];
  });
}

test.each(["app", "components", "contexts", "data", "hooks", "lib", "public"])(
  "les textes français dans %s emploient le vouvoiement",
  (directory) => {
    const matches = sourceFiles(directory).flatMap((path) =>
      readFileSync(path, "utf8").split("\n").flatMap((line, index) => {
        if (line.trimStart().startsWith("//")) return [];
        const match = informalFrench.map((pattern) => line.match(pattern)).find(Boolean);
        return match ? [`${path}:${index + 1} — ${match[0]}`] : [];
      }),
    );
    expect(matches).toEqual([]);
  },
);
