<script lang="ts">
	import { onMount } from 'svelte';
	import Choose from '$lib/components/Choose.svelte';
	import Converted from '$lib/components/Converted.svelte';
	import Cuts from '$lib/components/Cuts.svelte';
	import Done from '$lib/components/Done.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Order from '$lib/components/Order.svelte';
	import Pages from '$lib/components/Pages.svelte';
	import Smaller from '$lib/components/Smaller.svelte';
	import Start from '$lib/components/Start.svelte';
	import What from '$lib/components/What.svelte';
	import { desk, isStep, isTool, toolOf, type Step, type Tool } from '$lib/desk.svelte';
	import { loadPdfjs } from '$lib/pdfjs';

	const BLACK = '#0d0d0d';
	let place = $state<{ tool: Tool; step: Step } | null>(null);
	let last = $state<Tool | null>(null);
	let over = $state<Tool | null | undefined>();
	let depth = 0;

	const paper = $derived(place ? toolOf(place.tool).colour : BLACK);
	const title = $derived(place ? `${toolOf(place.tool).name} PDF files | pdf util` : 'pdf util');
	const parent = $derived.by(() => {
		if (!place || place.step === 'choose') return '#start';
		if (place.step === 'pages' || place.step === 'cut') return '#split/what';
		if (place.step === 'done') return `#${place.tool}/${place.tool === 'split' ? desk.way : 'check'}`;
		return `#${place.tool}`;
	});

	function read() {
		const [name, step = 'choose'] = location.hash.slice(1).split('/');
		if (place) last = place.tool;
		if (!isTool(name)) {
			place = null;
			return;
		}
		if (name !== desk.tool) desk.use(name);
		if (!isStep(step) || !desk.can(step)) {
			location.replace(`#${name}`);
			return;
		}
		if (step === 'choose' && desk.docs.length) desk.notes = [];
		if (step === 'pages' || step === 'cut') desk.turn(step);
		place = { tool: name, step };
		scrollTo(0, 0);
	}

	/** Shows the first question of a tool, in place of a step that has lost its files. */
	function ask(tool: Tool) {
		if (place?.tool !== tool) location.hash = tool;
		else if (place.step !== 'choose') location.replace(`#${tool}`);
		place = { tool, step: 'choose' };
	}
	async function start(files: File[], tool = desk.tool) {
		const opened = desk.start(files, tool);
		ask(tool);
		if (await opened) location.hash = `${tool}/${toolOf(tool).next}`;
	}
	const add = (files: File[]) => void desk.add(files);
	function remove(id: number) {
		desk.remove(id);
		if (!desk.docs.length) ask(desk.tool);
	}
	async function save() {
		if (await desk.save()) location.hash = `${desk.tool}/done`;
	}
	function leave() {
		desk.clear();
		location.hash = 'start';
	}

	const carriesFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes('Files'));
	function bandUnder(event: DragEvent): Tool | undefined {
		const band = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tool]') : null;
		const name = band?.dataset.tool ?? '';
		return isTool(name) ? name : undefined;
	}

	function enter(event: DragEvent) {
		if (!carriesFiles(event)) return;
		event.preventDefault();
		depth += 1;
		over = bandUnder(event) ?? over ?? null;
	}
	function hover(event: DragEvent) {
		if (!carriesFiles(event)) return;
		event.preventDefault();
		over = bandUnder(event) ?? null;
	}
	function away(event: DragEvent) {
		if (!carriesFiles(event)) return;
		depth -= 1;
		if (depth <= 0) over = undefined;
	}
	function drop(event: DragEvent) {
		if (!carriesFiles(event)) return;
		event.preventDefault();
		depth = 0;
		over = undefined;
		const files = Array.from(event.dataTransfer?.files ?? []);
		if (!files.length) return;
		const words = files.every((file) => /\.docx$/i.test(file.name));
		const target = words ? 'convert' : (place?.tool ?? bandUnder(event) ?? 'merge');
		const adding = place?.tool === target && place.step === 'check' && toolOf(target).many;
		if (adding) add(files);
		else void start(files, target);
	}

	$effect(() => document.documentElement.style.setProperty('--paper', paper));
	onMount(() => {
		read();
		desk.online = navigator.onLine;
		const prepare = () =>
			void loadPdfjs().then(
				() => (desk.ready = true),
				() => {}
			);
		if ('requestIdleCallback' in window) requestIdleCallback(prepare, { timeout: 4000 });
		else setTimeout(prepare, 1500);
	});
