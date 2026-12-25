/** A file name without its .pdf or .docx ending. */
export const stem = (name: string) => name.replace(/\.(pdf|docx)$/i, '');

/** What to call pages taken out of a PDF: "lease_page2.pdf", "lease_pages2-4.pdf" or "lease_extracted.pdf". */
export function takenName(source: string, pages: number[]): string {
	const first = pages[0];
	const last = pages[pages.length - 1];
	if (pages.length === 1) return `${stem(source)}_page${first}.pdf`;
	if (last - first === pages.length - 1) return `${stem(source)}_pages${first}-${last}.pdf`;
	return `${stem(source)}_extracted.pdf`;
}

/** A typed file name with the right ending, added when it is missing. */
export function withEnding(typed: string, ending: string): string {
	const name = typed.trim() || `file${ending}`;
	return name.toLowerCase().endsWith(ending) ? name : name + ending;
}
