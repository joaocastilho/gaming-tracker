import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildScoreChart } from '#lib/utils/statsCharts.js';
import { createCompletedGame } from './helpers/factories';

function readSource(path: string): string {
	return readFileSync(resolve(process.cwd(), path), 'utf8');
}

describe('Design audit regression guards', () => {
	it('avoids display:contents around the modal cover image so Chromium never collapses its height', () => {
		const card = readSource('src/lib/components/detail-modal/GameDetailCard.tsx');

		expect(card).not.toMatch(/class="contents"/);
		expect(card).toContain('modal-cover-btn');
	});

	it('lays out desktop modal metadata as a balanced 3-column stat strip', () => {
		const meta = readSource('src/lib/components/detail-modal/ModalMetadata.tsx');

		expect(meta).toContain('md:grid-cols-3');
	});

	it('scopes StatsPage section-header rules so they never leak into HomePage on mobile', () => {
		const statsCss = readSource('src/pages/StatsPage.css');

		expect(statsCss).not.toMatch(/^\s*\.section-header\s*\{/m);
		expect(statsCss).toContain('.stats-page .section-header');
	});

	it('lets the mobile home masthead stats wrap instead of clipping off the right edge', () => {
		const homeCss = readSource('src/pages/HomePage.css');
		const mobileBlock = homeCss.match(/@media \(max-width: 639px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';

		expect(mobileBlock).not.toMatch(/white-space:\s*nowrap/);
		expect(mobileBlock).toMatch(/flex-wrap:\s*wrap/);
	});

	it('removes decorative eyebrow kickers on StatsPage and anchors score chart labels above bars', () => {
		const statsTsx = readSource('src/pages/StatsPage.tsx');
		const config = buildScoreChart([createCompletedGame({ score: 7 })], 'dark');

		expect(statsTsx).not.toContain('stats-eyebrow');
		expect(statsTsx).not.toContain('section-eyebrow');
		expect(config.options.plugins?.datalabels).toMatchObject({ anchor: 'end', align: 'end' });
	});

	it('keeps the Completed view switcher clean without decorative sparkles', () => {
		const layoutTsx = readSource('src/pages/Layout.tsx');

		expect(layoutTsx).not.toContain('timeline-btn-spark');
	});
});