</script>

<svelte:window onhashchange={read} ononline={() => (desk.online = true)} onoffline={() => (desk.online = false)} ondragenter={enter} ondragover={hover} ondragleave={away} ondrop={drop} />

<svelte:head>
	<title>{title}</title>
	<meta name="description" content="Merge, split, compress and convert PDFs in your browser. Your files never leave it." />
	<meta name="theme-color" content={paper} />
</svelte:head>

<div class="app" class:start={!place}>
	<header>
		{#if place}
			<a class="back" href={parent}><Icon name="back" />Back</a>
			<a class="logo" href="#start">pdf util</a>
		{:else}
			<h1 class="logo">pdf util</h1>
			<p>
				{#if desk.online}Files never leave your browser.<span>&nbsp; Don't believe it? Turn on airplane mode and try it.</span>
				{:else}You are offline{desk.ready ? ', and it still works' : ''}.{/if}
			</p>
		{/if}
	</header>

	{#if !place}
		<Start from={last} dropping={over} />
	{:else if place.step === 'choose'}
		{#key place.tool}<Choose {start} />{/key}
	{:else if place.step === 'what'}
		<What />
	{:else if place.step === 'pages'}
		<Pages {save} />
	{:else if place.step === 'cut'}
		<Cuts {save} />
	{:else if place.step === 'done'}
		<Done {leave} />
	{:else if place.tool === 'merge'}
		<Order {add} {remove} {save} />
	{:else if place.tool === 'compress'}
		<Smaller {start} {add} {save} />
	{:else}
		<Converted {start} {save} />
	{/if}
</div>

{#if place && over !== undefined}<div class="drop" aria-hidden="true">Drop it here</div>{/if}

<style>
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		color: var(--black);
	}
	.start {
		height: 100dvh;
		overflow: hidden;
		color: #fff;
	}
	header {
		display: flex;
		flex: none;
		gap: 8px 30px;
		align-items: center;
		justify-content: space-between;
		min-height: 72px;
		padding: 0 var(--side);
	}
	.logo {
		font-family: var(--display);
		font-size: 31px;
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	a.logo {
		display: grid;
		min-height: 52px;
		place-items: center;
	}
	.back {
		display: flex;
		gap: 12px;
		align-items: center;
		min-height: 56px;
		padding: 0 18px 0 12px;
		margin-left: -12px;
		font-size: 1.2em;
	}
	.back :global(svg) {
		width: 32px;
	}
	@media (hover: hover) {
		.back:hover {
			background: var(--black);
			color: var(--paper);
		}
	}
	header p {
		text-align: right;
	}
	.drop {
		position: fixed;
		inset: 0;
		z-index: 8;
		display: grid;
		border: 18px solid var(--black);
		background: var(--paper);
		color: var(--black);
		font-family: var(--display);
		font-size: clamp(48px, 10vw, 150px);
		font-weight: 850;
		line-height: 1;
		letter-spacing: -0.03em;
		place-items: center;
		pointer-events: none;
		text-align: center;
	}
	@media (max-width: 1080px) {
		header p span {
			display: none;
		}
	}
	@media (max-width: 480px) {
		header {
			min-height: 66px;
		}
		.logo {
			font-size: 28px;
		}
		header p {
			font-size: 16px;
			line-height: 1.2;
		}
	}
</style>
