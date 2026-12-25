import { polyfillStreamIteration } from './stream-iteration';

type Pdfjs = typeof import('pdfjs-dist');

let pdfjs: Promise<Pdfjs> | null = null;

async function load(): Promise<Pdfjs> {
	const [lib, worker] = await Promise.all([
		import('pdfjs-dist'),
		import('pdfjs-dist/build/pdf.worker.min.mjs?raw')
	]);
	polyfillStreamIteration();
	const code = new Blob([worker.default], { type: 'text/javascript' });
	lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(code);
	return lib;
}

/**
 * pdf.js, served from this site. Its worker is kept in memory, so once this has run the tools need
 * no connection. A failed load is tried again on the next call.
 */
export function loadPdfjs(): Promise<Pdfjs> {
	if (!pdfjs) {
		pdfjs = load();
		pdfjs.catch(() => (pdfjs = null));
	}
	return pdfjs;
}
