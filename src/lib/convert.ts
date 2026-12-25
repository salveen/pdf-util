// Document conversion between PDF and DOCX, entirely in the browser.
//
// Both directions go through the shared block model in `docx.ts`: text, weight,
// slant, size and paragraph structure survive; images, tables, columns and
// exact positioning do not. This is a text conversion, not a facsimile.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { buildDocx, parseDocx, type Align, type DocBlock, type TextRun } from './docx';
import { loadPdfjs } from './pdfjs';
import dejaVuBold from './fonts/DejaVuSans-Bold.ttf?url';
import dejaVuRegular from './fonts/DejaVuSans.ttf?url';
import notoGeorgianBold from './fonts/NotoSansGeorgian-Bold.ttf?url';
import notoGeorgianRegular from './fonts/NotoSansGeorgian-Regular.ttf?url';

export type PageSize = 'a4' | 'letter';
export type PdfLayout = 'paragraphs' | 'lines';

export const DOCX_MIME =
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const PAGE_SIZES: Record<PageSize, [number, number]> = {
	a4: [595.28, 841.89],
	letter: [612, 792]
};

/* ------------------------------------------------------------ docx -> pdf */

const MARGIN = 72; // 1 inch, matching Word's default
const BODY_SIZE = 11;
const HEADING_SIZES: Record<number, number> = { 1: 20, 2: 16, 3: 13 };
const LINE_SPACING = 1.35;
const PARAGRAPH_GAP = 6;
const BULLET_INDENT = 22;

/* Fonts.
 *
 * The 14 standard PDF fonts are WinAnsi-encoded, which covers Latin-1 and
 * nothing else — Georgian, Cyrillic and Greek all come out blank. So the
 * renderer works from a stack of font families and picks, per character, the
 * first family that has a glyph for it. Only the standard family is always
 * present; the others are TTFs bundled with the app and fetched on demand, so
 * a Latin-only document still downloads no font data at all. */

const WIN_ANSI_EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const WIN_ANSI_EXTRA_CODES = new Set([...WIN_ANSI_EXTRAS].map((c) => c.codePointAt(0)));

function isWinAnsi(code: number): boolean {
	return (
		(code >= 0x20 && code <= 0x7e) ||
		(code >= 0xa0 && code <= 0xff) ||
		WIN_ANSI_EXTRA_CODES.has(code)
	);
}

// Mkhedruli and Nuskhuri, Mtavruli (Unicode 11), and Asomtavruli.
const GEORGIAN_BLOCKS: [number, number][] = [
	[0x10a0, 0x10ff],
	[0x1c90, 0x1cbf],
	[0x2d00, 0x2d2f]
];

function isGeorgian(code: number): boolean {
	return GEORGIAN_BLOCKS.some(([lo, hi]) => code >= lo && code <= hi);
}

// Noto Sans Georgian (~90 KB a face) has all three Georgian scripts including
// Mtavruli. DejaVu Sans (~740 KB a face) is the general fallback: Latin
// Extended, Cyrillic, Greek and more, at the cost of a much bigger download.
const GEORGIAN_FONT = { regular: notoGeorgianRegular, bold: notoGeorgianBold };
const FALLBACK_FONT = { regular: dejaVuRegular, bold: dejaVuBold };

type FontFamily = {
	regular: PDFFont;
	bold: PDFFont;
	italic: PDFFont;
	boldItalic: PDFFont;
	covers: (code: number) => boolean;
};

type Piece = { text: string; font: PDFFont; size: number };

function pickFont(family: FontFamily, bold: boolean, italic: boolean): PDFFont {
	if (bold && italic) return family.boldItalic;
	if (bold) return family.bold;
	if (italic) return family.italic;
	return family.regular;
}

const letterWidths = new WeakMap<PDFFont, Map<string, number>>();

/** The width text is drawn at. pdf-lib counts kerning when it measures but not when it draws. */
function drawnWidth(font: PDFFont, text: string, size: number): number {
	const known = letterWidths.get(font) ?? new Map<string, number>();
	letterWidths.set(font, known);
	let width = 0;
	for (const letter of text) {
		const own = known.get(letter) ?? font.widthOfTextAtSize(letter, 1);
		known.set(letter, own);
		width += own * size;
	}
	return width;
}

