import { loadPdfjs } from './pdfjs';

export type Picture = { url: string; ratio: number };

/** Opens a PDF for drawing pictures of its pages. */
export async function openPages(file: File) {
	const pdfjs = await loadPdfjs();
	const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
	const pdf = await task.promise;

	async function picture(number: number, tall: number): Promise<Picture | null> {
		const page = await pdf.getPage(number);
		const size = page.getViewport({ scale: 1 });
		const viewport = page.getViewport({ scale: tall / Math.max(size.height, size.width * 0.7) });
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(viewport.width);
		canvas.height = Math.round(viewport.height);
		await page.render({ canvas, viewport }).promise;
		page.cleanup();
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
		return blob && { url: URL.createObjectURL(blob), ratio: viewport.width / viewport.height };
	}

	return { picture, close: () => void task.destroy() };
}
