<script lang="ts">
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { desk, plural } from '$lib/desk.svelte';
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
	const gap = $derived(small ? 14 : 24);
	const ratio = $derived(desk.doc?.pictures[0]?.ratio ?? 0.707);
	const tile = $derived.by(() => {
		const width = wide - (small ? 36 : 72);
		const height = (innerHeight.current ?? 800) - (small ? 320 : 430);
		const least = small ? Math.floor((width - gap * 2) / 3) : 132;
		return tileWidth(desk.doc?.pages ?? 1, ratio, { width, height, gap, rowGap: 22, caption: 46, least, most: 260 });
	});
	const tall = $derived(Math.round(tile / ratio));

	const id = $props.id();
	let grid = $state<HTMLElement>();
	let typed = $state('');
	let wrong = $state('');
</script>

<Step title="Which pages do you want?">
	<div class="grid" bind:this={grid} style:--tile="{tile}px" style:--tall="{tall}px" style:--gap="{gap}px">
		{#each { length: desk.doc?.pages ?? 0 }, i (i)}
			<button aria-pressed={desk.taken.includes(i + 1)} aria-label="Page {i + 1}" onclick={() => desk.take(i + 1)}>
				<span class="paper"><Sheet picture={desk.doc?.pictures[i]} width={tile} height={tall} /><i><Icon name="tick" /></i></span>
				<b>{i + 1}</b>
			</button>
		{/each}
	</div>

	{#snippet action()}<SaveButton label="Save {plural(desk.taken.length, 'page')}" first="Press a page" hint={() => nudge(grid)} {save} />{/snippet}
	{#snippet quiet()}
		<More>
			<div class="field">
				<label for="{id}-typed">Or type the pages</label>
				<input id="{id}-typed" type="text" inputmode="numeric" autocomplete="off" placeholder="1, 3, 5-7" bind:value={typed} oninput={() => (wrong = desk.takeTyped(typed))} />
				{#if wrong}<p role="alert">{wrong}</p>{/if}
			</div>
		</More>
	{/snippet}
</Step>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, var(--tile));
		gap: 22px var(--gap);
		justify-content: center;
		padding: 8px 0;
	}
	button {
		display: grid;
		align-content: start;
		justify-items: center;
	}
	.paper {
		position: relative;
		display: grid;
		height: var(--tall);
		place-items: center;
	}
	.paper :global(.sheet) {
		transition: box-shadow 0.12s;
	}
	@media (hover: hover) {
		button[aria-pressed='false']:hover .paper :global(.sheet) {
			box-shadow: 0 0 0 4px var(--black);
		}
	}
	[aria-pressed='true'] .paper :global(.sheet) {
		box-shadow: 0 0 0 9px var(--black);
	}
	i {
		position: absolute;
		top: 50%;
		left: 50%;
		display: grid;
		width: clamp(52px, 38%, 84px);
		aspect-ratio: 1;
		background: var(--black);
		color: var(--paper);
		opacity: 0;
		place-items: center;
		scale: 0.6;
		transition: opacity 0.12s, scale 0.25s cubic-bezier(0.2, 1.5, 0.4, 1);
		translate: -50% -50%;
	}
	i :global(svg) {
		width: 62%;
	}
	[aria-pressed='true'] i {
		opacity: 1;
		scale: 1;
	}
	b {
		margin-top: 14px;
		font-family: var(--display);
		font-size: 25px;
		font-weight: 800;
		line-height: 1.2;
	}
	input::placeholder {
		color: inherit;
		opacity: 0.6;
	}
</style>
