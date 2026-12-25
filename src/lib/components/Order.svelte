<script lang="ts">
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { desk, plural, type Doc } from '$lib/desk.svelte';
	import { still } from '$lib/motion';
	import { tileWidth } from '$lib/tiles';
	import Icon from './Icon.svelte';
	import More from './More.svelte';
	import PickFiles from './PickFiles.svelte';
	import SaveButton from './SaveButton.svelte';
	import Sheet from './Sheet.svelte';
	import Step from './Step.svelte';

	type Held = { doc: Doc; x: number; y: number; dx: number; dy: number };
	let { add, remove, save }: { add: (files: File[]) => void; remove: (id: number) => void; save: () => void } = $props();

	const A4 = 0.707;
	const BETWEEN = 92;
	const wide = $derived(innerWidth.current ?? 1280);
	const small = $derived(wide < 620);
	const count = $derived(desk.docs.length);
	const tile = $derived.by(() => {
		if (small) return 70;
		const height = (innerHeight.current ?? 800) - 420;
		return tileWidth(count + 1, A4, { width: wide - 68 - BETWEEN, height, gap: BETWEEN, rowGap: 34, caption: 84, least: 136, most: 270 });
	});
	const tall = $derived(Math.round(tile / A4));

	/** How far the first page of a file is from the sides of its tile. */
	function inset(doc: Doc): { x: number; y: number } {
		const ratio = doc.pictures[0]?.ratio ?? A4;
		const width = Math.min(tile, tall * ratio);
		return { x: (tile - width) / 2, y: (tall - width / ratio) / 2 };
	}

	let list = $state<HTMLElement>();
	let ghost = $state<Held | null>(null);
	let pressed: Held | null = null;

	function press(event: PointerEvent, doc: Doc) {
		if (event.pointerType === 'touch' || event.button || desk.busy) return;
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		pressed = { doc, x: event.clientX, y: event.clientY, dx: event.clientX - box.left, dy: event.clientY - box.top };
	}
	function drag(event: PointerEvent) {
		if (!pressed) return;
		if (!ghost && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6) return;
		ghost = { ...pressed, x: event.clientX, y: event.clientY };
		const slot = slotAt(event.clientX, event.clientY);
		if (slot >= 0) desk.move(pressed.doc.id, slot);
	}
	function release() {
		pressed = null;
		ghost = null;
	}
	function slotAt(x: number, y: number): number {
		if (!list) return -1;
		const origin = list.getBoundingClientRect();
		const slots = list.querySelectorAll<HTMLElement>('[data-file]');
		for (let i = 0; i < slots.length; i++) {
			const left = x - origin.left - slots[i].offsetLeft;
			const top = y - origin.top - slots[i].offsetTop;
			if (left >= 0 && left < slots[i].offsetWidth && top >= 0 && top < slots[i].offsetHeight) return i;
		}
		return -1;
	}
</script>

<svelte:window onpointermove={drag} onpointerup={release} onpointercancel={release} />

