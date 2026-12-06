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

	it('uses white text across all tier badges, headers, jump pills, and timeline tier chips', () => {
		const appCss = readSource('src/app.css');
		const tierListCss = readSource('src/lib/views/TierListView.css');
		const timelineCss = readSource('src/lib/views/TimelineView.css');
		const tierBBadge = appCss.match(/\.tier-badge\.tier-b\s*\{([^}]*)\}/)?.[1] ?? '';
		const tierBHeader = appCss.match(/\.tier-header\.tier-b\s*\{([^}]*)\}/)?.[1] ?? '';

		expect(tierBBadge).toMatch(/color:\s*(white|#fff(?:fff)?)/i);
		expect(tierBHeader).not.toMatch(/color:\s*#1c1917/i);
		expect(tierListCss).not.toMatch(/color:\s*#1c1917/i);
		expect(timelineCss).not.toMatch(/color:\s*#1c1917/i);
	});

	it('renders a quick-jump tier bar in TierListView and aligns mobile modal metadata on one row', () => {
		const tierTsx = readSource('src/lib/views/TierListView.tsx');
		const metaTsx = readSource('src/lib/components/detail-modal/ModalMetadata.tsx');
		const headerTsx = readSource('src/lib/components/detail-modal/ModalHeader.tsx');

		expect(tierTsx).toContain('tier-jump-bar');
		expect(metaTsx).toContain('grid-cols-[1.35fr_0.75fr_1fr]');
		expect(headerTsx).not.toContain('text-center');
	});

	it('themes LoginModal, DeleteConfirmModal, and GameEditorModal with CSS variables instead of hardcoded dark hexes', () => {
		const loginCss = readSource('src/lib/components/LoginModal.css');
		const deleteCss = readSource('src/lib/components/DeleteConfirmModal.css');
		const editorCss = readSource('src/lib/components/GameEditorModal.css');

		for (const css of [loginCss, deleteCss, editorCss]) {
			expect(css).not.toContain('#020817');
			expect(css).toContain('var(--color-surface-solid)');
		}
		expect(loginCss).toContain('var(--color-accent-solid)');
		expect(editorCss).toContain('var(--color-accent-solid)');
	});

	it('layers the Timeline world above the horizontal axis line so month labels are never struck through', () => {
		const timelineCss = readSource('src/lib/views/TimelineView.css');
		const world = timelineCss.match(/\.timeline-world\s*\{([^}]*)\}/)?.[1] ?? '';
		const axis = timelineCss.match(/\.timeline-axis\s*\{([^}]*)\}/)?.[1] ?? '';

		const worldZ = Number(world.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
		const axisZ = Number(axis.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
		expect(worldZ).toBeGreaterThan(axisZ);
	});

	it('lays out mobile sort options in a symmetrical 2-column grid', () => {
		const filterSectionCss = readSource('src/lib/components/mobile-filters/FilterSection.css');

		expect(filterSectionCss).toMatch(
			/\.mobile-sort-options\s+\.ratings-sort\s*\{[^}]*grid-template-columns:\s*repeat\(2/
		);
	});
});
