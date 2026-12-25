import { addPdfs, compressedName, uniqueNames } from './batch';
import { compressPdf, type Level } from './compress';
import { DOCX_MIME, docxToPdf, pdfToDocx, type PageSize, type PdfLayout } from './convert';
import { NOT_A_WORD_FILE_MESSAGE } from './docx';
import { stem, takenName, withEnding } from './names';
import { openPages, type Picture } from './pages';
import {
	NOT_A_PDF_MESSAGE,
	downloadBlob,
	downloadZip,
	extractPages,
	getPageCount,
	mergePdfs,
	parsePageInput,
	splitIntoParts
} from './pdf';

export type Tool = 'merge' | 'split' | 'compress' | 'convert';
const STEPS = ['choose', 'what', 'pages', 'cut', 'check', 'done'] as const;
export type Step = (typeof STEPS)[number];

export interface ToolInfo {
	id: Tool;
	name: string;
	does: string;
	ask: string;
	pick: string;
	many: boolean;
	next: Step;
	colour: string;
}

export const TOOLS: ToolInfo[] = [
	{
		id: 'merge',
		name: 'Merge',
		does: 'Join PDFs into one',
		ask: 'Which PDFs do you want to join?',
		pick: 'Choose PDFs',
		many: true,
		next: 'check',
		colour: '#ff5a1f'
	},
	{
		id: 'split',
		name: 'Split',
		does: 'Cut a PDF or take pages out',
		ask: 'Which PDF do you want to split?',
		pick: 'Choose a PDF',
		many: false,
		next: 'what',
		colour: '#ffcf00'
	},
	{
		id: 'compress',
		name: 'Compress',
		does: 'Make a PDF smaller',
		ask: 'Which PDF is too big?',
		pick: 'Choose a PDF',
		many: true,
		next: 'check',
		colour: '#3f7bff'
	},
	{
		id: 'convert',
		name: 'Convert',
		does: 'PDF to Word, or Word to PDF',
		ask: 'Which file do you want to convert?',
		pick: 'Choose a file',
		many: false,
		next: 'check',
		colour: '#12b886'
	}
];

export const LEVELS: { id: Level; name: string; does: string }[] = [
	{ id: 'LOW', name: 'Keep the pictures', does: 'Only hidden data and duplicates go.' },
	{ id: 'MEDIUM', name: 'Normal', does: 'Looks almost the same.' },
	{ id: 'HIGH', name: 'Smaller', does: 'Pictures are a little less sharp.' },
	{ id: 'EXTREME', name: 'Smallest', does: 'Pictures can look blurry.' }
];

export interface Doc {
	id: number;
	file: File;
	name: string;
	size: number;
	pages: number;
	pictures: Picture[];
	word: boolean;
}

export interface Output {
	name: string;
	size: number;
	data: Uint8Array | null;
	was?: number;
	error?: string;
}

const MOST_PICTURES = 240;
const WORTH_IT = 5;
const LEAST_MOMENT = 500;
const FIRST_TRIES: Level[] = ['MEDIUM', 'HIGH', 'EXTREME'];
const STRONGER: Record<Level, Level[]> = { LOW: FIRST_TRIES, MEDIUM: ['HIGH', 'EXTREME'], HIGH: ['EXTREME'], EXTREME: [] };
export const OFFLINE_MESSAGE = 'You are offline, and this file needs letters that are not loaded yet. Connect to the internet and try again.';

const isWord = (name: string) => /\.docx$/i.test(name);
const isPdf = (name: string) => /\.pdf$/i.test(name);
const pause = (time = 20) => new Promise((resolve) => setTimeout(resolve, time));

export const isTool = (name: string): name is Tool => TOOLS.some((tool) => tool.id === name);
export const isStep = (name: string): name is Step => STEPS.includes(name as Step);
export const toolOf = (id: Tool) => TOOLS.find((tool) => tool.id === id)!;
export const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

function explain(e: unknown, word = false): string {
	if (!(e instanceof TypeError)) return e instanceof Error ? e.message : String(e);
	if (!navigator.onLine) return OFFLINE_MESSAGE;
	return word ? NOT_A_WORD_FILE_MESSAGE : NOT_A_PDF_MESSAGE;
}

