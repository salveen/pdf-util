// Reading and writing WordprocessingML (.docx), plus the small document model
// both converters speak. The model is deliberately shallow — paragraphs of
// styled text runs — because that's the part of a document that survives a
// round trip through PDF at all.

import { createZip, unzip } from './zip';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export const NOT_A_WORD_FILE_MESSAGE =
	"This file isn't a readable Word file. It may be damaged, or another kind of file renamed to .docx.";

export type Align = 'left' | 'center' | 'right' | 'justify';

export type TextRun = {
	text: string;
	bold?: boolean;
	italic?: boolean;
	/** Font size in points. Omitted means "whatever the style says". */
	size?: number;
};

export type DocBlock =
	| {
			type: 'paragraph';
			runs: TextRun[];
			align?: Align;
			/** 0 (or absent) = body text, 1–3 = heading level. */
			heading?: number;
			bullet?: boolean;
	  }
	| { type: 'pageBreak' };

/* ------------------------------------------------------------------ reading */

function childrenNS(parent: Element, name: string): Element[] {
	return Array.from(parent.children).filter(
		(el) => el.namespaceURI === W_NS && el.localName === name
	);
}

function childNS(parent: Element | null, name: string): Element | null {
	if (!parent) return null;
	return childrenNS(parent, name)[0] ?? null;
}

function valOf(parent: Element | null, name: string): string | null {
	const el = childNS(parent, name);
	return el ? el.getAttributeNS(W_NS, 'val') : null;
}

/** `<w:b/>` and `<w:b w:val="1"/>` are on; `<w:b w:val="0"/>` is off. */
function isOn(parent: Element | null, name: string): boolean {
	const el = childNS(parent, name);
	if (!el) return false;
	const val = el.getAttributeNS(W_NS, 'val');
	return val === null || !['0', 'false', 'off'].includes(val);
}

function alignOf(pPr: Element | null): Align | undefined {
	switch (valOf(pPr, 'jc')) {
		case 'center':
			return 'center';
		case 'right':
		case 'end':
			return 'right';
		case 'both':
		case 'distribute':
			return 'justify';
		default:
			return undefined;
	}
}

function headingOf(pPr: Element | null): number {
	const style = valOf(pPr, 'pStyle') ?? '';
	if (/^title$/i.test(style)) return 1;
	const match = /^heading\s*([1-9])$/i.exec(style);
	return match ? Math.min(3, Number(match[1])) : 0;
}

function paragraphToBlocks(p: Element): DocBlock[] {
	const pPr = childNS(p, 'pPr');
	const heading = headingOf(pPr);
	const runs: TextRun[] = [];
	let pageBreakBefore = childNS(pPr, 'pageBreakBefore') !== null;

	const push = (text: string, bold: boolean, italic: boolean, size?: number) => {
		if (!text) return;
		const last = runs[runs.length - 1];
		if (last && !!last.bold === bold && !!last.italic === italic && last.size === size) {
			last.text += text;
		} else {
			runs.push({ text, bold, italic, size });
		}
	};

	// Descendant order covers runs nested in tracked changes, hyperlinks and
	// smart tags as well as plain ones.
	for (const r of Array.from(p.getElementsByTagNameNS(W_NS, 'r'))) {
		const rPr = childNS(r, 'rPr');
		const bold = isOn(rPr, 'b') || heading > 0;
		const italic = isOn(rPr, 'i');
		const halfPoints = Number(valOf(rPr, 'sz'));
		const size = halfPoints > 0 ? halfPoints / 2 : undefined;

		for (const node of Array.from(r.children)) {
			if (node.namespaceURI !== W_NS) continue;
			switch (node.localName) {
				case 't':
					push(node.textContent ?? '', bold, italic, size);
					break;
				case 'tab':
					push('\t', bold, italic, size);
					break;
				case 'noBreakHyphen':
					push('-', bold, italic, size);
					break;
				case 'cr':
					push('\n', bold, italic, size);
					break;
				case 'br':
					if (node.getAttributeNS(W_NS, 'type') === 'page') {
						// Word normally isolates these in their own paragraph, so
						// hoisting the break to the front loses nothing in practice.
						pageBreakBefore = true;
					} else {
						push('\n', bold, italic, size);
					}
					break;
			}
		}
	}

	const blocks: DocBlock[] = [];
	if (pageBreakBefore) blocks.push({ type: 'pageBreak' });
	blocks.push({
		type: 'paragraph',
		runs,
		align: alignOf(pPr),
		heading,
		bullet: childNS(pPr, 'numPr') !== null
	});
	return blocks;
}

