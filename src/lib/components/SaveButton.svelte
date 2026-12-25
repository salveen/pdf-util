<script lang="ts">
	import { desk } from '$lib/desk.svelte';
	import Icon from './Icon.svelte';

	type Props = { label: string; first?: string; save: () => void; hint?: () => void };
	let { label, first = '', save, hint }: Props = $props();
	const waiting = $derived(!desk.busy && !desk.opening && !desk.canSave);
</script>

<button class="go" class:busy={desk.busy || desk.opening} class:waiting aria-disabled={!desk.canSave} onclick={() => (waiting ? hint?.() : desk.canSave && save())}>
	{#if desk.opening}Opening
	{:else if desk.busy}Working
	{:else if waiting}{first}
	{:else}<Icon name="save" />{label}{/if}
</button>
