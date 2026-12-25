const KB = 1024;
const MB = KB * 1024;

/** Two file sizes in the unit of the larger one, so that the smaller file also has the smaller number. */
export function sizePair(now: number, was: number): { now: string; was: string } {
	const large = Math.max(now, was);
	const inMb = large >= MB;
	const decimals = inMb && large < 100 * MB ? 1 : 0;
	const write = (bytes: number): string => {
		const least = inMb && !decimals ? 1 : inMb ? 0.1 : 1;
		const amount = Math.max(least, bytes / (inMb ? MB : KB));
		return `${amount.toFixed(decimals)} ${inMb ? 'MB' : 'KB'}`;
	};
	return { now: write(now), was: write(was) };
}
