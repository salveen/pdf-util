<script lang="ts" generics="Id extends string">
	type Option = { id: Id; name: string; does?: string };
	type Props = { legend: string; options: Option[]; value: Id; disabled?: boolean; onpick: (id: Id) => void };
	let { legend, options, value, disabled = false, onpick }: Props = $props();
	const group = $props.id();
</script>

<fieldset {disabled}>
	<legend>{legend}</legend>
	{#each options as { id, name, does } (id)}
		<label>
			<input type="radio" name={group} checked={value === id} onchange={() => onpick(id)} />
			<span>{name}{#if does}<small>{does}</small>{/if}</span>
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		border: 0;
	}
	label {
		display: grid;
		grid-template-columns: 30px 1fr;
		gap: 14px;
		align-items: center;
		min-height: 58px;
		padding: 6px 0;
	}
	input {
		width: 30px;
		height: 30px;
		border: 4px solid currentColor;
	}
	input:checked {
		background: currentColor;
		box-shadow: inset 0 0 0 4px var(--paper);
	}
	small {
		display: block;
		font-size: inherit;
		font-weight: 500;
	}
</style>
