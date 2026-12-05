import { describe, expect, it } from 'vitest';
import {
	extractPageSpeedScores,
	formatUpdatedTimestamp,
	medianPageSpeedScores,
	type PageSpeedReport,
	renderPageSpeedSvg,
} from '../scripts/update-pagespeed';

describe('PageSpeed widget generator', () => {
	describe('extractPageSpeedScores', () => {
		it('extracts and rounds Lighthouse category scores from PSI API response', () => {
			const payload = {
				lighthouseResult: {
					categories: {
						performance: { score: 0.986 },
						accessibility: { score: 1 },
						'best-practices': { score: 0.96 },
						seo: { score: 0.914 },
					},
				},
			};

			expect(extractPageSpeedScores(payload)).toEqual({
				performance: 99,
				accessibility: 100,
				bestPractices: 96,
				seo: 91,
			});
		});

		it('throws on missing lighthouseResult or categories', () => {
			expect(() => extractPageSpeedScores({})).toThrow(/lighthouseResult/i);
			expect(() =>
				extractPageSpeedScores({
					lighthouseResult: {
						categories: {
							performance: { score: 0.9 },
						},
					},
				})
			).toThrow(/accessibility/i);
		});
	});

	describe('medianPageSpeedScores', () => {
		it('computes the per-category median across odd sample counts, filtering single-run outliers', () => {
			expect(
				medianPageSpeedScores([
					{ performance: 82, accessibility: 100, bestPractices: 100, seo: 100 },
					{ performance: 100, accessibility: 100, bestPractices: 96, seo: 100 },
					{ performance: 99, accessibility: 95, bestPractices: 100, seo: 100 },
				])
			).toEqual({
				performance: 99,
				accessibility: 100,
				bestPractices: 100,
				seo: 100,
			});
		});

		it('averages and rounds the two middle values for even sample counts', () => {
			expect(
				medianPageSpeedScores([
					{ performance: 90, accessibility: 100, bestPractices: 96, seo: 100 },
					{ performance: 99, accessibility: 100, bestPractices: 100, seo: 100 },
				])
			).toEqual({
				performance: 95,
				accessibility: 100,
				bestPractices: 98,
				seo: 100,
			});
		});

		it('throws when given an empty sample list', () => {
			expect(() => medianPageSpeedScores([])).toThrow(/at least one/i);
		});
	});

	describe('renderPageSpeedSvg', () => {
		const sampleReport: PageSpeedReport = {
			mobile: {
				performance: 95,
				accessibility: 100,
				bestPractices: 100,
				seo: 100,
			},
			desktop: {
				performance: 100,
				accessibility: 100,
				bestPractices: 100,
				seo: 100,
			},
		};

		it('formats timestamps with date, hours, minutes, and UTC', () => {
			expect(formatUpdatedTimestamp(new Date('2026-12-03T20:25:42Z'))).toBe('2026-12-03 20:25 UTC');
		});

		it('renders boxless dark and light pill-row SVGs with a visible updated date and time', () => {
			const darkSvg = renderPageSpeedSvg(sampleReport, {
				theme: 'dark',
				updatedAt: '2026-12-03 20:25 UTC',
			});
			const lightSvg = renderPageSpeedSvg(sampleReport, {
				theme: 'light',
				updatedAt: '2026-12-03 20:25 UTC',
			});

			for (const svg of [darkSvg, lightSvg]) {
				expect(svg).toContain('<svg');
				expect(svg).toContain('Mobile');
				expect(svg).toContain('Desktop');
				expect(svg).toContain('Performance');
				expect(svg).toContain('Accessibility');
				expect(svg).toContain('Best Practices');
				expect(svg).toContain('SEO');
				expect(svg).toContain('>95<');
				expect(svg).toContain('>100<');
				expect(svg).toContain('>Updated 2026-12-03 20:25 UTC<');
			}

			expect(darkSvg).not.toBe(lightSvg);
		});

		it('uses warning and error indicator colors for lower scores', () => {
			const svg = renderPageSpeedSvg(
				{
					mobile: {
						performance: 72,
						accessibility: 42,
						bestPractices: 95,
						seo: 100,
					},
					desktop: {
						performance: 99,
						accessibility: 100,
						bestPractices: 100,
						seo: 100,
					},
				},
				{
					theme: 'dark',
					updatedAt: '2026-12-03',
				}
			);

			expect(svg).toContain('#ffa400');
			expect(svg).toContain('#ff4e42');
			expect(svg).toContain('#0cce6b');
		});
	});
});
