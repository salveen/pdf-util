/** Where the browser puts a finished download, in words a visitor can follow. */
export function downloadPlace(): string {
	const { userAgent, platform, maxTouchPoints } = navigator;
	const apple = /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
	return apple ? 'in the Files app, under Downloads' : 'in your Downloads';
}