function pieceWidth(piece: Piece): number {
	return drawnWidth(piece.font, piece.text, piece.size);
}

/** Break one hard line of styled text into as many rendered lines as it needs. */
function wrapLine(pieces: Piece[], maxWidth: number): Piece[][] {
	const lines: Piece[][] = [];
	let line: Piece[] = [];
	let width = 0;

	const flush = () => {
		// Trailing spaces would throw off centred and right-aligned lines.
		while (line.length) {
			const last = line[line.length - 1];
			last.text = last.text.replace(/\s+$/, '');
			if (last.text) break;
			line.pop();
		}
		lines.push(line);
		line = [];
		width = 0;
	};

	const add = (piece: Piece, text: string) => {
		const last = line[line.length - 1];
		if (last && last.font === piece.font && last.size === piece.size) last.text += text;
		else line.push({ font: piece.font, size: piece.size, text });
		width += drawnWidth(piece.font, text, piece.size);
	};

	for (const piece of pieces) {
		for (const token of piece.text.match(/\s+|\S+/g) ?? []) {
			if (/^\s+$/.test(token)) {
				if (line.length) add(piece, ' '); // runs of whitespace collapse
				continue;
			}
			let word = token;
			let wordWidth = drawnWidth(piece.font, word, piece.size);

			// A word too long for a whole line has to be split mid-word.
			while (wordWidth > maxWidth) {
				const room = maxWidth - width;
				let cut = 0;
				for (let i = 1; i <= word.length; i++) {
					if (drawnWidth(piece.font, word.slice(0, i), piece.size) > room) break;
					cut = i;
				}
				if (cut === 0) {
					if (line.length) {
						flush(); // try again with a full-width line
						continue;
					}
					cut = 1; // guarantee progress even on an absurdly narrow page
				}
				add(piece, word.slice(0, cut));
				flush();
				word = word.slice(cut);
				wordWidth = drawnWidth(piece.font, word, piece.size);
			}

			if (width + wordWidth > maxWidth && line.length) flush();
			add(piece, word);
		}
	}
	if (line.length) flush();
	return lines.length ? lines : [[]];
}

function blockPieces(
	runs: TextRun[],
	stack: FontFamily[],
	baseSize: number,
	heading: number
): Piece[] {
	const pieces: Piece[] = [];

	const emit = (font: PDFFont, text: string, size: number) => {
		const last = pieces[pieces.length - 1];
		if (last && last.font === font && last.size === size) last.text += text;
		else pieces.push({ font, size, text });
	};

	for (const run of runs) {
		const bold = !!run.bold || heading > 0;
		const italic = !!run.italic;
		// Headings take their size from the heading level, not the source run.
		const size = heading > 0 ? baseSize : (run.size ?? baseSize);

		for (const ch of run.text) {
			if (ch === '\n') {
				emit(pickFont(stack[0], bold, italic), '\n', size);
				continue;
			}
			if (ch === '\t') {
				emit(pickFont(stack[0], bold, italic), '    ', size);
				continue;
			}
			const code = ch.codePointAt(0) ?? 0;
			if (code < 0x20 || code === 0x7f) continue;
			const family = stack.find((candidate) => candidate.covers(code));
			// Nothing in the stack can draw it — a visible '?' beats a blank gap.
			emit(pickFont(family ?? stack[0], bold, italic), family ? ch : '?', size);
		}
	}
	return pieces;
}