function sizesOf(outputs: Output[]): { was: number; now: number; percent: number } {
	let was = 0;
	let now = 0;
	for (const output of outputs) {
		if (!output.data) continue;
		was += output.was ?? 0;
		now += output.size;
	}
	return { was, now, percent: was ? ((was - now) / was) * 100 : 0 };
}

class Desk {
	tool = $state<Tool>('merge');
	docs = $state.raw<Doc[]>([]);
	notes = $state.raw<string[]>([]);
	problem = $state('');
	opening = $state(false);
	busy = $state(false);
	progress = $state(0);
	outputs = $state.raw<Output[]>([]);
	typedName = $state('');

	way = $state<'pages' | 'cut'>('pages');
	cuts = $state.raw<number[]>([]);
	taken = $state.raw<number[]>([]);
	level = $state<Level>('MEDIUM');
	smallest = $state(false);
	layout = $state<PdfLayout>('paragraphs');
	pageSize = $state<PageSize>('a4');
	online = $state(true);
	ready = $state(false);
	private session = 0;
	private round = 0;
	private serial = 0;

	doc = $derived(this.docs[0]);
	good = $derived(this.outputs.filter((output) => output.data));
	sizes = $derived(sizesOf(this.outputs));
	worth = $derived(this.sizes.percent >= WORTH_IT);
	parts = $derived.by(() => {
		const total = this.doc?.pages ?? 0;
		const parts: { from: number; to: number }[] = [];
		let from = 1;
		for (const cut of [...this.cuts, total]) {
			if (cut >= from && cut <= total) parts.push({ from, to: cut });
			from = cut + 1;
		}
		return parts;
	});
	canSave = $derived.by(() => {
		if (this.busy || this.opening) return false;
		if (this.tool === 'merge') return this.docs.length > 1;
		if (this.tool === 'split') return this.way === 'cut' ? this.parts.length > 1 : this.taken.length > 0;
		return this.good.length > 0;
	});
	ending = $derived.by(() => {
		if (this.tool === 'convert') return this.doc?.word ? '.pdf' : '.docx';
		const several = this.tool === 'compress' ? this.good.length > 1 : this.tool === 'split' && this.way === 'cut';
		return several ? '.zip' : '.pdf';
	});
	name = $derived.by(() => {
		if (this.typedName) return this.typedName;
		const source = this.doc?.name ?? '';
		if (this.tool === 'merge') return 'merged.pdf';
		if (this.tool === 'convert') return stem(source) + this.ending;
		if (this.tool === 'compress') return this.ending === '.zip' ? 'compressed_pdfs.zip' : compressedName(source);
		if (this.way === 'cut') return `${stem(source)}_split.zip`;
		return this.taken.length ? takenName(source, this.taken) : `${stem(source)}_extracted.pdf`;
	});

	use(tool: Tool) {
		this.clear();
		this.tool = tool;
	}

	clear() {
		this.session += 1;
		this.round += 1;
		for (const doc of this.docs) this.forget(doc);
		this.docs = [];
		this.notes = [];
		this.problem = '';
		this.opening = false;
		this.busy = false;
		this.outputs = [];
		this.typedName = '';
		this.cuts = [];
		this.taken = [];
		this.level = 'MEDIUM';
		this.smallest = false;
	}

	/** Whether there is enough to show a step of this tool. */
	can(step: Step): boolean {
		if (step === 'choose') return true;
		if (!this.docs.length) return false;
		if (step === 'done') return this.good.length > 0;
		return (step === 'check') !== (this.tool === 'split');
	}

	/** Picks how to split. What was made the other way no longer counts. */
	turn(way: 'pages' | 'cut') {
		this.notes = [];
		if (way === this.way) return;
		this.way = way;
		this.changed();
		this.typedName = '';
	}

	/** Takes the first files for a tool. Says whether any of them can be used. */
	async start(incoming: File[], tool: Tool): Promise<boolean> {
		this.use(tool);
		const { many } = toolOf(tool);
		await this.add(many ? incoming : incoming.slice(0, 1));
		if (!this.docs.length) return false;
		if (!many && incoming.length > 1) this.notes = [...this.notes, `One file at a time. This is ${this.docs[0].name}.`];
		return true;
	}

