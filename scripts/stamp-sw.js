// Rewrites the CACHE version and FILES list in sw.js from the files on disk.
// Run by the pre-commit hook; `npm run stamp` runs it by hand.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, stampedServiceWorker } from './sw-manifest.js';

const file = path.join(ROOT, 'sw.js');
const before = fs.readFileSync(file, 'utf8');
const after = stampedServiceWorker(before);
if (after !== before) {
  fs.writeFileSync(file, after);
  console.log('sw.js: updated cache version and file list');
}
