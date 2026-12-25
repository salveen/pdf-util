<script lang="ts">
	import type { Snippet } from 'svelte';
	import { desk, toolOf } from '$lib/desk.svelte';

	let { onpick, children, class: style = '' }: { onpick: (files: File[]) => void; children: Snippet; class?: string } = $props();
	const tool = $derived(toolOf(desk.tool));

	function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		input.value = '';
		if (files.length) onpick(files);
	}
</script>

<label class={style}>
	<input type="file" accept=".pdf,application/pdf{tool.id === 'convert' ? ',.docx' : ''}" multiple={tool.many} disabled={desk.opening} onchange={picked} />
	{@render children()}
</label>

<style>
	label {
		position: relative;
	}
	input {
		position: absolute;
		top: 0;
		left: 0;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
