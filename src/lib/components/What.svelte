<script lang="ts">
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import { desk } from '$lib/desk.svelte';
	import { clamp } from '$lib/motion';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';
	import Step from './Step.svelte';

	const small = $derived((innerWidth.current ?? 1280) < 620);
	const shown = $derived(Math.min(3, desk.doc?.pages ?? 3));
	const tall = $derived(clamp((innerHeight.current ?? 800) * (small ? 0.11 : 0.25), 76, 300));
</script>

{#snippet sheet(i: number)}<Sheet picture={desk.doc?.pictures[i]} width={tall * 0.8} height={tall} />{/snippet}

<Step title="What do you need?">
	<div class="ways">
		<a href="#split/pages">
			<span class="show">
				{#each { length: shown }, i (i)}
					<span class="sheet" class:up={i === 1}>
						{@render sheet(i)}
						{#if i === 1}<i><Icon name="tick" /></i>{/if}
					</span>
				{/each}
			</span>
			<span class="name">Some of the pages</span>
		</a>
		<a href="#split/cut">
			<span class="show">
				{#each { length: shown }, i (i)}
					<span class="sheet" class:left={i === 0} class:right={i > 0}>{@render sheet(i)}</span>
					{#if i === 0}<span class="line"><Icon name="cut" /></span>{/if}
				{/each}
			</span>
			<span class="name">Cut it into parts</span>
		</a>
	</div>
</Step>

<style>
	.ways {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: 24px;
		width: min(1400px, 100%);
		margin: 0 auto;
	}
	a {
		display: grid;
		gap: 26px;
		padding: 46px 20px 34px;
		background: var(--black);
		color: var(--paper);
		justify-items: center;
		align-content: center;
	}
	.show {
		display: flex;
		gap: 14px;
		align-items: center;
		justify-content: center;
	}
	.sheet {
		position: relative;
		opacity: 0.55;
		transition: translate 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
	}
	.up {
		opacity: 1;
		translate: 0 -16px;
	}
	.left,
	.right {
		opacity: 1;
	}
	@media (hover: hover) {
		a:hover .up {
			translate: 0 -30px;
		}
		a:hover .left {
			translate: -12px 0;
		}
		a:hover .right {
			translate: 12px 0;
		}
	}
	i {
		position: absolute;
		right: -14px;
		bottom: -14px;
		display: grid;
		width: 44px;
		height: 44px;
		background: var(--paper);
		color: var(--black);
		place-items: center;
	}
	i :global(svg) {
		width: 28px;
	}
	.line {
		position: relative;
		display: grid;
		align-self: stretch;
		width: 40px;
		place-items: center;
	}
	.line::before {
		position: absolute;
		inset: -10px auto -10px calc(50% - 2px);
		border-left: 4px dashed currentColor;
		content: '';
	}
	.line :global(svg) {
		position: relative;
		width: 40px;
		padding: 6px 0;
		background: var(--black);
		box-sizing: content-box;
		rotate: -90deg;
	}
	.name {
		font-family: var(--display);
		font-size: clamp(28px, 3.3vw, 46px);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.015em;
	}
	@media (max-width: 619px) {
		.ways {
			gap: 16px;
		}
		a {
			gap: 18px;
			padding: 32px 12px 22px;
		}
		i {
			width: 34px;
			height: 34px;
		}
	}
</style>