<Step title={count > 1 ? 'Is this the right order?' : 'Now add the next PDF'}>
	<ul bind:this={list} style:--tile="{tile}px" style:--tall="{tall}px" style:--between="{BETWEEN}px">
		{#each desk.docs as doc, i (doc.id)}
			{@const { x, y } = inset(doc)}
			<li data-file class:held={ghost?.doc.id === doc.id} style:--x="{x}px" style:--y="{y}px" animate:flip={{ duration: still() ? 0 : 340, easing: cubicOut }}>
				{#if i}
					<button class="swap" aria-label="Swap {desk.docs[i - 1].name} and {doc.name}" onclick={() => desk.move(doc.id, i - 1)}><Icon name="swap" />Swap</button>
				{/if}
				<div class="picture" class:thick={doc.pages > 1} role="presentation" onpointerdown={(event) => press(event, doc)}>
					<Sheet picture={doc.pictures[0]} width={tile} height={tall} />
				</div>
				<p title={doc.name}><b>{i + 1}</b><span class="name">{doc.name}</span><span class="pages">{plural(doc.pages, 'page')}</span></p>
				<button class="remove" aria-label="Remove {doc.name}" onclick={() => remove(doc.id)}><Icon name="close" /></button>
			</li>
		{/each}
		{#if count > 1}
			<li><PickFiles onpick={add} class="slot"><Icon name="plus" />Add another PDF</PickFiles></li>
		{/if}
	</ul>

	{#snippet action()}
		{#if count > 1}
			<SaveButton label="Save as one PDF" {save} />
		{:else}
			<PickFiles onpick={add} class={desk.opening ? 'go busy' : 'go'}>
				{#if desk.opening}Opening{:else}<Icon name="plus" />Add another PDF{/if}
			</PickFiles>
		{/if}
	{/snippet}
	{#snippet quiet()}{#if count > 1}<More />{/if}{/snippet}
</Step>

{#if ghost}
	<div class="ghost" style:transform="translate({ghost.x - ghost.dx}px, {ghost.y - ghost.dy}px)" style:width="{tile}px" style:height="{tall}px">
		<Sheet picture={ghost.doc.pictures[0]} width={tile} height={tall} />
	</div>
{/if}

<style>
	ul {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 34px 0;
		justify-content: center;
		margin-left: calc(var(--between) * -1);
		user-select: none;
		-webkit-user-select: none;
	}
	li {
		position: relative;
		width: calc(var(--tile) + var(--between));
		padding-left: var(--between);
		text-align: left;
	}
	.picture {
		display: grid;
		height: var(--tall);
		cursor: grab;
		place-items: center;
	}
	.thick :global(.sheet) {
		box-shadow: 5px 5px 0 #ece6da, 10px 10px 0 #d9d1c1;
	}
	.held .picture {
		opacity: 0.25;
	}
	p {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: 12px;
		align-items: start;
		margin: 20px calc(var(--between) * -0.8) 0 0;
		line-height: 1.2;
	}
	b {
		grid-row: span 2;
		font-family: var(--display);
		font-size: 46px;
		font-weight: 850;
		line-height: 0.92;
	}
	.name {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
	}
	.pages {
		font-weight: 500;
	}
	.swap {
		position: absolute;
		top: calc(var(--tall) / 2);
		left: 0;
		display: grid;
		width: var(--between);
		min-height: 76px;
		padding: 8px 0;
		place-content: center;
		justify-items: center;
		translate: 5px -50%;
	}
	.swap :global(svg) {
		width: 40px;
	}
	.remove {
		position: absolute;
		top: calc(var(--y) - 16px);
		right: calc(var(--x) - 16px);
		display: grid;
		width: 48px;
		height: 48px;
		background: var(--black);
		color: var(--paper);
		place-items: center;
	}
	.remove :global(svg) {
		width: 24px;
	}
	li :global(.slot) {
		display: grid;
		height: var(--tall);
		padding: 0 12px;
		border: 4px dashed currentColor;
		place-content: center;
		justify-items: center;
		text-align: center;
		text-wrap: balance;
	}
	li :global(.slot svg) {
		width: 56px;
	}
	@media (hover: hover) {
		.swap:hover,
		li :global(.slot:hover) {
			background: var(--black);
			color: var(--paper);
		}
	}
	.ghost {
		position: fixed;
		top: 0;
		left: 0;
		z-index: 9;
		display: grid;
		cursor: grabbing;
		place-items: center;
		pointer-events: none;
	}
	@media (max-width: 619px) {
		ul {
			display: grid;
			gap: 48px;
			margin: 0;
		}
		li {
			display: grid;
			grid-template-columns: var(--tile) 1fr 48px;
			gap: 20px;
			align-items: center;
			width: auto;
			padding: 0;
		}
		p {
			margin: 0;
		}
		b {
			font-size: 40px;
		}
		.swap {
			top: -48px;
			left: 50%;
			display: flex;
			width: auto;
			min-height: 48px;
			gap: 8px;
			align-items: center;
			padding: 0 18px;
			translate: -50% 0;
		}
		.swap :global(svg) {
			width: 28px;
			rotate: 90deg;
		}
		.remove {
			position: static;
			background: none;
			color: inherit;
		}
		.remove :global(svg) {
			width: 28px;
		}
		li :global(.slot) {
			display: flex;
			grid-column: 1 / -1;
			gap: 12px;
			align-items: center;
			justify-content: center;
			height: 66px;
			margin-top: -22px;
		}
		li :global(.slot svg) {
			width: 28px;
		}
	}
</style>
