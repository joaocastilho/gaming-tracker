import { cleanup, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';
import GameCardHeader, {
	computeSubtitleFontSize,
	computeTitleFontSize,
} from '#lib/components/game-card/GameCardHeader.js';
import { createCompletedGame } from './helpers/factories.js';

function parseClampMaxRem(value: string): number {
	const match = value.match(/clamp\([^,]+,\s*[^,]+,\s*([\d.]+)rem\)/);
	return match ? Number(match[1]) : Number.NaN;
}

function parseClampCqi(value: string): number {
	const match = value.match(/clamp\([^,]+,\s*([\d.]+)cqi,\s*[^)]+\)/);
	return match ? Number(match[1]) : Number.NaN;
}

describe('GameCardHeader responsive typography', () => {
	afterEach(() => {
		cleanup();
	});

	it('gives short titles a larger display size and smoothly decreases as title length grows', () => {
		const lengths = [8, 14, 18, 22, 26, 32, 40];
		const maxRems = lengths.map((len) => parseClampMaxRem(computeTitleFontSize(len)));
		const cqis = lengths.map((len) => parseClampCqi(computeTitleFontSize(len)));

		expect(maxRems[0]).toBeGreaterThanOrEqual(1.6);
		expect(maxRems[maxRems.length - 1]).toBeGreaterThanOrEqual(0.98);

		for (let i = 1; i < maxRems.length; i++) {
			expect(maxRems[i]).toBeLessThanOrEqual(maxRems[i - 1]);
			expect(cqis[i]).toBeLessThanOrEqual(cqis[i - 1]);
		}

		// Smooth progression: intermediate lengths should differ rather than collapsing into a single coarse step
		expect(maxRems[2]).toBeLessThan(maxRems[1]);
		expect(maxRems[3]).toBeLessThan(maxRems[2]);
		expect(maxRems[4]).toBeLessThan(maxRems[3]);
	});

	it('increases subtitle font size and scales smoothly for longer subtitles', () => {
		const shortSub = parseClampMaxRem(computeSubtitleFontSize(10));
		const longSub = parseClampMaxRem(computeSubtitleFontSize(34));

		expect(shortSub).toBeGreaterThanOrEqual(0.98);
		expect(longSub).toBeLessThan(shortSub);
		expect(longSub).toBeGreaterThanOrEqual(0.85);
	});

	it('applies computed title and subtitle CSS variables on rendered GameCardHeader', () => {
		const game = createCompletedGame({
			title: 'Hades (Director Cut)',
			mainTitle: 'Hades',
			subtitle: 'Director Cut',
		});

		render(() => <GameCardHeader game={game} />);
		flush();

		const heading = screen.getByText('Hades');
		const subtitle = screen.getByText('Director Cut');

		expect(heading.style.getPropertyValue('--title-font-size')).toBe(computeTitleFontSize(5));
		expect(subtitle.style.getPropertyValue('--subtitle-font-size')).toBe(computeSubtitleFontSize(12));
	});
});
