<script lang="ts">
	import type { PageSize, PdfLayout } from '$lib/convert';
	import { desk } from '$lib/desk.svelte';
	import Act from './Act.svelte';
	import Choices from './Choices.svelte';
	import More from './More.svelte';
	import Problem from './Problem.svelte';
	import SaveButton from './SaveButton.svelte';
	import Step from './Step.svelte';

	let { start, save }: { start: (files: File[]) => void; save: () => void } = $props();

	const LAYOUTS: { id: PdfLayout; name: string; does: string }[] = [
		{ id: 'paragraphs', name: 'Normal text', does: 'Lines are joined back into paragraphs.' },
		{ id: 'lines', name: 'Every line on its own', does: 'Better for forms and tables.' }
	];
	const PAPERS: { id: PageSize; name: string }[] = [
		{ id: 'a4', name: 'A4' },
		{ id: 'letter', name: 'US Letter' }
	];

	const word = $derived(Boolean(desk.doc?.word));
	const title = $derived.by(() => {
		if (desk.busy) return word ? 'Turning it into a PDF' : 'Turning it into Word';
		return word ? 'Your PDF is ready' : 'Your Word file is ready';
	});
</script>

{#if desk.problem}
	<Problem {start} />
{:else}
	<Step {title}>
		<Act />
		<p>{word ? 'It has the text, but not the pictures. Tables turn into plain text.' : 'It has the text, but not the pictures.'}</p>

		{#snippet action()}<SaveButton label={word ? 'Save PDF' : 'Save Word file'} {save} />{/snippet}
		{#snippet quiet()}
			{#if !desk.busy}
				<More>
					{#if word}
						<Choices legend="Paper" options={PAPERS} value={desk.pageSize} onpick={(id) => ((desk.pageSize = id), desk.make())} />
					{:else}
						<Choices legend="Text" options={LAYOUTS} value={desk.layout} onpick={(id) => ((desk.layout = id), desk.make())} />
					{/if}
				</More>
			{/if}
		{/snippet}
	</Step>
{/if}
