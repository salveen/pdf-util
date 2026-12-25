<script lang="ts">
	import { LEVELS, desk } from '$lib/desk.svelte';
	import type { Level } from '$lib/compress';
	import { sizePair } from '$lib/sizes';
	import Act from './Act.svelte';
	import Choices from './Choices.svelte';
	import More from './More.svelte';
	import PickFiles from './PickFiles.svelte';
	import Problem from './Problem.svelte';
	import SaveButton from './SaveButton.svelte';
	import Step from './Step.svelte';

	type Props = { start: (files: File[]) => void; add: (files: File[]) => void; save: () => void };
	let { start, add, save }: Props = $props();

	const SHARPER: Partial<Record<Level, Level>> = { EXTREME: 'HIGH', HIGH: 'MEDIUM' };
	let asked = $state(false);

	const count = $derived(desk.docs.length);
	const size = $derived(sizePair(desk.sizes.now, desk.sizes.was));
	const level = $derived(LEVELS.find((level) => level.id === desk.level)!);
	const sharper = $derived(SHARPER[desk.level]);
	const small = $derived(!desk.busy && !desk.worth && !asked);
	const title = $derived.by(() => {
		if (desk.busy) return count > 1 ? `Making them smaller, ${desk.progress + 1} of ${count}` : 'Making it smaller';
		if (small) return count > 1 ? 'These PDFs are already small' : 'This PDF is already small';
		if (!desk.worth) return `It stays at ${size.now}`;
		return `Now ${size.now} instead of ${size.was}`;
	});

	const label = $derived.by(() => {
		if (count > 1) return `Save ${desk.good.length} PDFs`;
		return desk.worth ? 'Save smaller PDF' : 'Save this copy';
	});

	function pick(level: Level) {
		asked = true;
		void desk.make(level);
	}
</script>

{#if desk.problem}
	<Problem {start} />
{:else}
	<Step {title}>
		<Act />
		<p>{count > 1 ? `${count} PDFs` : desk.doc?.name}</p>

		{#snippet action()}
			{#if small}
				<PickFiles onpick={start} class="go">Choose another PDF</PickFiles>
			{:else}
				<SaveButton {label} {save} />
			{/if}
		{/snippet}
		{#snippet quiet()}
			{#if !desk.busy}
				{#if !small}
					{#if sharper}<p>{level.does}</p>{/if}
					<div>
						{#if desk.smallest}<p>It does not get any smaller.</p>
						{:else}<button class="plain" onclick={() => desk.make('smaller')}>Make it even smaller</button>{/if}
						{#if sharper}<button class="plain" onclick={() => sharper && pick(sharper)}>Sharper pictures</button>{/if}
					</div>
				{/if}
				<More>
					<Choices legend="How small?" options={LEVELS} value={desk.level} onpick={pick} />
					<PickFiles onpick={add} class="outline">Add another PDF</PickFiles>
				</More>
			{/if}
		{/snippet}
	</Step>
{/if}

<style>
	p {
		overflow-wrap: anywhere;
	}
	div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 8px;
		align-items: center;
		justify-content: center;
	}
</style>
