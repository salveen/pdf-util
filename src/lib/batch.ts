// Picking several PDFs at once: which ones to keep, and what to call their results.

// Compression runs on the page's own thread and holds each result in memory until it is
// downloaded, so a batch is capped by count and by total size. 20 files covers a typical
// stack of scans; 500 MB keeps the originals plus their results well inside what a browser
// tab can hold, phones included.
export const MAX_FILES = 20;
export const MAX_TOTAL_BYTES = 500 * 1024 * 1024;

const isPdf = (file: File) => /\.pdf$/i.test(file.name);
const sameFile = (a: File, b: File) =>
	a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * Add `incoming` to `current`, skipping anything that is not a PDF, is already in the list,
 * or would take the batch past its limits. `notes` says what was left out, and why.
 */
export function addPdfs(current: File[], incoming: File[]): { files: File[]; notes: string[] } {
	const files = [...current];
	let total = 0;
	for (const file of files) total += file.size;
	const notPdf: string[] = [];
	const duplicate: string[] = [];
	const overCount: string[] = [];
	const overSize: string[] = [];

	for (const file of incoming) {
		if (!isPdf(file)) notPdf.push(file.name);
		else if (files.some((other) => sameFile(other, file))) duplicate.push(file.name);
		else if (files.length >= MAX_FILES) overCount.push(file.name);
		else if (total + file.size > MAX_TOTAL_BYTES) overSize.push(file.name);
		else {
			files.push(file);
			total += file.size;
		}
	}

	const notes: string[] = [];
	if (notPdf.length) notes.push(`Not a PDF, skipped: ${notPdf.join(', ')}`);
	if (duplicate.length) notes.push(`Already added: ${duplicate.join(', ')}`);
	if (overCount.length) {
		notes.push(`Up to ${MAX_FILES} files at a time, left out: ${overCount.join(', ')}`);
	}
	if (overSize.length) {
		notes.push(`Up to ${MAX_TOTAL_BYTES / 1048576} MB in total, left out: ${overSize.join(', ')}`);
	}
	return { files, notes };
}

/** "report.pdf" becomes "report_compressed.pdf". */
export function compressedName(fileName: string): string {
	return `${fileName.replace(/\.pdf$/i, '')}_compressed.pdf`;
}

/**
 * Make names unique without changing their order, so two files that share a name do not
 * overwrite each other inside a ZIP: the second "a.pdf" becomes "a (2).pdf".
 */
export function uniqueNames(names: string[]): string[] {
	const taken = new Set<string>();
	const out: string[] = [];
	for (const original of names) {
		let candidate = original;
		const dot = original.lastIndexOf('.');
		const stem = dot > 0 ? original.slice(0, dot) : original;
		const ext = dot > 0 ? original.slice(dot) : '';
		for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
		taken.add(candidate.toLowerCase());
		out.push(candidate);
	}
	return out;
}
