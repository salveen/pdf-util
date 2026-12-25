<script lang="ts">
	import { desk } from '$lib/desk.svelte';
	import { withEnding } from '$lib/names';
	import { downloadPlace } from '$lib/place';
	import Act from './Act.svelte';
	import Fold from './Fold.svelte';
	import OneByOne from './OneByOne.svelte';
	import Step from './Step.svelte';

	let { leave }: { leave: () => void } = $props();
	const count = $derived(desk.good.length);
</script>

<Step title="Done!">
	<Act />
	<p>
		Look for <b>{withEnding(desk.name, desk.ending)}</b> {downloadPlace()}.
		{#if count > 1}<br />Open it to get your {count} PDFs.{/if}
	</p>
	{#snippet action()}<button class="go" onclick={leave}>Do another one</button>{/snippet}
	{#snippet quiet()}
		<button class="plain" onclick={() => desk.download()}>Not there? Save it again</button>
		{#if count > 1}<Fold label="Save them one by one"><OneByOne /></Fold>{/if}
	{/snippet}
</Step>

<style>
	p {
		font-size: 1.15em;
		overflow-wrap: anywhere;
	}
</style>
