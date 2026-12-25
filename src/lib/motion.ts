import type { Spring } from 'svelte/motion';

export const FINE = { stiffness: 0.12, damping: 0.62, precision: 0.0008 };

export function still(): boolean {
	return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Moves a spring to a value, or puts it there at once for people who asked for less motion. */
export function follow<T>(spring: Spring<T>, value: T, instant = false): void {
	void spring.set(value, { instant: instant || still() });
}

/** A small hop that points at where to go next. */
export function nudge(element: HTMLElement | undefined): void {
	if (!element || still()) return;
	element.animate([{ transform: 'none' }, { transform: 'translateY(-16px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' });
}

export function clamp(value: number, low = 0, high = 1): number {
	return Math.min(high, Math.max(low, value));
}

export function mix(from: number, to: number, part: number): number {
	return from + (to - from) * part;
}
