<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { TOOLS, type Tool } from '$lib/desk.svelte';
	import { middleCut, type Slice } from '$lib/letters/shape';
	import { FINE, clamp, follow, mix, still } from '$lib/motion';
	import Letters from './Letters.svelte';

	let { from, dropping }: { from: Tool | null; dropping: Tool | null | undefined } = $props();

	type Box = { x: number; y: number; w: number; h: number };
	type Word = Box & { text: string; pieces?: Slice[] };
	type Picture = { words: Word[]; track?: Box; sign?: Box & { path: string } };

	const WIDEST = 4.6;
	const LEAST: Record<Tool, number> = { merge: 3.7, split: 2.1, compress: 2.5, convert: 3.7 };
	const PLUS = 'M22 18H42V40H64V60H42V82H22V60H0V40H22Z';
	const ARROWS = 'M0 14H36V0L64 23L36 46V32H0ZM64 68H28V54L0 77L28 100V86H64Z';

	const came = untrack(() => TOOLS.findIndex((tool) => tool.id === from));
	let width = $state(0);
	let height = $state(0);
	let hot = $state(Math.max(0, came));
	let playing = $state(true);
	let opening = $state(came);
	const act = new Spring(TOOLS.map((_, i) => (i === Math.max(0, came) ? 1 : 0)), { ...FINE, stiffness: 0.09, damping: 0.6 });
	const open = new Spring(came < 0 ? 0 : 1, { ...FINE, stiffness: 0.12, damping: 0.95 });

	const touch = new MediaQuery('any-pointer: coarse');
	const stacked = $derived(width < height && (width < 760 || touch.current));
	const level = $derived(stacked || touch.current);
	const rest = $derived(level ? height / 4 : Math.min(150, height * 0.17));
	const tight = $derived(stacked || rest < 112);
	const heights = $derived.by(() => {
		let sum = 0;
		for (const value of act.current) sum += Math.max(0, value);
		const spare = height - rest * 4;
		const heights: number[] = [];
		for (let i = 0; i < 4; i++) {
			const own = level ? rest : rest + spare * (sum ? Math.max(0, act.current[i]) / sum : 0.25);
			heights.push(opening < 0 ? own : mix(own, i === opening ? height : 0, clamp(open.current)));
		}
		return heights;
	});

	const active = $derived(dropping ? TOOLS.findIndex((tool) => tool.id === dropping) : hot);
	$effect(() => {
		const goal = TOOLS.map((_, i) => (i === active ? 1 : 0));
		follow(act, goal);
	});

	function area(i: number): Box {
		if (stacked) return { x: 16, y: 74, w: width - 32, h: Math.max(0, heights[i] - 88) };
		const left = clamp(width * 0.27, 284, 420);
		return { x: left, y: 18, w: Math.max(0, width - left - 28), h: Math.max(0, heights[i] - 36) };
	}

	/** Where the picture of a band goes. It grows with the band, but never gets too narrow to read. */
	function frame(tool: Tool, i: number): Box {
		const room = area(i);
		const k = act.current[i];
		const low = stacked ? room.h * 0.6 : rest - 36;
		const tall = stacked ? mix(low, room.h, k) : room.h;
		const w = mix(Math.min(low * WIDEST, room.w), room.w, k);
		const h = Math.min(tall, w / LEAST[tool]);
		return { x: room.x + room.w - w, y: room.y + room.h - (tall + h) / 2, w, h };
	}

	/** Shows what a tool does, wherever the pointer is: two PDFs joined, one cut, one squeezed, PDF and DOC swapped. */
	function picture(tool: Tool, box: Box): Picture {
		const { x, y, w, h } = box;
		if (tool === 'split') {
			const gap = h * 0.24;
			const rise = Math.min(h * 0.045, 12);
			const word = { text: 'PDF', x, y: y + rise, w: w - gap, h: h - rise * 2 };
			const cut = middleCut(word.w, word.h);
			const pieces = [
				{ from: 0, to: cut, shift: 0, rise },
				{ from: cut, to: word.w, shift: gap, rise: -rise }
			];
			return { words: [{ ...word, pieces }] };
		}
		if (tool === 'compress') {
			const small = Math.max(w * 0.42, h * 1.45);
			return { words: [{ ...box, text: 'PDF', x: x + (w - small) / 2, w: small }], track: box };
		}
		const each = (w - h * 0.78) / 2;
		return {
			words: [
				{ ...box, text: 'PDF', w: each },
				{ ...box, text: tool === 'merge' ? 'PDF' : 'DOC', x: x + w - each, w: each }
			],
			sign: { path: tool === 'merge' ? PLUS : ARROWS, x: x + w / 2 - h * 0.256, y: y + h * 0.1, w: h * 0.512, h: h * 0.8 }
		};
	}

	function point(event: PointerEvent, i: number) {
		if (event.pointerType !== 'mouse') return;
		playing = false;
		hot = i;
	}

	function go(event: MouseEvent, i: number) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || still()) return;
		event.preventDefault();
		playing = false;
		hot = i;
		opening = i;
		follow(open, 1);
		setTimeout(() => (location.hash = TOOLS[i].id), 300);
	}

	onMount(() => {
		if (came >= 0) {
			void open.set(0, { instant: still() }).then(() => {
				if (open.target === 0) opening = -1;
			});
		}
		const timer = setInterval(() => {
			if (playing && !document.hidden && !still() && !dropping) hot = (hot + 1) % 4;
		}, 2600);
		return () => clearInterval(timer);
	});
