<script lang="ts">
	import { desk } from '$lib/desk.svelte';
	import Icon from './Icon.svelte';
</script>

{#if desk.notes.length}
	<div class="notes" role="alert">
		<div>{#each desk.notes as note (note)}<p>{note}</p>{/each}</div>
		<button aria-label="Close" onclick={() => (desk.notes = [])}><Icon name="close" /></button>
	</div>
{/if}

<style>
	.notes {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		justify-content: space-between;
		max-width: 820px;
		margin-top: 26px;
		padding: 16px 8px 16px 22px;
		background: #fff;
		text-align: left;
	}
	p {
		overflow-wrap: anywhere;
	}
	p + p {
		margin-top: 10px;
	}
	button {
		display: grid;
		flex: none;
		width: 48px;
		height: 48px;
		margin: -10px 0;
		place-items: center;
	}
	button :global(svg) {
		width: 26px;
	}
</style>
