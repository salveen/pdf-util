<script lang="ts">
	import { onMount } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { innerHeight } from 'svelte/reactivity/window';
	import { desk } from '$lib/desk.svelte';
	import { wordLimits } from '$lib/letters/shape';
	import { clamp, follow, mix, still } from '$lib/motion';
	import Letters from './Letters.svelte';

	type Word = { x: number; y: number; w: number; h: number };

	const SPRING = { stiffness: 0.07, damping: 0.6, precision: 0.0008 };
	const NORMAL = 2.75;
	const TIGHT = wordLimits('PDF')[0] * 0.8;
	const BETWEEN = 0.42;
	const MOST_WORDS = 12;
	const part = new Spring(0, SPRING);
	const size = new Spring(1, SPRING);
	const roll = new Spring(0, SPRING);
	let width = $state(0);
	let clock = $state(0);

	const joining = $derived(desk.tool === 'merge');
	const cutting = $derived(desk.tool === 'split' && desk.way === 'cut');
	const height = $derived(Math.min(clamp((innerHeight.current ?? 800) * 0.28, 84, 330), width / NORMAL));

	const words = $derived.by<Word[]>(() => {
		const w = height * NORMAL;
		const x = (width - w) / 2;
		const whole = { x, y: 0, w, h: height };
		if (joining || cutting) {
			const count = Math.min(joining ? desk.docs.length : desk.parts.length, MOST_WORDS);
			const apart = joining ? 1 - part.current : part.current;
			const h = Math.min(height, width / (count * TIGHT + (count - 1) * BETWEEN));
			const each = Math.min(h * NORMAL, (width - h * BETWEEN * (count - 1)) / count);
			const step = each + h * BETWEEN;
			const words: Word[] = [];
			for (let i = 0; i < count; i++) {
				const left = (width - each) / 2 + (i - (count - 1) / 2) * step;
				words.push({ x: mix(x, left, apart), y: mix(0, (height - h) / 2, apart), w: mix(w, each, apart), h: mix(height, h, apart) });
			}
			return words;
		}
		if (desk.tool === 'split') {
			const share = desk.taken.length / Math.max(1, desk.doc?.pages ?? 1);
			const narrow = w * mix(1, mix(0.46, 1, share), part.current);
			return [{ ...whole, x: (width - narrow) / 2, w: narrow }];
		}
		if (desk.tool === 'compress') {
			const narrow = Math.max(w * Math.max(0, size.current), 1);
			const h = Math.min(height, narrow / TIGHT);
			return [{ x: (width - narrow) / 2, y: height - h, w: narrow, h }];
		}
		return [whole];
	});

	const shares = $derived.by(() => {
		const shares: number[] = [];
		for (let i = 0; i < 3; i++) shares.push(1 + (clock ? 0.45 * Math.sin(clock * 7.5 - i * 2.1) : 0));
		return shares;
	});

	$effect(() => {
		const { was, now } = desk.sizes;
		follow(size, was ? now / was : 1);
		follow(roll, desk.good.length ? 1 : 0);
	});
	$effect(() => {
		if (!desk.busy || still()) {
			clock = 0;
			return;
		}
		let frame = 0;
		const tick = (now: number) => {
			clock = now / 1000;
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});
	onMount(() => {
		const timer = setTimeout(() => follow(part, 1), 260);
		return () => clearTimeout(timer);
	});
</script>

<div class="act" bind:clientWidth={width} style:height="{height}px" aria-hidden="true">
	{#if desk.tool === 'compress'}
		<span class="track" style:left="{(width - height * NORMAL) / 2}px" style:width="{height * NORMAL}px"></span>
	{/if}
	{#each words as word, i (i)}
		<span class="word" style:transform="translate({word.x}px, {word.y}px)">
			<Letters
				width={word.w}
				height={word.h}
				word={desk.tool === 'convert' && desk.doc?.word ? 'DOC' : 'PDF'}
				into={desk.tool === 'convert' ? (desk.doc?.word ? 'PDF' : 'DOC') : ''}
				roll={desk.tool === 'convert' ? roll.current : 0}
				{shares}
			/>
		</span>
	{/each}
</div>

<style>
	.act {
		position: relative;
		width: 100%;
		margin-bottom: 18px;
	}
	.word,
	.track {
		position: absolute;
		top: 0;
		left: 0;
	}
	.track {
		height: 100%;
		background: var(--black);
		opacity: 0.13;
	}
</style>
