<script lang="ts" module>
	const PATHS = {
		back: 'M20 12H5m7-7l-7 7 7 7',
		plus: 'M12 4v16M4 12h16',
		save: 'M12 3v13m-6-6l6 6 6-6M4 21h16',
		close: 'M6 6l12 12M18 6L6 18',
		swap: 'M4 8h15m-4-4l4 4-4 4M20 16H5m4-4l-4 4 4 4',
		tick: 'M4 13l5 5L20 7',
		cut: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12'
	};
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name }: { name: IconName } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
