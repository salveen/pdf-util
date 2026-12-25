<script lang="ts">
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { desk } from '$lib/desk.svelte';
	import { nudge } from '$lib/motion';
	import { tileWidth } from '$lib/tiles';
	import Icon from './Icon.svelte';
	import More from './More.svelte';
	import SaveButton from './SaveButton.svelte';
	import Sheet from './Sheet.svelte';
	import Step from './Step.svelte';

	let { save }: { save: () => void } = $props();

	const wide = $derived(innerWidth.current ?? 1280);
	const small = $derived(wide < 620);
	const between = $derived(small ? 46 : 64);
	const count = $derived(desk.doc?.pages ?? 0);
	const several = $derived(desk.parts.length > 1);
	const ratio = $derived(desk.doc?.pictures[0]?.ratio ?? 0.707);
	const tile = $derived.by(() => {
		const width = wide - (small ? 32 : 72) - between * 1.5;
		const height = (innerHeight.current ?? 800) - (small ? 340 : 440);
		const least = small ? Math.floor(width / 2 - between / 2) : 98;
		return tileWidth(count, ratio, { width, height, gap: between, rowGap: 20, caption: 84, least, most: 230 });
	});
	const tall = $derived(Math.round(tile / ratio));
	const partOf = $derived.by(() => {
		const partOf: number[] = [];
		for (const [i, part] of desk.parts.entries()) {
			for (let page = part.from; page <= part.to; page++) partOf.push(i + 1);
		}
		return partOf;
	});

	let grid = $state<HTMLElement>();
	let every = $state(2);

	function change(by: number) {
		every = Math.max(1, every + by);
		desk.cutEvery(every);
	}
</script>

<Step title="Where do you want to cut?">
	<div class="grid" class:several bind:this={grid} style:--tile="{tile}px" style:--tall="{tall}px" style:--between="{between}px">
		{#each { length: count }, i (i)}
			{@const page = i + 1}
			{@const cut = desk.cuts.includes(page)}
			<div class="cell" class:first={partOf[i] !== partOf[i - 1]} class:last={partOf[i] !== partOf[i + 1]}>
				<p>{#if several && partOf[i] !== partOf[i - 1]}PDF {partOf[i]}{/if}</p>
				<span class="paper"><Sheet picture={desk.doc?.pictures[i]} width={tile} height={tall} /></span>
				<b>{page}</b>
				{#if page < count}
					<button aria-pressed={cut} aria-label="Cut after page {page}" onclick={() => desk.cutAfter(page)}><i><Icon name="cut" /></i></button>
				{/if}
			</div>
		{/each}
	</div>

	{#snippet action()}<SaveButton label="Save {desk.parts.length} PDFs" first="Press the scissors" hint={() => nudge(grid)} {save} />{/snippet}
	{#snippet quiet()}
		{#if desk.cuts.length < count - 1}<button class="plain" onclick={() => desk.cutEvery(1)}>Cut after every page</button>{/if}
		<More>
			<div class="every">
				Cut every
				<button aria-label="Fewer pages" disabled={every < 2} onclick={() => change(-1)}>&minus;</button>
				<output>{every}</output>
				<button aria-label="More pages" onclick={() => change(1)}>+</button>
				{every === 1 ? 'page' : 'pages'}
			</div>
		</More>
	{/snippet}
</Step>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, calc(var(--tile) + var(--between)));
		row-gap: 20px;
		justify-content: center;
		padding-left: calc(var(--between) / 2);
	}
	.cell {
		position: relative;
		display: grid;
		grid-template-rows: 34px var(--tall) auto;
		width: var(--tile);
		row-gap: 10px;
		justify-items: center;
	}
	p {
		justify-self: start;
		font-family: var(--display);
		font-size: 25px;
		font-weight: 800;
		line-height: 1;
		white-space: nowrap;
	}
	.several .cell::before {
		position: absolute;
		top: 30px;
		right: calc(var(--between) * -1);
		left: 0;
		height: 7px;
		background: var(--black);
		content: '';
	}
	.several .last::before {
		right: 0;
	}
	.paper {
		display: grid;
		place-items: center;
	}
	b {
		font-family: var(--display);
		font-size: 22px;
		font-weight: 700;
		line-height: 1.1;
	}
	.cell > button {
		position: absolute;
		top: 44px;
		left: 100%;
		display: grid;
		width: var(--between);
		height: var(--tall);
		place-items: center;
	}
	.cell > button::before {
		position: absolute;
		inset: 0 auto 0 calc(50% - 2px);
		border-left: 4px dashed currentColor;
		content: '';
	}
	i {
		position: relative;
		display: grid;
		width: 52px;
		height: 52px;
		background: var(--paper);
		place-items: center;
	}
	i :global(svg) {
		width: 34px;
		rotate: -90deg;
	}
	.cell > button[aria-pressed='true'] i {
		background: var(--black);
		color: var(--paper);
	}
	@media (hover: hover) {
		.cell > button:hover i {
			background: var(--black);
			color: var(--paper);
		}
	}
	.cell > button[aria-pressed='true']::before {
		inset: 0 auto 0 calc(50% - 5px);
		border-left: 10px solid var(--black);
	}
	.every {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.every button {
		width: 56px;
		height: 56px;
		border: 4px solid currentColor;
		font-family: var(--display);
		font-size: 28px;
		font-weight: 800;
		line-height: 1;
	}
	.every button:disabled {
		opacity: 0.35;
	}
	output {
		min-width: 42px;
		font-family: var(--display);
		font-size: 32px;
		font-weight: 800;
		text-align: center;
	}
	@media (max-width: 619px) {
		i {
			width: 44px;
			height: 44px;
		}
		i :global(svg) {
			width: 28px;
		}
	}
</style>