	async add(incoming: File[]) {
		const session = this.session;
		const known: File[] = [];
		for (const doc of this.docs) known.push(doc.file);
		const sorted = this.sort(known, incoming);
		this.notes = sorted.notes;
		this.opening = true;
		const fresh: Doc[] = [];
		for (const file of sorted.files) {
			if (known.includes(file)) continue;
			await pause();
			const doc = await this.read(file);
			if (session !== this.session) return;
			if (doc) fresh.push(doc);
		}
		this.opening = false;
		if (!fresh.length) return;
		this.docs = [...this.docs, ...fresh];
		this.outputs = [];
		if (this.tool === 'compress' || this.tool === 'convert') void this.make();
		else void this.draw(fresh);
	}

	/** Which files this tool takes. Only compressing has limits, because it holds every result in memory. */
	private sort(known: File[], incoming: File[]): { files: File[]; notes: string[] } {
		if (this.tool === 'compress') return addPdfs(known, incoming);
		const files = [...known];
		const others: string[] = [];
		for (const file of incoming) {
			if (isPdf(file.name) || (this.tool === 'convert' && isWord(file.name))) files.push(file);
			else others.push(file.name);
		}
		const wanted = this.tool === 'convert' ? 'a PDF or Word file' : 'a PDF';
		return { files, notes: others.length ? [`Not ${wanted}, skipped: ${others.join(', ')}`] : [] };
	}

	private async read(file: File): Promise<Doc | null> {
		const { name, size } = file;
		const word = isWord(name);
		try {
			const pages = word ? 0 : await getPageCount(file);
			if (this.tool === 'split' && pages < 2) throw new Error('It has only one page, so there is nothing to split.');
			this.serial += 1;
			return { id: this.serial, file, name, size, pages, pictures: [], word };
		} catch (e) {
			this.notes = [...this.notes, `${name}: ${explain(e)}`];
			return null;
		}
	}

	private forget(doc: Doc) {
		for (const picture of doc.pictures) URL.revokeObjectURL(picture.url);
	}

	private async draw(docs: Doc[]) {
		for (const { id, file, pages: count } of docs) {
			const wanted = this.tool === 'split' ? Math.min(count, MOST_PICTURES) : 1;
			const tall = wanted > 12 ? 400 : 640;
			try {
				const pages = await openPages(file);
				for (let number = 1; number <= wanted; number++) {
					const picture = await pages.picture(number, tall);
					if (!picture) break;
					const doc = this.docs.find((other) => other.id === id);
					if (!doc) {
						URL.revokeObjectURL(picture.url);
						break;
					}
					const pictures = [...doc.pictures, picture];
					this.docs = this.docs.map((other) => (other.id === id ? { ...other, pictures } : other));
					await pause(0);
				}
				pages.close();
			} catch (e) {
				console.warn('No page pictures for', file.name, e);
			}
		}
	}

	/** What was made, or is being made, no longer matches what is on the screen. */
	private changed() {
		this.round += 1;
		this.busy = false;
		this.outputs = [];
	}

	remove(id: number) {
		const doc = this.docs.find((other) => other.id === id);
		if (doc) this.forget(doc);
		this.docs = this.docs.filter((other) => other.id !== id);
		this.notes = [];
		this.changed();
	}

	move(id: number, to: number) {
		const order = [...this.docs];
		const from = order.findIndex((doc) => doc.id === id);
		if (from < 0 || to < 0 || to >= order.length || from === to) return;
		const [doc] = order.splice(from, 1);
		order.splice(to, 0, doc);
		this.docs = order;
		this.changed();
	}

	cutAfter(page: number) {
		this.cuts = this.cuts.includes(page) ? this.cuts.filter((cut) => cut !== page) : [...this.cuts, page].sort((a, b) => a - b);
		this.changed();
	}

	cutEvery(size: number) {
		const cuts: number[] = [];
		for (let page = size; page < (this.doc?.pages ?? 0); page += size) cuts.push(page);
		this.cuts = cuts;
		this.changed();
	}

	take(page: number) {
		this.taken = this.taken.includes(page) ? this.taken.filter((other) => other !== page) : [...this.taken, page].sort((a, b) => a - b);
		this.changed();
	}

	/** Takes typed pages like "1, 3, 5-7". Returns what is wrong with them, or an empty string. */
	takeTyped(text: string): string {
		try {
			this.taken = text.trim() ? parsePageInput(text, this.doc?.pages ?? 0) : [];
			this.changed();
			return '';
		} catch (e) {
			return explain(e);
		}
	}