function renderBlocks(
	pdf: PDFDocument,
	stack: FontFamily[],
	blocks: DocBlock[],
	pageSize: PageSize
): void {
	const [pageWidth, pageHeight] = PAGE_SIZES[pageSize];
	const usable = pageWidth - MARGIN * 2;
	const ink = rgb(0.1, 0.1, 0.1);

	let page: PDFPage = pdf.addPage([pageWidth, pageHeight]);
	let y = pageHeight - MARGIN;
	let pageIsEmpty = true;

	const newPage = () => {
		page = pdf.addPage([pageWidth, pageHeight]);
		y = pageHeight - MARGIN;
		pageIsEmpty = true;
	};

	for (const block of blocks) {
		if (block.type === 'pageBreak') {
			if (!pageIsEmpty) newPage();
			continue;
		}

		const heading = Math.min(3, block.heading ?? 0);
		const baseSize = heading > 0 ? HEADING_SIZES[heading] : BODY_SIZE;
		const indent = block.bullet ? BULLET_INDENT : 0;
		const pieces = blockPieces(block.runs, stack, baseSize, heading);

		if (!pieces.length) {
			y -= baseSize * LINE_SPACING; // blank paragraph, keep the vertical rhythm
			continue;
		}
		if (heading > 0 && !pageIsEmpty) y -= 8;

		// A hard line break inside the paragraph starts a new rendered line.
		const hardLines: Piece[][] = [[]];
		for (const piece of pieces) {
			const parts = piece.text.split('\n');
			parts.forEach((part, i) => {
				if (i > 0) hardLines.push([]);
				if (part) hardLines[hardLines.length - 1].push({ ...piece, text: part });
			});
		}

		let lineIndex = 0;
		for (const hardLine of hardLines) {
			for (const line of wrapLine(hardLine, usable - indent)) {
				const lineSize = Math.max(baseSize, ...line.map((p) => p.size));
				const lineHeight = lineSize * LINE_SPACING;
				if (y - lineHeight < MARGIN) newPage();
				y -= lineHeight;

				const lineWidth = line.reduce((n, p) => n + pieceWidth(p), 0);
				let x = MARGIN + indent;
				if (block.align === 'center') x += (usable - indent - lineWidth) / 2;
				else if (block.align === 'right') x += usable - indent - lineWidth;

				if (block.bullet && lineIndex === 0) {
					page.drawText('•', {
						x: MARGIN + 6,
						y,
						size: baseSize,
						font: stack[0].regular,
						color: ink
					});
				}
				for (const piece of line) {
					if (piece.text) {
						page.drawText(piece.text, {
							x,
							y,
							size: piece.size,
							font: piece.font,
							color: ink
						});
					}
					x += pieceWidth(piece);
				}
				pageIsEmpty = false;
				lineIndex++;
			}
		}
		y -= PARAGRAPH_GAP;
	}
}

/**
 * Which bundled families this document actually needs. Scanning first means a
 * Latin-only document never downloads a font, and a Georgian one downloads only
 * the Georgian face rather than the much larger general fallback.
 */
function requiredFallbacks(blocks: DocBlock[]): { georgian: boolean; general: boolean } {
	let georgian = false;
	let general = false;
	for (const block of blocks) {
		if (block.type !== 'paragraph') continue;
		for (const run of block.runs) {
			for (const ch of run.text) {
				const code = ch.codePointAt(0) ?? 0;
				if (code < 0x20 || isWinAnsi(code)) continue;
				if (isGeorgian(code)) georgian = true;
				else general = true;
				if (georgian && general) return { georgian, general };
			}
		}
	}
	return { georgian, general };
}

async function embedFamily(
	pdf: PDFDocument,
	urls: { regular: string; bold: string }
): Promise<FontFamily> {
	const fontkit = (await import('@pdf-lib/fontkit')).default;
	pdf.registerFontkit(fontkit);

	const [regularBytes, boldBytes] = await Promise.all(
		[urls.regular, urls.bold].map(async (url) => {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`Could not load the font needed for this document.`);
			return new Uint8Array(await response.arrayBuffer());
		})
	);

	// pdf-lib does not expose the parsed font, so keep a second handle purely to
	// answer coverage questions. Subsetting keeps the output to the glyphs used.
	const coverage = fontkit.create(regularBytes);
	const regular = await pdf.embedFont(regularBytes, { subset: true });
	const bold = await pdf.embedFont(boldBytes, { subset: true });

	return {
		regular,
		bold,
		// Neither fallback ships an italic cut, and neither script conventionally
		// uses one; the upright face beats dropping the character.
		italic: regular,
		boldItalic: bold,
		covers: (code) => coverage.hasGlyphForCodePoint(code)
	};
}

