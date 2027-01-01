// PDF-y dokumentów dla odbiorcy spoza repozytorium: `pnpm docs:pdf` (`--all` generuje wszystko od nowa).
// Wynik w docs/_pdf/ (poza Gitem). Wymaga Google Chrome; inną ścieżkę podaj w CHROME_PATH.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';

const DOCUMENTS = [
  'pl/specyfikacja',
  'pl/funkcjonalnosci-2026-10-30',
  'pl/stan-realizacji',
  'pl/ustalenia-i-kontekst',
  'de/specyfikacja-de',
  'de/funkcjonalnosci-2026-10-30-de',
  'de/stan-realizacji-de',
  'de/ustalenia-i-kontekst-de',
];

const CSS = `
@page { size: A4; margin: 18mm 16mm; @bottom-center { content: counter(page) " / " counter(pages); font: 8pt sans-serif; color: #666; } }
body { font: 10.5pt/1.45 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111; background: #fff; }
h1 { font-size: 19pt; } h2 { font-size: 14pt; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
h1, h2, h3 { break-after: avoid; }
table { border-collapse: collapse; width: 100%; font-size: 9pt; }
th, td { border: 1px solid #bbb; padding: 3px 6px; vertical-align: top; text-align: left; }
th { background: #f0f0f0; } tr { break-inside: avoid; }
code { font-size: 9pt; background: #f4f4f4; overflow-wrap: anywhere; }
pre { background: #f4f4f4; padding: 8px; white-space: pre-wrap; }
blockquote { margin: 0; color: #555; font-size: 9pt; }
a { overflow-wrap: anywhere; }
`;

const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chrome)) throw new Error(`Nie znaleziono Chrome: ${chrome}. Ustaw CHROME_PATH.`);

const docs = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const output = join(docs, '_pdf');
const manifestPath = join(output, '.manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
const all = process.argv.includes('--all');
const work = mkdtempSync(join(tmpdir(), 'docs-pdf-'));
const changed = [];

try {
  for (const name of DOCUMENTS) {
    const markdown = readFileSync(join(docs, `${name}.md`), 'utf8');
    const lang = name.slice(0, 2);
    const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${basename(name)}</title><style>${CSS}</style><body>${marked.parse(markdown)}</body></html>`;
    const hash = createHash('sha256').update(html).digest('hex');
    const pdf = join(output, `${name}.pdf`);
    if (!all && manifest[name] === hash && existsSync(pdf)) continue;

    mkdirSync(dirname(pdf), { recursive: true });
    rmSync(pdf, { force: true });
    const page = join(work, `${basename(name)}.html`);
    writeFileSync(page, html);
    execFileSync(chrome, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, pathToFileURL(page).href], {
      stdio: 'ignore',
      timeout: 60_000,
    });
    if (!existsSync(pdf)) throw new Error(`Chrome nie utworzył pliku ${pdf}`);
    manifest[name] = hash;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    changed.push(`docs/_pdf/${name}.pdf`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(changed.length ? `Zaktualizowane PDF:\n${changed.join('\n')}` : 'PDF-y są aktualne.');
