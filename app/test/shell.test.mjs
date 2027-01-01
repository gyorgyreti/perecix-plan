import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copy } from '../src/i18n.ts';

test('all shell labels have Hungarian and English translations', () => {
  assert.deepEqual(Object.keys(copy.hu).sort(), Object.keys(copy.en).sort());
  for (const language of Object.values(copy)) {
    for (const label of Object.values(language)) assert.ok(label.trim().length);
  }
  assert.equal(copy.hu.view2d, '2D alaprajz');
  assert.equal(copy.en.view3d, '3D view');
});

test('Tauri points to the local development app and does not bundle a release', () => {
  const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const capability = JSON.parse(readFileSync(new URL('../src-tauri/capabilities/default.json', import.meta.url), 'utf8'));
  assert.equal(config.version, pkg.version);
  assert.equal(config.build.devUrl, 'http://127.0.0.1:14642');
  assert.equal(config.bundle.active, false);
  assert.equal(config.app.withGlobalTauri, false);
  assert.deepEqual(capability.permissions, ['core:default']);
});
