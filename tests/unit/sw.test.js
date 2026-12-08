// Guards the offline cache list in sw.js against forgotten or stale entries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

function walk(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.posix.join(dir, d.name);
    return d.isDirectory() ? walk(rel) : [rel];
  });
}

test('every listed file exists', () => {
  for (const f of listed.filter((f) => f !== './'))
    assert.ok(fs.existsSync(path.join(root, f)), `sw.js lists missing file ${f}`);
});

test('every script, stylesheet and icon the site serves is listed', () => {
  const served = [
    ...walk('js'),
    ...walk('css'),
    'index.html',
    'manifest.webmanifest',
    ...fs.readdirSync(root).filter((f) => /\.(png|svg)$/.test(f))
  ];
  for (const f of served) assert.ok(listed.includes(f), `sw.js FILES is missing ${f}`);
});

test('CACHE has a version', () => {
  assert.match(sw, /const CACHE = 'golf-scorecard-v\d+';/);
});