/** Parse a .docx file into the shared document model. */
export async function parseDocx(file: File): Promise<DocBlock[]> {
	const files = await unzip(new Uint8Array(await file.arrayBuffer())).catch((e: unknown) => {
		throw new Error(NOT_A_WORD_FILE_MESSAGE, { cause: e });
	});
	const xml = files.get('word/document.xml');
	if (!xml) {
		throw new Error(NOT_A_WORD_FILE_MESSAGE);
	}

	const doc = new DOMParser().parseFromString(new TextDecoder().decode(xml), 'application/xml');
	if (doc.getElementsByTagName('parsererror').length > 0) {
		throw new Error(NOT_A_WORD_FILE_MESSAGE);
	}
	const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
	if (!body) throw new Error(NOT_A_WORD_FILE_MESSAGE);

	const blocks: DocBlock[] = [];
	// Descendant order also picks up paragraphs inside tables, which become
	// plain paragraphs — table geometry is not carried over.
	for (const p of Array.from(body.getElementsByTagNameNS(W_NS, 'p'))) {
		blocks.push(...paragraphToBlocks(p));
	}
	return blocks;
}

/* ------------------------------------------------------------------ writing */

// Control characters that XML 1.0 forbids outright (everything below 0x20
// other than tab, newline and carriage return).
const XML_ILLEGAL = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]', 'g');

function esc(text: string): string {
	return text
		.replace(XML_ILLEGAL, '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const CONTENT_TYPES =
	XML_HEADER +
	'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
	'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
	'<Default Extension="xml" ContentType="application/xml"/>' +
	'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
	'<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
	'</Types>';

const ROOT_RELS =
	XML_HEADER +
	'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
	'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
	'</Relationships>';

const DOCUMENT_RELS =
	XML_HEADER +
	'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
	'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
	'</Relationships>';

function headingStyle(level: number, halfPoints: number): string {
	return (
		`<w:style w:type="paragraph" w:styleId="Heading${level}">` +
		`<w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:qFormat/>` +
		`<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${level - 1}"/></w:pPr>` +
		`<w:rPr><w:b/><w:sz w:val="${halfPoints}"/><w:szCs w:val="${halfPoints}"/></w:rPr>` +
		'</w:style>'
	);
}

const STYLES =
	XML_HEADER +
	`<w:styles xmlns:w="${W_NS}">` +
	'<w:docDefaults>' +
	'<w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>' +
	'<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
	'</w:docDefaults>' +
	'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
	headingStyle(1, 32) +
	headingStyle(2, 26) +
	headingStyle(3, 24) +
	'</w:styles>';

// A4 with 1 inch margins, in twentieths of a point.
const SECTION =
	'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
	'<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>' +
	'</w:sectPr>';

function runXml(run: TextRun, inHeading: boolean): string {
	const props: string[] = [];
	if (run.bold && !inHeading) props.push('<w:b/>');
	if (run.italic) props.push('<w:i/>');
	// Headings take their size from the style, so an explicit size would fight it.
	if (run.size && !inHeading) {
		const half = Math.max(2, Math.round(run.size * 2));
		props.push(`<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`);
	}
	const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
	return `<w:r>${rPr}<w:t xml:space="preserve">${esc(run.text)}</w:t></w:r>`;
}

function blockXml(block: DocBlock): string {
	if (block.type === 'pageBreak') {
		return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
	}
	const heading = block.heading ?? 0;
	const props: string[] = [];
	if (heading > 0) props.push(`<w:pStyle w:val="Heading${Math.min(3, heading)}"/>`);
	// Bullets are written as a literal marker with a hanging indent rather than
	// a numbering definition — it renders identically without a numbering part.
	if (block.bullet) props.push('<w:ind w:left="720" w:hanging="360"/>');
	if (block.align && block.align !== 'left') {
		props.push(`<w:jc w:val="${block.align === 'justify' ? 'both' : block.align}"/>`);
	}
	const pPr = props.length ? `<w:pPr>${props.join('')}</w:pPr>` : '';

	const runs = block.bullet
		? [{ text: '•\t' } as TextRun, ...block.runs]
		: block.runs;
	return `<w:p>${pPr}${runs.map((r) => runXml(r, heading > 0)).join('')}</w:p>`;
}

/** Serialise the document model into a .docx file. */
export async function buildDocx(blocks: DocBlock[]): Promise<Uint8Array> {
	const body = blocks.map(blockXml).join('');
	const document =
		XML_HEADER + `<w:document xmlns:w="${W_NS}"><w:body>${body}${SECTION}</w:body></w:document>`;

	const encoder = new TextEncoder();
	// [Content_Types].xml must come first for the package to be readable by
	// stricter OPC consumers. No docProps parts: nothing about the machine that
	// produced the file gets written into it.
	return createZip([
		{ name: '[Content_Types].xml', data: encoder.encode(CONTENT_TYPES) },
		{ name: '_rels/.rels', data: encoder.encode(ROOT_RELS) },
		{ name: 'word/_rels/document.xml.rels', data: encoder.encode(DOCUMENT_RELS) },
		{ name: 'word/document.xml', data: encoder.encode(document) },
		{ name: 'word/styles.xml', data: encoder.encode(STYLES) }
	]);
}
