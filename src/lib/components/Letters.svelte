<script lang="ts">
	import { LETTER_GAP, letterPath, letterWidths, wordPath, type Slice } from '$lib/letters/shape';
	import { clamp, mix } from '$lib/motion';

	type Props = {
		width: number;
		height: number;
		word?: string;
		into?: string;
		roll?: number;
		shares?: number[];
		pieces?: Slice[];
		rise?: number;
	};
	let { width, height, word = 'PDF', into = '', roll = 0, shares, pieces, rise = 0 }: Props = $props();
	const id = $props.id();

	const turned = $derived(Boolean(into) && Math.abs(roll - 1) < 0.002);
	const rolling = $derived(Boolean(into) && Math.abs(roll) > 0.001 && !turned);
	const path = $derived(rolling ? '' : wordPath(turned ? into : word, width, height, shares));
	const slots = $derived.by(() => {
		if (!rolling) return [];
		const before = letterWidths(word, width, height, shares);
		const after = letterWidths(into, width, height, shares);
		const travel = height * 1.07;
		const slots: { leaving: string; coming: string }[] = [];
		let x = 0;
		for (let i = 0; i < word.length; i++) {
			const part = clamp(roll * 1.6 - i * 0.3);
			const turn = part + 1.6 * part * part * (1 - part);
			const own = mix(before[i], after[i], clamp(turn));
			slots.push({
				leaving: letterPath(word[i], x, -turn * travel, own, height),
				coming: letterPath(into[i], x, (1 - turn) * travel, own, height)
			});
			x += own + LETTER_GAP * height;
		}
		return slots;
	});
</script>

<svg class:rolling {width} {height} viewBox="0 0 {Math.max(width, 1)} {Math.max(height, 1)}" aria-hidden="true">
	{#if rolling}
		{#each slots as slot, i (i)}
			<path d={slot.leaving} /><path d={slot.coming} />
		{/each}
	{:else if pieces}
		<defs><path id="{id}-word" d={path} /></defs>
		{#each pieces as piece, i (i)}
			<clipPath id="{id}-{i}"><rect x={piece.from} y={-height} width={Math.max(0, piece.to - piece.from + (pieces[i + 1]?.shift === piece.shift ? 0.4 : 0))} height={height * 3} /></clipPath>
			<g transform="translate({piece.shift} {-piece.rise * rise})" opacity={piece.fade}>
				<use href="#{id}-word" clip-path="url(#{id}-{i})" />
			</g>
		{/each}
	{:else}
		<path d={path} />
	{/if}
</svg>

<style>
	svg {
		position: absolute;
		top: 0;
		left: 0;
		overflow: visible;
		fill: currentColor;
		pointer-events: none;
	}
	.rolling {
		clip-path: inset(-1.4% -2px);
	}
</style>