</script>

<main class:tight bind:clientWidth={width} bind:clientHeight={height}>
	{#each TOOLS as tool, i (tool.id)}
		<a
			href="#{tool.id}"
			data-tool={tool.id}
			style:height={width ? `${heights[i]}px` : '25%'}
			style:background={tool.colour}
			onpointermove={(event) => point(event, i)}
			onfocus={() => ((playing = false), (hot = i))}
			onclick={(event) => go(event, i)}
		>
			<span class="name">{tool.name}</span>
			<span class="does" style:opacity={clamp((heights[i] - (tight ? 60 : 96)) / 10)}>{dropping === tool.id ? 'Drop it here' : tool.does}</span>
			{#if width}
				{@const { words, track, sign } = picture(tool.id, frame(tool.id, i))}
				{#if track}<span class="track" style:left="{track.x}px" style:top="{track.y}px" style:width="{track.w}px" style:height="{track.h}px"></span>{/if}
				{#each words as word, n (n)}
					<span class="word" style:transform="translate({word.x}px, {word.y}px)">
						<Letters word={word.text} width={word.w} height={word.h} pieces={word.pieces} />
					</span>
				{/each}
				{#if sign}
					<svg class="sign" viewBox="0 0 64 100" style:left="{sign.x}px" style:top="{sign.y}px" style:width="{sign.w}px" style:height="{sign.h}px" aria-hidden="true"><path d={sign.path} /></svg>
				{/if}
			{/if}
		</a>
	{/each}
</main>

<style>
	main {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	a {
		position: relative;
		display: block;
		overflow: hidden;
		color: var(--black);
	}
	a:focus-visible {
		outline: 5px solid var(--black);
		outline-offset: -11px;
	}
	.name {
		position: absolute;
		top: 17px;
		left: var(--side);
		font-family: var(--display);
		font-size: clamp(34px, 3.5vw, 50px);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.01em;
	}
	.does {
		position: absolute;
		top: calc(clamp(34px, 3.5vw, 50px) + 25px);
		left: var(--side);
		font-size: clamp(18px, 1.8vw, 28px);
		line-height: 1.2;
		white-space: nowrap;
	}
	.word,
	.track {
		position: absolute;
	}
	.word {
		top: 0;
		left: 0;
	}
	.track {
		background: var(--black);
		opacity: 0.14;
	}
	.sign {
		position: absolute;
		fill: currentColor;
	}
	.tight .name {
		top: 12px;
		font-size: 30px;
	}
	.tight .does {
		top: 45px;
		font-size: 19px;
	}
</style>
