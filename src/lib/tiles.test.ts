import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tileWidth, type Room } from './tiles';

const ROOM: Room = { width: 1200, height: 400, gap: 24, rowGap: 22, caption: 46, least: 130, most: 260 };
const RATIO = 0.707;

function heightOf(count: number, tile: number): number {
	const columns = Math.floor((ROOM.width + ROOM.gap) / (tile + ROOM.gap));
	const rows = Math.ceil(count / columns);
	return rows * (tile / RATIO + ROOM.caption) + (rows - 1) * ROOM.rowGap;
}

test('a few tiles are large but never larger than allowed', () => {
	assert.equal(tileWidth(2, RATIO, { ...ROOM, height: 900 }), ROOM.most);
	assert.ok(tileWidth(3, RATIO, ROOM) > 240);
});

test('all tiles fit on the screen while they can stay large enough', () => {
	for (const count of [1, 2, 3, 5, 6, 7, 12]) {
		const tile = tileWidth(count, RATIO, ROOM);
		if (tile > ROOM.least) assert.ok(heightOf(count, tile) <= ROOM.height + 1, `${count} tiles at ${tile}`);
	}
});

test('many tiles stop shrinking, and a tile is never wider than the screen', () => {
	assert.equal(tileWidth(60, RATIO, ROOM), ROOM.least);
	assert.equal(tileWidth(4, RATIO, { ...ROOM, width: 100 }), 100);
});
