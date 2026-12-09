import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { MAX_FILES, MAX_TOTAL_BYTES, addPdfs, compressedName, uniqueNames } from './batch';
import { createZip, unzip } from './zip';

const pdf = (fileName: string, size = 10, lastModified = 1) =>
	new File([new Uint8Array(size)], fileName, { lastModified });

describe('addPdfs', () => {
	test('adds PDFs to what is already there, in order', () => {
		const { files, notes } = addPdfs([pdf('a.pdf')], [pdf('b.PDF'), pdf('c.pdf')]);
		assert.deepEqual(files.map((f) => f.name), ['a.pdf', 'b.PDF', 'c.pdf']);
		assert.deepEqual(notes, []);
	});

	test('skips files that are not PDFs and says so', () => {
		const { files, notes } = addPdfs([], [pdf('a.pdf'), pdf('notes.txt')]);
		assert.deepEqual(files.map((f) => f.name), ['a.pdf']);
		assert.match(notes.join(), /Not a PDF.*notes\.txt/);
	});

	test('skips the same file added twice, but keeps two files that only share a name', () => {
		const first = pdf('a.pdf');
		const { files, notes } = addPdfs([first], [pdf('a.pdf'), pdf('a.pdf', 20)]);
		assert.equal(files.length, 2);
		assert.match(notes.join(), /Already added: a\.pdf/);
	});

	test(`stops at ${MAX_FILES} files`, () => {
		const incoming = Array.from({ length: MAX_FILES + 3 }, (_, i) => pdf(`f${i}.pdf`));
		const { files, notes } = addPdfs([], incoming);
		assert.equal(files.length, MAX_FILES);
		assert.match(notes.join(), new RegExp(`Up to ${MAX_FILES} files.*f${MAX_FILES}\\.pdf`));
	});

	test('stops before the total size limit, still taking smaller files that fit', () => {
		const big = { name: 'big.pdf', size: MAX_TOTAL_BYTES - 5, lastModified: 1 } as File;
		const { files, notes } = addPdfs([big], [pdf('huge.pdf', 10), pdf('tiny.pdf', 5)]);
		assert.deepEqual(files.map((f) => f.name), ['big.pdf', 'tiny.pdf']);
		assert.match(notes.join(), /MB in total, left out: huge\.pdf/);
	});
});

describe('output names', () => {
	test('compressedName swaps the extension for a suffix', () => {
		assert.equal(compressedName('Scan 01.PDF'), 'Scan 01_compressed.pdf');
		assert.equal(compressedName('noext'), 'noext_compressed.pdf');
	});

	test('uniqueNames numbers repeats, ignoring case, and keeps order', () => {
		assert.deepEqual(uniqueNames(['a.pdf', 'b.pdf', 'A.pdf', 'a.pdf', 'a (2).pdf']), [
			'a.pdf',
			'b.pdf',
			'A (2).pdf',
			'a (3).pdf',
			'a (2) (2).pdf'
		]);
	});

	test('a ZIP of same-named files keeps every one of them', async () => {
		const names = uniqueNames(['x.pdf', 'x.pdf']);
		const zip = await createZip([
			{ name: names[0], data: new Uint8Array([1]) },
			{ name: names[1], data: new Uint8Array([2]) }
		]);
		const back = await unzip(zip);
		assert.deepEqual([...back.keys()], ['x.pdf', 'x (2).pdf']);
		assert.deepEqual([...back.get('x (2).pdf')!], [2]);
	});
});
