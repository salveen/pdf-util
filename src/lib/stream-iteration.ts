// WebKit ships no `ReadableStream.prototype[Symbol.asyncIterator]` — still
// missing in Safari 26 — while pdf.js reads its own streams with `for await`,
// in `getTextContent()` among other places. Without this, the first page of any
// PDF throws "undefined is not a function (near '...value of readableStream...')".
//
// The shape follows the spec's `ReadableStream.prototype.values()`, and the
// whole thing is a no-op on browsers that already have it.

export function polyfillStreamIteration(): void {
	if (typeof ReadableStream === 'undefined') return;
	const proto = ReadableStream.prototype as unknown as Record<symbol, unknown>;
	if (typeof proto[Symbol.asyncIterator] === 'function') return;

	proto[Symbol.asyncIterator] = function (this: ReadableStream) {
		const reader = this.getReader();
		return {
			async next() {
				try {
					const result = await reader.read();
					if (result.done) reader.releaseLock();
					return result;
				} catch (error) {
					reader.releaseLock();
					throw error;
				}
			},
			// Called when the loop is left early, by `break` or by a throw.
			async return(value: unknown) {
				await reader.cancel(value);
				reader.releaseLock();
				return { done: true, value };
			},
			[Symbol.asyncIterator]() {
				return this;
			}
		};
	};
}
