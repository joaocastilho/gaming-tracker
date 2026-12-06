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

	it('layers the filter rail above the desktop search bar so open dropdowns are never clipped', () => {
		const layoutCss = readSource('src/pages/Layout.css');
		const rail = layoutCss.match(/\.filter-rail\s*\{([^}]*)\}/)?.[1] ?? '';
		const search = layoutCss.match(/\.desktop-search-row\s*\{([^}]*)\}/)?.[1] ?? '';

		const railZ = Number(rail.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
		const searchZ = Number(search.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
		expect(railZ).toBeGreaterThan(searchZ);
	});

	it('keeps Timeline inspector chips on a single line without wrapping dates or tiers', () => {
		const timelineCss = readSource('src/lib/views/TimelineView.css');
		const meta = timelineCss.match(/\.inspector-meta\s*\{([^}]*)\}/)?.[1] ?? '';
		const tier = timelineCss.match(/\.inspector-tier\s*\{([^}]*)\}/)?.[1] ?? '';

		expect(meta).toMatch(/white-space:\s*nowrap/);
		expect(tier).toMatch(/white-space:\s*nowrap/);
	});

	it('uses dark ink on gold tier-b badges for WCAG AA contrast', () => {
		const appCss = readSource('src/app.css');
		const tierB = appCss.match(/\.tier-badge\.tier-b\s*\{([^}]*)\}/)?.[1] ?? '';

		expect(tierB).toMatch(/color:\s*#1c1917/i);
	});

	it('renders a quick-jump tier bar in TierListView and aligns mobile modal metadata on one row', () => {
		const tierTsx = readSource('src/lib/views/TierListView.tsx');
		const metaTsx = readSource('src/lib/components/detail-modal/ModalMetadata.tsx');
		const headerTsx = readSource('src/lib/components/detail-modal/ModalHeader.tsx');

		expect(tierTsx).toContain('tier-jump-bar');
		expect(metaTsx).toContain('grid-cols-[1.35fr_0.75fr_1fr]');
		expect(headerTsx).not.toContain('text-center');
	});
});
