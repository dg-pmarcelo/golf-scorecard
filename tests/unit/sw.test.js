// sw.js must list every served file and carry the current content-hash cache version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, siteFiles, stampedServiceWorker } from '../../scripts/sw-manifest.js';

const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

test('sw.js cache version and file list are current (run `npm run stamp`)', () => {
  assert.equal(sw, stampedServiceWorker(sw));
});

test('the file list covers the page, styles, scripts and icons', () => {
  const files = siteFiles();
  for (const f of ['index.html', 'manifest.webmanifest', 'css/styles.css', 'js/main.js', 'apple-touch-icon.png']) {
    assert.ok(files.includes(f), f);
  }
  assert.ok(!files.some((f) => f.startsWith('tests/') || f.startsWith('node_modules/') || f === 'sw.js'));
});
