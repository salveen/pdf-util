import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sizePair } from './sizes';

const MB = 1024 * 1024;

test('the smaller file always gets the smaller number, in the same unit', () => {
	assert.deepEqual(sizePair(485_000, 2.5 * MB), { now: '0.5 MB', was: '2.5 MB' });
	assert.deepEqual(sizePair(300 * 1024, 900 * 1024), { now: '300 KB', was: '900 KB' });
	assert.deepEqual(sizePair(12.4 * MB, 140.2 * MB), { now: '12 MB', was: '140 MB' });
});

test('a tiny result is never shown as zero', () => {
	assert.deepEqual(sizePair(9000, 3 * MB), { now: '0.1 MB', was: '3.0 MB' });
	assert.deepEqual(sizePair(200, 1500), { now: '1 KB', was: '1 KB' });
});
