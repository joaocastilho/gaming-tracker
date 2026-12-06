import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@solidjs/testing-library';
import { describe, expect, it } from 'vitest';

import { gamesStore } from '#lib/stores/games.js';
import HomePage from '../src/pages/HomePage.js';
import { createTestGame } from './helpers/factories';

function readSource(path: string): string {
	return readFileSync(resolve(process.cwd(), path), 'utf8');
}

function cssRule(source: string, selector: string): string {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return source.match(new RegExp(`^\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'))?.[1] ?? '';
}

describe('game card vertical rhythm', () => {
	it('spaces the stacked footer rows cleanly without per-row top margins', () => {
		const rule = cssRule(readSource('src/lib/components/GameCard.css'), '.game-card .card-content-bottom');
		const info = readSource('src/lib/components/game-card/GameCardInfo.css');

		expect(rule).toMatch(/display:\s*flex/);
		expect(rule).toMatch(/flex-direction:\s*column/);
		const gap = Number(rule.match(/gap:\s*clamp\(\s*(\d+)px/)?.[1]);
		expect(gap).toBeGreaterThanOrEqual(10);

		expect(cssRule(info, '.time-date-row')).not.toMatch(/margin-top/);
		expect(cssRule(info, '.ratings-and-score-wrapper')).not.toMatch(/margin-top/);
	});

	it('keeps the cover aspect ratio so extra height grows the card, not the art', () => {
		const rule = cssRule(readSource('src/lib/components/game-card/GameCardArtwork.css'), '.cover-container');

		expect(rule).toMatch(/aspect-ratio:\s*2\s*\/\s*3/);
		expect(rule).toMatch(/flex-shrink:\s*0/);
	});

	it('uses refined 10px rounded cards matching the skeleton without shrinking cover dimensions', () => {
		const cardRule = cssRule(readSource('src/lib/components/GameCard.css'), '.game-card');
		const globalCardRule = cssRule(readSource('src/app.css'), '.game-card');
		const artworkCss = readSource('src/lib/components/game-card/GameCardArtwork.css');
		const artworkWrapperRule = cssRule(artworkCss, '.cover-container .image-wrapper');
		const skeletonRule = cssRule(readSource('src/lib/components/SkeletonGrid.css'), '.skeleton-card');

		expect(cardRule).toMatch(/border-radius:\s*10px/);
		expect(cardRule).toMatch(/border:\s*(0|none)/);
		expect(globalCardRule).toMatch(/border-radius:\s*10px/);
		expect(globalCardRule).toMatch(/border:\s*(0|none)/);
		expect(artworkWrapperRule).toMatch(/border-radius:\s*10px 10px 0 0/);
		expect(skeletonRule).toMatch(/border-radius:\s*10px/);
		expect(artworkCss).not.toMatch(/\.cover-image\s*\{[^}]*transform:\s*scale/);
	});

	it('centers title/subtitle and places the year badge on the opposite side of Platform/Genre safely on mobile', () => {
		const headerRule = cssRule(
			readSource('src/lib/components/game-card/GameCardHeader.css'),
			'.game-card .title-section'
		);
		const badgesSource = readSource('src/lib/components/game-card/GameCardBadges.tsx');
		const badgesCss = readSource('src/lib/components/game-card/GameCardBadges.css');
		const badgesRule = cssRule(badgesCss, '.metadata-row');
		const yearBadgeRule = cssRule(badgesCss, '.year-badge');
		const mobileBadgesBlock = badgesCss.split('@container game-card (max-width: 240px)')[1] ?? '';

		expect(headerRule).toMatch(/align-items:\s*center/);
		expect(headerRule).toMatch(/text-align:\s*center/);
		expect(badgesSource).toContain('year-badge');
		expect(badgesRule).toMatch(/justify-content:\s*space-between/);
		expect(yearBadgeRule).toMatch(/border-radius:\s*5px/);
		expect(yearBadgeRule).toMatch(/font-variant-numeric:\s*tabular-nums/);
		expect(mobileBadgesBlock).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto/);
	});

	it('merges ratings and score into one unified footer row on desktop and stacks cleanly on narrow cards', () => {
		const infoCss = readSource('src/lib/components/game-card/GameCardInfo.css');
		const wrapperRule = cssRule(infoCss, '.ratings-and-score-wrapper');
		const containerBlock = infoCss.split('@container game-card (max-width: 240px)')[1] ?? '';

		expect(wrapperRule).toMatch(/flex-direction:\s*row/);
		expect(infoCss).toContain('@container game-card (max-width: 240px)');
		expect(infoCss).not.toContain('@container game-card (max-width: 300px)');
		expect(containerBlock).toMatch(/\.ratings-and-score-wrapper\s*\{[^}]*flex-direction:\s*column/);
	});

	it('stretches .game-info and keeps compact mobile time/date sizing to prevent collision', () => {
		const cardCss = readSource('src/lib/components/GameCard.css');
		const infoRule = cssRule(cardCss, '.game-card .game-info');
		const infoCss = readSource('src/lib/components/game-card/GameCardInfo.css');
		const chipTopRule = cssRule(infoCss, '.rating-chip-top');
		const chipSvgRule = cssRule(infoCss, '.ratings-compact .rating-item svg');
		const containerBlock = infoCss.split('@container game-card (max-width: 240px)')[1] ?? '';

		expect(infoRule).toMatch(/flex:\s*1/);
		expect(chipTopRule).toMatch(/gap:\s*6px/);
		expect(chipSvgRule).toMatch(/width:\s*16px/);
		expect(containerBlock).toMatch(/\.time-date-row\s*\{[^}]*gap:\s*\d+px/);
		expect(containerBlock).toMatch(/\.time-item,\s*\.date-item\s*\{[^}]*font-size:/);
		expect(containerBlock).toMatch(/\.time-item svg,\s*\.date-item svg\s*\{[^}]*width:\s*12px/);
	});

	it('allocates tight, balanced infoHeight in GamesView matching SkeletonGrid without clipping', () => {
		const view = readSource('src/lib/views/GamesView.tsx');
		const skeletonCss = readSource('src/lib/components/SkeletonGrid.css');
		const match = view.match(/const\s+infoHeight\s*=\s*width\s*<\s*768\s*\?\s*(\d+)\s*:\s*(\d+)/);
		const skeletonInfoRule = cssRule(skeletonCss, '.skeleton-info');
		const skeletonHeight = Number(skeletonInfoRule.match(/height:\s*(\d+)px/)?.[1]);

		expect(match).not.toBeNull();
		const mobileHeight = Number(match?.[1]);
		const desktopHeight = Number(match?.[2]);
		expect(mobileHeight).toBeGreaterThanOrEqual(216);
		expect(mobileHeight).toBeLessThanOrEqual(232);
		expect(desktopHeight).toBeGreaterThanOrEqual(202);
		expect(desktopHeight).toBeLessThanOrEqual(212);
		expect(skeletonHeight).toBe(desktopHeight);
	});
});

describe('Now Playing playtime', () => {
	it('shows the value without the Time to Beat phrase', () => {
		gamesStore.setAllGames([createTestGame({ status: 'Playing' })]);
		const { container } = render(() => <HomePage />);

		expect(container.querySelector('.np-playtime-value')).toBeTruthy();
		expect(container.querySelector('.np-playtime-label')).toBeNull();
		expect(container.textContent).not.toContain('Time to Beat');
	});
});
