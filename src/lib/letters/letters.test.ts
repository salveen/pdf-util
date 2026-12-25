import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LETTER_GAP, letterPath, letterWidths, middleCut, wordLimits } from './shape';

function sum(values: number[]): number {
	let total = 0;
	for (const value of values) total += value;
	return total;
}

function acrossOf(path: string): number[] {
	const numbers = path.match(/-?\d+(\.\d+)?/g) ?? [];
	const across: number[] = [];
	for (let i = 0; i < numbers.length; i += 2) across.push(Number(numbers[i]));
	return across;
}

test('a word fills its width exactly, however wide or narrow', () => {
	for (const word of ['PDF', 'DOC']) {
		const [narrowest, widest] = wordLimits(word);
		for (const ratio of [narrowest * 0.8, narrowest, 2.5, widest, widest * 1.3]) {
			const widths = letterWidths(word, ratio * 200, 200);
			assert.ok(Math.abs(sum(widths) + LETTER_GAP * 200 * 2 - ratio * 200) < 0.001);
		}
	}
});

test('a letter reaches both sides of its box', () => {
	for (const letter of 'PDFOC') {
		for (const width of [60, 120, 260]) {
			const across = acrossOf(letterPath(letter, 10, 0, width, 180));
			assert.ok(Math.abs(Math.min(...across) - 10) < 0.6, `${letter} left at ${width}`);
			assert.ok(Math.abs(Math.max(...across) - 10 - width) < 0.6, `${letter} right at ${width}`);
		}
	}
});

test('the cut goes through the opening of the D, however wide the word is', () => {
	for (const ratio of [1.8, 2.1, 2.6, 3.2, 4, 4.6]) {
		const [p, d] = letterWidths('PDF', ratio * 200, 200);
		const shapes = letterPath('D', p + LETTER_GAP * 200, 0, d, 200).split('M').slice(1);
		const cut = middleCut(ratio * 200, 200);
		assert.equal(shapes.length, 2);
		for (const shape of shapes) {
			const across = acrossOf(shape);
			assert.ok(cut > Math.min(...across) + 3 && cut < Math.max(...across) - 3, `${ratio}: ${cut}`);
		}
	}
});
