import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function readSource(relativePath: string): string {
	return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');
}

const CRITICAL_CSS = readSource('../src/lib/styles/critical.css');
const HOME_CSS = readSource('../src/pages/HomePage.css');

describe('Mobile homepage bottom spacing', () => {
	it('does not add duplicate mobile padding-bottom on #main-content in critical.css', () => {
		const mobileBlock = CRITICAL_CSS.match(/@media\s*\(max-width:\s*767px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';

		expect(mobileBlock).not.toMatch(/padding-bottom\s*:/);
	});

	it('keeps mobile .homepage padding-bottom sized to clear the 80px bottom nav with minimal gap', () => {
		const mobileBlock = HOME_CSS.match(/@media\s*\(max-width:\s*767px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
		const pxMatch = mobileBlock.match(/padding-bottom:\s*calc\((\d+)px/);
		const paddingPx = Number(pxMatch?.[1]);

		// Combined with main.pb-6 (24px), 64px clears the 80px fixed bottom nav with an 8px gap
		expect(paddingPx).toBeGreaterThanOrEqual(56);
		expect(paddingPx).toBeLessThanOrEqual(64);
	});
});
