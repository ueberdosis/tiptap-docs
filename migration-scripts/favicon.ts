/**
 * Copies the favicon `public/favicon.png` of `tiptap-docs-main`, unchanged, to:
 * - `src/app/docs/icon.png`. Next.js serves it as the site icon and adds the `<link rel="icon">` tag.
 * - `public/docs/favicon.png`. The app serves it at the old URL `/docs/favicon.png`.
 *
 * Stops with an error when the file is missing or is not a PNG.
 *
 * Importing the file runs nothing. `faviconPath` is the URL path the old app served the file at.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** URL path of the favicon in the old app, without `/docs`. */
export const faviconPath = '/favicon.png';

const appDir = dirname(import.meta.dirname);
const sourceFile = join(import.meta.dirname, '.sources/tiptap-docs-main/public', faviconPath);
const outputFiles = [
  join(appDir, 'src/app/docs/icon.png'),
  join(appDir, 'public/docs', faviconPath),
];
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const main = () => {
  if (!existsSync(sourceFile)) {
    throw new Error(`latest public${faviconPath}: file not found at ${sourceFile}`);
  }
  const data = readFileSync(sourceFile);
  if (!data.subarray(0, pngSignature.length).equals(pngSignature)) {
    throw new Error(`latest public${faviconPath}: not a PNG file`);
  }
  for (const outputFile of outputFiles) {
    mkdirSync(dirname(outputFile), { recursive: true });
    writeFileSync(outputFile, data);
    console.log(`favicon: public${faviconPath} → ${relative(appDir, outputFile)}`);
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