/** Convert a .docx file into a PDF. */
export async function docxToPdf(file: File, pageSize: PageSize = 'a4'): Promise<Uint8Array> {
	const blocks = await parseDocx(file);
	const pdf = await PDFDocument.create();

	const stack: FontFamily[] = [
		{
			regular: await pdf.embedFont(StandardFonts.Helvetica),
			bold: await pdf.embedFont(StandardFonts.HelveticaBold),
			italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
			boldItalic: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
			covers: isWinAnsi
		}
	];
	const needed = requiredFallbacks(blocks);
	// Georgian first: it is the only family here with the Mtavruli block, which
	// the general fallback predates.
	if (needed.georgian) stack.push(await embedFamily(pdf, GEORGIAN_FONT));
	if (needed.general) stack.push(await embedFamily(pdf, FALLBACK_FONT));

	renderBlocks(pdf, stack, blocks, pageSize);
	// No Producer/Creator stamp — the output carries nothing about this machine.
	pdf.setProducer('');
	pdf.setCreator('');
	return pdf.save();
}

/* ------------------------------------------------------------ pdf -> docx */

type Frag = {
	text: string;
	x: number;
	endX: number;
	y: number;
	size: number;
	bold: boolean;
	italic: boolean;
};

type Line = { frags: Frag[]; y: number; minX: number; maxX: number; size: number };

