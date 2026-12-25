<script lang="ts">
	import type { Snippet } from 'svelte';
	import { desk } from '$lib/desk.svelte';
	import Fold from './Fold.svelte';

	let { children }: { children?: Snippet } = $props();
	const id = $props.id();
	let typing = $state<string | null>(null);
</script>

<Fold label="More options">
	{@render children?.()}
	<div class="field">
		<label for="{id}-name">Name of the new file</label>
		<input id="{id}-name" type="text" spellcheck="false" autocomplete="off" value={typing ?? desk.name} oninput={(event) => (desk.typedName = typing = event.currentTarget.value)} />
	</div>
</Fold>
