import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stem, takenName, withEnding } from './names';

test('taken pages are named after what was taken', () => {
	assert.equal(takenName('lease.pdf', [2]), 'lease_page2.pdf');
	assert.equal(takenName('lease.pdf', [2, 3, 4]), 'lease_pages2-4.pdf');
	assert.equal(takenName('Lease.PDF', [1, 4]), 'Lease_extracted.pdf');
});

test('a typed name always ends the right way', () => {
	assert.equal(withEnding('for the bank', '.pdf'), 'for the bank.pdf');
	assert.equal(withEnding(' Bank.PDF ', '.pdf'), 'Bank.PDF');
	assert.equal(withEnding('parts.pdf', '.zip'), 'parts.pdf.zip');
	assert.equal(withEnding('   ', '.docx'), 'file.docx');
	assert.equal(stem('a.b.docx'), 'a.b');
});