function median(values: number[]): number {
	if (!values.length) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

type FontSource = { commonObjs: { has(id: string): boolean; get(id: string): unknown } };

/**
 * Recover weight and slant from the font pdf.js loaded for this text. The font
 * only reaches `commonObjs` once the page's operator list has been built — see
 * the second pass in `pdfToDocx`.
 */
function fontFlags(page: FontSource, id: string) {
	try {
		if (page.commonObjs.has(id)) {
			const font = page.commonObjs.get(id) as {
				name?: string;
				bold?: boolean;
				black?: boolean;
				italic?: boolean;
			} | null;
			if (font) {
				const name = font.name ?? '';
				return {
					bold: font.bold === true || font.black === true || /bold|black|heavy/i.test(name),
					italic: font.italic === true || /italic|oblique/i.test(name)
				};
			}
		}
	} catch {
		// font unavailable for this item — fall through to unstyled text
	}
	return { bold: false, italic: false };
}

function toLines(items: unknown[], page: FontSource): Line[] {
	const frags: Frag[] = [];
	for (const raw of items) {
		const item = raw as {
			str?: string;
			width?: number;
			height?: number;
			transform?: number[];
			fontName?: string;
		};
		if (!item.str || !item.transform) continue;
		const [, , skewY, scaleY, x, y] = item.transform;
		const size = item.height && item.height > 0 ? item.height : Math.hypot(skewY, scaleY);
		frags.push({
			text: item.str,
			x,
			endX: x + (item.width ?? 0),
			y,
			size: size || BODY_SIZE,
			...fontFlags(page, item.fontName ?? '')
		});
	}

	// Group by baseline, top of the page first.
	const lines: Line[] = [];
	for (const frag of frags.sort((a, b) => b.y - a.y)) {
		const last = lines[lines.length - 1];
		if (last && Math.abs(last.y - frag.y) <= Math.max(1, frag.size * 0.4)) last.frags.push(frag);
		else lines.push({ frags: [frag], y: frag.y, minX: 0, maxX: 0, size: 0 });
	}
	for (const line of lines) {
		line.frags.sort((a, b) => a.x - b.x);
		line.minX = Math.min(...line.frags.map((f) => f.x));
		line.maxX = Math.max(...line.frags.map((f) => f.endX));
		line.size = median(line.frags.map((f) => f.size));
	}
	return lines.filter((line) => line.frags.some((f) => f.text.trim()));
}

function lineRuns(line: Line): TextRun[] {
	const runs: TextRun[] = [];
	let prev: Frag | null = null;
	for (const frag of line.frags) {
		// PDFs position words rather than separating them, so a horizontal gap
		// is the only evidence a space was there.
		const gapped =
			prev !== null &&
			!/\s$/.test(prev.text) &&
			!/^\s/.test(frag.text) &&
			frag.x - prev.endX > frag.size * 0.18;
		const text = (gapped ? ' ' : '') + frag.text;
		const size = Math.round(frag.size * 2) / 2;
		const last = runs[runs.length - 1];
		if (last && !!last.bold === frag.bold && !!last.italic === frag.italic && last.size === size) {
			last.text += text;
		} else {
			runs.push({ text, bold: frag.bold, italic: frag.italic, size });
		}
		prev = frag;
	}
	return runs;
}

function lineText(line: Line): string {
	return line.frags.map((f) => f.text).join('').trim();
}

function alignOfLine(line: Line, leftEdge: number, rightEdge: number): Align | undefined {
	const leftGap = line.minX - leftEdge;
	const rightGap = rightEdge - line.maxX;
	// rightEdge is the widest line on the page, which stops a little short of the
	// true margin, so the two gaps never match exactly — hence the tolerance.
	const slack = Math.max(12, (rightEdge - leftEdge) * 0.06);
	if (leftGap > 18 && Math.abs(leftGap - rightGap) < slack) return 'center';
	if (leftGap > 40 && rightGap < slack / 3) return 'right';
	return undefined;
}

function linesToBlocks(lines: Line[], bodySize: number, layout: PdfLayout): DocBlock[] {
	if (!lines.length) return [];
	const leftEdge = Math.min(...lines.map((l) => l.minX));
	const rightEdge = Math.max(...lines.map((l) => l.maxX));
	const textWidth = Math.max(1, rightEdge - leftEdge);
	const gaps: number[] = [];
	for (let i = 1; i < lines.length; i++) gaps.push(lines[i - 1].y - lines[i].y);
	const typicalGap = median(gaps) || bodySize * 1.2;

	const blocks: DocBlock[] = [];
	let current: Extract<DocBlock, { type: 'paragraph' }> | null = null;
	let currentLine: Line | null = null;

	for (const line of lines) {
		const heading =
			line.size > bodySize * 1.45 && lineText(line).length < 120
				? 1
				: line.size > bodySize * 1.15 && lineText(line).length < 120
					? 2
					: 0;

		// A paragraph continues onto the next line only if the previous line ran
		// all the way to the right margin at the same size and spacing.
		const continues =
			layout === 'paragraphs' &&
			current !== null &&
			currentLine !== null &&
			heading === 0 &&
			(current.heading ?? 0) === 0 &&
			currentLine.maxX > rightEdge - textWidth * 0.1 &&
			Math.abs(line.size - currentLine.size) < 0.6 &&
			currentLine.y - line.y < typicalGap * 1.5 &&
			line.minX < leftEdge + textWidth * 0.12;

		const runs = lineRuns(line);
		if (continues && current) {
			const last = current.runs[current.runs.length - 1];
			if (last && /[A-Za-z]-$/.test(last.text) && /^[a-z]/.test(runs[0]?.text ?? '')) {
				last.text = last.text.slice(0, -1); // rejoin a hyphenated word
			} else if (last && !/\s$/.test(last.text)) {
				last.text += ' ';
			}
			current.runs.push(...runs);
		} else {
			current = {
				type: 'paragraph',
				runs,
				heading,
				align: alignOfLine(line, leftEdge, rightEdge)
			};
			blocks.push(current);
		}
		currentLine = line;
	}
	return blocks;
}

/** Convert a PDF's text content into a .docx file. */
export async function pdfToDocx(file: File, layout: PdfLayout = 'paragraphs'): Promise<Uint8Array> {
	const lib = await loadPdfjs();
	const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
	const doc = await task.promise;

	const pages: Line[][] = [];
	try {
		for (let n = 1; n <= doc.numPages; n++) {
			const page = await doc.getPage(n);
			const content = await page.getTextContent();
			const hasText = content.items.some((item) => (item as { str?: string }).str?.trim());
			if (hasText) {
				// Building the operator list is what loads the page's fonts, and the
				// loaded font is the only place weight and slant are recorded. It is
				// the expensive half of the work, so pages without text skip it.
				try {
					await page.getOperatorList();
				} catch {
					// carry on without styling rather than losing the page's text
				}
				pages.push(toLines(content.items, page));
			}
			page.cleanup();
		}
	} finally {
		await task.destroy(); // tears down the worker and frees the document
	}

	const allLines = pages.flat();
	if (!allLines.length) {
		throw new Error(
			'This PDF is made of pictures, like a scan or photos. There is no text in it to put into Word.'
		);
	}
	const bodySize = median(allLines.map((l) => l.size)) || BODY_SIZE;

	const blocks: DocBlock[] = [];
	pages.forEach((lines, index) => {
		if (index > 0 && blocks.length) blocks.push({ type: 'pageBreak' });
		blocks.push(...linesToBlocks(lines, bodySize, layout));
	});
	return buildDocx(blocks);
}
