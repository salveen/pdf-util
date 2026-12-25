<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { desk } from '$lib/desk.svelte';
	import Notes from './Notes.svelte';

	type Props = { title: string; large?: boolean; children?: Snippet; action?: Snippet; quiet?: Snippet };
	let { title, large = false, children, action, quiet }: Props = $props();
	let heading = $state<HTMLElement>();

	onMount(() => heading?.focus({ preventScroll: true }));
</script>

<main class:large={large && !desk.notes.length}>
	<h1 bind:this={heading} tabindex="-1" aria-live="polite">{title}</h1>
	<Notes />
	{#if children}<div class="body">{@render children()}</div>{/if}
	{#if action}<div class="act">{@render action()}</div>{/if}
	{#if quiet}<div class="quiet">{@render quiet()}</div>{/if}
</main>

<style>
	main {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		width: 100%;
		padding: 0 var(--side) 26px;
		text-align: center;
	}
	main::before,
	main::after {
		content: '';
		flex: 2 0 0;
	}
	main::after {
		flex-grow: 3;
	}
	h1 {
		font-family: var(--display);
		font-size: clamp(38px, 5.6vw, 84px);
		font-weight: 850;
		line-height: 0.98;
		letter-spacing: -0.022em;
		text-wrap: balance;
		animation: rise 0.45s cubic-bezier(0.2, 0.9, 0.3, 1) both;
	}
	h1:focus {
		outline: 0;
	}
	.large h1 {
		max-width: 13ch;
		font-size: clamp(50px, 9vw, 138px);
		line-height: 0.92;
		letter-spacing: -0.03em;
	}
	.body {
		width: 100%;
		margin-top: clamp(20px, 4vh, 38px);
		animation: rise 0.45s 0.06s cubic-bezier(0.2, 0.9, 0.3, 1) both;
	}
	.act {
		position: sticky;
		bottom: 0;
		z-index: 4;
		display: grid;
		width: 100%;
		justify-items: center;
		padding: clamp(20px, 4vh, 38px) 0 max(14px, env(safe-area-inset-bottom));
		background: linear-gradient(to top, var(--paper) 78%, transparent);
		animation: pop 0.5s 0.16s cubic-bezier(0.2, 1.3, 0.4, 1) both;
	}
	.large .act {
		padding-top: clamp(28px, 5.6vh, 54px);
	}
	.quiet {
		display: grid;
		width: 100%;
		justify-items: center;
		gap: 2px;
		animation: rise 0.45s 0.24s both;
	}
	@media (max-height: 560px) {
		.large h1 {
			max-width: none;
			font-size: clamp(34px, 5.6vw, 60px);
			line-height: 1;
		}
		.large .act {
			padding-top: 20px;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.94);
		}
	}
</style>
