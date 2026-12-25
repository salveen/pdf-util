import { OUTLINES } from './outlines';

export type Slice = { from: number; to: number; shift: number; rise: number };

export const LETTER_GAP = 0.055;

const POINTS: Record<string, number> = { M: 1, L: 1, Q: 2, C: 3, Z: 0 };

function limits(letter: string): [number, number] {
	const { narrow, wide } = OUTLINES[letter];
	return [narrow.width / 1000, wide.width / 1000];
}

/** The narrowest and widest a word can be drawn, as a multiple of its height. */
export function wordLimits(word: string): [number, number] {
	let low = LETTER_GAP * (word.length - 1);
	let high = low;
	for (const letter of word) {
		const [narrow, wide] = limits(letter);
		low += narrow;
		high += wide;
	}
	return [low, high];
}

/** How wide each letter has to be for the word to fill `width` exactly. */
export function letterWidths(word: string, width: number, height: number, shares: number[] = []): number[] {
	const room = Math.max(0, width - LETTER_GAP * height * (word.length - 1));
	let low = 0;
	let high = 0;
	for (const letter of word) {
		const [narrow, wide] = limits(letter);
		low += narrow;
		high += wide;
	}
	const stretch = height > 0 ? Math.min(1, Math.max(0, (room / height - low) / (high - low))) : 0;
	const widths: number[] = [];
	let sum = 0;
	for (let i = 0; i < word.length; i++) {
		const [narrow, wide] = limits(word[i]);
		const own = (narrow + (wide - narrow) * stretch) * (shares[i] ?? 1);
		widths.push(own);
		sum += own;
	}
	for (let i = 0; i < widths.length; i++) widths[i] = (widths[i] / sum) * room;
	return widths;
}

/** Where to cut PDF in two: through the opening of the D, so it never looks like a gap between two letters. */
export function middleCut(width: number, height: number): number {
	const [p, d] = letterWidths('PDF', width, height);
	return p + LETTER_GAP * height + d / 2;
}

/** One letter as an SVG path that fills the given box. */
export function letterPath(letter: string, x: number, y: number, width: number, height: number): string {
	const { ops, narrow, wide } = OUTLINES[letter];
	const [low, high] = limits(letter);
	const ratio = height > 0 ? width / height : low;
	const stretch = Math.min(1, Math.max(0, (ratio - low) / (high - low)));
	const across = width / (low + (high - low) * stretch) / 1000;
	const down = height / 1000;
	let path = '';
	let at = 0;
	for (const op of ops) {
		path += op;
		for (let point = 0; point < POINTS[op]; point++) {
			const px = narrow.at[at] + (wide.at[at] - narrow.at[at]) * stretch;
			const py = narrow.at[at + 1] + (wide.at[at + 1] - narrow.at[at + 1]) * stretch;
			path += `${point ? ' ' : ''}${(x + px * across).toFixed(1)} ${(y + py * down).toFixed(1)}`;
			at += 2;
		}
	}
	return path;
}

export function wordPath(word: string, width: number, height: number, shares?: number[]): string {
	const widths = letterWidths(word, width, height, shares);
	let path = '';
	let x = 0;
	for (let i = 0; i < word.length; i++) {
		path += letterPath(word[i], x, 0, widths[i], height);
		x += widths[i] + LETTER_GAP * height;
	}
	return path;
}
