declare module '*.svelte' {
	import type { Component } from 'svelte';
	const component: Component;
	export default component;
}

// Vite's `?url` suffix resolves an asset to its bundled URL.
declare module '*?url' {
	const url: string;
	export default url;
}

declare module '*?raw' {
	const text: string;
	export default text;
}
