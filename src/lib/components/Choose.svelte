<script lang="ts">
	import { desk, toolOf } from '$lib/desk.svelte';
	import PickFiles from './PickFiles.svelte';
	import Step from './Step.svelte';

	let { start }: { start: (files: File[]) => void } = $props();
	const tool = $derived(toolOf(desk.tool));
</script>

<Step title={tool.ask} large>
	{#snippet action()}
		<PickFiles onpick={start} class={desk.opening ? 'go huge busy' : 'go huge'}>{desk.opening ? 'Opening' : tool.pick}</PickFiles>
	{/snippet}
	{#snippet quiet()}
		{#if desk.docs.length && !desk.opening}
			<a class="plain" href="#{tool.id}/{tool.next}">Continue with {desk.docs.length > 1 ? `your ${desk.docs.length} PDFs` : desk.docs[0].name}</a>
		{/if}
		{#if tool.id === 'convert'}<p>A PDF becomes a Word file. A Word file becomes a PDF.</p>{/if}
		<p><span class="wide">Or drop {tool.many ? 'them' : 'it'} here.</span> Only you can see your files.</p>
	{/snippet}
</Step>
