<script lang="ts">
	import type { Picture } from '$lib/pages';

	let { picture, width, height }: { picture?: Picture; width: number; height: number } = $props();
	const ratio = $derived(picture?.ratio ?? 0.707);
	const wide = $derived(Math.min(width, height * ratio));
</script>

<span class="sheet" style:width="{wide}px" style:height="{wide / ratio}px">
	{#if picture}<img src={picture.url} alt="" draggable="false" loading="lazy" />{/if}
</span>

<style>
	.sheet {
		position: relative;
		display: block;
		background: #fff;
	}
	img {
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
