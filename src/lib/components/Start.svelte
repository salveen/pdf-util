<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { TOOLS, type Tool } from '$lib/desk.svelte';
	import { cleanCut, type Slice } from '$lib/letters/shape';
	import { FINE, clamp, follow, mix, still } from '$lib/motion';
	import Letters from './Letters.svelte';

	let { from, dropping }: { from: Tool | null; dropping: Tool | null | undefined } = $props();

	type Box = { x: number; y: number; w: number; h: number };
	type Word = Box & { roll: number; pieces?: Slice[] };

	const came = untrack(() => TOOLS.findIndex((tool) => tool.id === from));
	let width = $state(0);
	let height = $state(0);
	let hot = $state(Math.max(0, came));
	let playing = $state(true);
	let opening = $state(came);
	const act = new Spring(TOOLS.map((_, i) => (i === Math.max(0, came) ? 1 : 0)), { ...FINE, stiffness: 0.09, damping: 0.6 });
	const aim = new Spring(0.5, { ...FINE, stiffness: 0.1, damping: 0.75 });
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
		return { x: left, y: 18, w: width - left - 28, h: Math.max(0, heights[i] - 36) };
	}

	function words(tool: Tool, i: number, room: Box): { words: Word[]; track: number } {
		const k = act.current[i];
		const low = stacked ? room.h * 0.6 : rest - 36;
		const h = stacked ? mix(low, room.h, k) : room.h;
		const y = room.y + room.h - h;
		const own = low * 2.9;
		const right = room.x + room.w;
		const grow = (x: number, w: number): Word => ({ x: mix(x, room.x, k), y, w: mix(w, room.w, k), h, roll: 0 });
		if (tool === 'merge') {
			const each = low * 2.05;
			return { words: [grow(right - each * 2 - low * 0.42, each), grow(right - each, each)], track: 0 };
		}
		if (tool === 'split') {
			const gap = (stacked ? 22 : 52) * k;
			const word = grow(right - own, own);
			const w = Math.max(0, word.w - gap);
			const cut = cleanCut(clamp(aim.current, 0.14, 0.86) * w, 'PDF', w, h);
			const pieces = [
				{ from: 0, to: cut, shift: 0, rise: k, fade: 1 },
				{ from: cut, to: w, shift: gap, rise: -k, fade: 1 }
			];
			return { words: [{ ...word, w, pieces }], track: 0 };
		}
		if (tool === 'compress') {
			const loose = low * 3.7;
			const w = mix(loose, room.w * mix(0.32, 1, clamp(aim.current)), k);
			return { words: [{ x: mix(right - loose, room.x, k), y, w, h, roll: 0 }], track: clamp(k) };
		}
		return { words: [{ ...grow(right - own, own), roll: clamp(k, 0, 1.02) }], track: 0 };
	}

	function point(event: PointerEvent, i: number) {
		if (event.pointerType !== 'mouse') return;
		playing = false;
		hot = i;
		const room = area(i);
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		follow(aim, (event.clientX - box.left - room.x) / room.w);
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
		const swing: Record<number, [number, number]> = { 1: [0.34, 0.66], 2: [0.95, 0.12] };
		let beat = 0;
		const timer = setInterval(() => {
			if (!playing || document.hidden || still() || dropping) return;
			beat += 1;
			const path = swing[hot];
			if (beat % 2) follow(aim, path ? path[1] : 0.5);
			else {
				hot = (hot + 1) % 4;
				follow(aim, swing[hot]?.[0] ?? 0.5);
			}
		}, 1300);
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
				{@const room = area(i)}
				{@const scene = words(tool.id, i, room)}
				{#if scene.track}<span class="track" style:left="{room.x}px" style:top="{room.y}px" style:width="{room.w}px" style:height="{room.h}px" style:opacity={scene.track * 0.14}></span>{/if}
				{#each scene.words as word, n (n)}
					<span class="word" style:transform="translate({word.x}px, {word.y}px)">
						<Letters width={word.w} height={word.h} into={tool.id === 'convert' ? 'DOC' : ''} roll={word.roll} pieces={word.pieces} rise={stacked ? 4 : 9} />
					</span>
				{/each}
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
		top: 0;
		left: 0;
	}
	.track {
		background: var(--black);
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
