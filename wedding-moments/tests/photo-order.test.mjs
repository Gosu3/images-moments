import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync('lib/photo-order.ts', 'utf8');
const { sortPhotosByName } = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64'));

test('photos sort alphabetically with natural number order, not upload order', () => {
  const photos = ['IMG_10.jpg', 'b.jpg', 'IMG_2.jpg', 'A.jpg', 'img_1.jpg'].map((filename, i) => ({ id: `p${i}`, filename }));
  assert.deepEqual(sortPhotosByName(photos).map(p => p.filename), ['A.jpg', 'b.jpg', 'img_1.jpg', 'IMG_2.jpg', 'IMG_10.jpg']);
  assert.equal(photos[0].filename, 'IMG_10.jpg', 'input array is not mutated');
});

test('library hook applies the name order to every photo list', () => {
  const hook = readFileSync('lib/use-library.ts', 'utf8');
  assert.equal(hook.match(/sortPhotosByName\(result\.photos/g)?.length, 2);
});
