import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('projeção usa duas colunas em larguras móveis até 390px', () => {
  const mobileBlock = css.match(/@media \(max-width: 390px\) \{([\s\S]*?)\n\}/g)?.at(-1) || '';
  assert.match(mobileBlock, /\.projection-area-form\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.doesNotMatch(mobileBlock, /grid-template-columns:\s*minmax\(68px,\s*1fr\)\s+72px\s+45px\s+52px\s+58px/);
});

test('service worker usa namespace de cache v16 ou superior', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const version = Number(sw.match(/CACHE_NAME\s*=\s*'plano-chao-v(\d+)/)?.[1] || 0);
  assert.ok(version >= 16, `cache antigo detectado: v${version}`);
});
