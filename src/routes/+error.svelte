<script lang="ts">
	import { page } from '$app/state';
	import Step from '$lib/components/Step.svelte';

	const title = $derived(page.status === 404 ? 'There is no page here' : 'Something went wrong');
</script>

<svelte:head>
	<title>{title} | pdf util</title>
</svelte:head>

<div>
	<Step {title} large>
		{#snippet action()}<a class="go huge" href="/">Open pdf util</a>{/snippet}
	</Step>
</div>

<style>
	div {
		--paper: #ffcf00;
		display: flex;
		min-height: 100dvh;
		background: var(--paper);
		color: var(--black);
	}
</style>
