<script lang="ts">
	import { desk } from '$lib/desk.svelte';
	import { sizePair } from '$lib/sizes';
	import Icon from './Icon.svelte';
</script>

<ul>
	{#each desk.good as output (output.name)}
		{@const size = sizePair(output.size, output.was ?? 0)}
		<li>
			<button onclick={() => desk.downloadOne(output)}>
				<Icon name="save" />
				<span>{output.name}{#if output.was}<small>{size.now} instead of {size.was}</small>{/if}</span>
			</button>
		</li>
	{/each}
</ul>

<style>
	li {
		border-top: 3px solid var(--black);
	}
	button {
		display: grid;
		grid-template-columns: 30px 1fr;
		gap: 16px;
		align-items: center;
		width: 100%;
		min-height: 70px;
		padding: 8px 0;
		text-align: left;
		overflow-wrap: anywhere;
	}
	@media (hover: hover) {
		button:hover span {
			text-decoration: underline;
			text-decoration-thickness: 2px;
			text-underline-offset: 4px;
		}
	}
	small {
		display: block;
		font-size: inherit;
		font-weight: 500;
	}
</style>
