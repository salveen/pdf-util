<script lang="ts">
	import { OFFLINE_MESSAGE, desk } from '$lib/desk.svelte';
	import PickFiles from './PickFiles.svelte';
	import Step from './Step.svelte';

	let { start }: { start: (files: File[]) => void } = $props();
	const offline = $derived(desk.problem === OFFLINE_MESSAGE);
</script>

<Step title="That did not work">
	<p>{desk.problem}</p>
	{#snippet action()}
		{#if offline}<button class="go" onclick={() => desk.make()}>Try again</button>
		{:else}<PickFiles onpick={start} class="go">Choose another file</PickFiles>{/if}
	{/snippet}
	{#snippet quiet()}{#if offline}<PickFiles onpick={start} class="plain">Choose another file</PickFiles>{/if}{/snippet}
</Step>

<style>
	p {
		max-width: 30em;
		margin: 0 auto;
		font-size: 1.15em;
		text-wrap: balance;
	}
</style>
