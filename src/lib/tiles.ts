export type Room = { width: number; height: number; gap: number; rowGap: number; caption: number; least: number; most: number };

/** The widest tile that lets every tile be seen at once, or the smallest allowed one when there are too many. */
export function tileWidth(count: number, ratio: number, room: Room): number {
	let best = 0;
	for (let columns = 1; columns <= count; columns++) {
		const rows = Math.ceil(count / columns);
		const across = (room.width - room.gap * (columns - 1)) / columns;
		const down = ((room.height - room.rowGap * (rows - 1)) / rows - room.caption) * ratio;
		best = Math.max(best, Math.min(across, down));
	}
	return Math.floor(Math.min(Math.max(best, room.least), room.most, room.width));
}
