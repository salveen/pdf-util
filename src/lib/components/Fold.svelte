<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, children }: { label: string; children: Snippet } = $props();
</script>

<details>
	<summary class="plain">{label}</summary>
	<div>{@render children()}</div>
</details>

<style>
	details {
		width: min(640px, 100%);
	}
	summary {
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	div {
		display: grid;
		gap: 26px;
		padding: 18px 0 30px;
		text-align: left;
	}
</style>