	/** Makes the result. Without a wish, compressing picks the gentlest level that makes a difference. */
	async make(wish?: Level | 'smaller') {
		this.round += 1;
		const round = this.round;
		this.busy = true;
		this.problem = '';
		this.progress = 0;
		const moment = pause(this.tool === 'compress' || this.tool === 'convert' ? LEAST_MOMENT : 0);
		await pause();
		try {
			if (this.tool === 'compress') await this.compress(round, moment, wish);
			else {
				const outputs = this.tool === 'merge' ? await this.merge() : this.tool === 'split' ? await this.split() : await this.convert();
				await moment;
				if (round === this.round) this.outputs = outputs;
			}
		} catch (e) {
			if (round !== this.round) return;
			if (this.tool === 'merge' || this.tool === 'split') this.notes = [explain(e)];
			else this.problem = explain(e, this.doc?.word);
		} finally {
			if (round === this.round) this.busy = false;
		}
	}

	private async merge(): Promise<Output[]> {
		const files: File[] = [];
		for (const doc of this.docs) files.push(doc.file);
		const data = await mergePdfs(files);
		return [{ name: this.name, size: data.length, data }];
	}

	private async split(): Promise<Output[]> {
		const { file } = this.doc;
		if (this.way === 'pages') {
			const data = await extractPages(file, this.taken);
			return [{ name: this.name, size: data.length, data }];
		}
		const outputs: Output[] = [];
		for (const part of await splitIntoParts(file, this.parts)) outputs.push({ name: part.name, size: part.data.length, data: part.data });
		return outputs;
	}

	private async compressAt(round: number, level: Level): Promise<Output[]> {
		const names: string[] = [];
		for (const doc of this.docs) names.push(compressedName(doc.name));
		const unique = uniqueNames(names);
		const outputs: Output[] = [];
		for (const [i, doc] of this.docs.entries()) {
			this.progress = i;
			await pause();
			if (round !== this.round) return [];
			try {
				const data = await compressPdf(doc.file, level);
				outputs.push({ name: unique[i], size: data.length, was: doc.size, data });
			} catch (e) {
				outputs.push({ name: unique[i], size: 0, was: doc.size, data: null, error: explain(e) });
			}
		}
		return outputs;
	}

	private async compress(round: number, moment: Promise<unknown>, wish?: Level | 'smaller') {
		const further = wish === 'smaller';
		const tries = further ? STRONGER[this.level] : wish ? [wish] : FIRST_TRIES;
		const enough = this.sizes.now * (1 - WORTH_IT / 100);
		let level = tries[0];
		let outputs: Output[] = [];
		let found = false;
		for (const attempt of tries) {
			const made = await this.compressAt(round, attempt);
			if (round !== this.round) return;
			const { now, percent } = sizesOf(made);
			found = further ? now <= enough : percent >= WORTH_IT;
			if (!found && outputs.length) continue;
			level = attempt;
			outputs = made;
			if (found) break;
		}
		await moment;
		if (round !== this.round) return;
		if (further && !found) {
			this.smallest = true;
			return;
		}
		const failed = outputs.filter((output) => output.error);
		if (failed.length && failed.length === outputs.length) throw new Error(failed[0].error);
		if (failed.length) this.notes = failed.map(({ name, error }) => `${name}: ${error}`);
		this.level = level;
		this.smallest = level === 'EXTREME';
		this.outputs = outputs;
	}

	private async convert(): Promise<Output[]> {
		const { file, word } = this.doc;
		const data = word ? await docxToPdf(file, this.pageSize) : await pdfToDocx(file, this.layout);
		return [{ name: this.name, size: data.length, data }];
	}

	/** Hands the result to the browser as a download. Merging and splitting happen here, on the last press. */
	async save(): Promise<boolean> {
		if (!this.canSave) return false;
		if (!this.good.length) await this.make();
		if (!this.good.length) return false;
		await this.download();
		this.notes = [];
		return true;
	}

	async download() {
		const name = withEnding(this.name, this.ending);
		if (this.good.length === 1) return this.downloadOne(this.good[0], name);
		const entries: { name: string; data: Uint8Array }[] = [];
		for (const output of this.good) if (output.data) entries.push({ name: output.name, data: output.data });
		await downloadZip(entries, name);
	}

	downloadOne(output: Output, name = output.name) {
		if (output.data) downloadBlob(output.data, name, isWord(name) ? DOCX_MIME : 'application/pdf');
	}
}

export const desk = new Desk();
