import { describe, expect, it } from 'vitest';
import {
	buildShieldsBadge,
	extractPageSpeedScores,
	type PageSpeedReport,
	renderPageSpeedSvg,
	scoreToShieldsColor,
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

		it('extracts category scores from direct Lighthouse CLI JSON output', () => {
			const payload = {
				categories: {
					performance: { score: 0.95 },
					accessibility: { score: 0.98 },
					'best-practices': { score: 1 },
					seo: { score: 0.92 },
				},
			};

			expect(extractPageSpeedScores(payload)).toEqual({
				performance: 95,
				accessibility: 98,
				bestPractices: 100,
				seo: 92,
			});
		});

		it('throws on missing categories', () => {
			expect(() => extractPageSpeedScores({})).toThrow(/categories/i);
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

	describe('scoreToShieldsColor', () => {
		it('maps scores to official Lighthouse thresholds', () => {
			expect(scoreToShieldsColor(100)).toBe('brightgreen');
			expect(scoreToShieldsColor(90)).toBe('brightgreen');
			expect(scoreToShieldsColor(89)).toBe('orange');
			expect(scoreToShieldsColor(50)).toBe('orange');
			expect(scoreToShieldsColor(49)).toBe('red');
			expect(scoreToShieldsColor(0)).toBe('red');
		});
	});

	describe('buildShieldsBadge', () => {
		it('produces a valid Shields.io endpoint payload with explicit label and /100 value', () => {
			const badge = buildShieldsBadge('Performance', 98);
			expect(badge).toEqual({
				schemaVersion: 1,
				label: 'Performance',
				message: '98/100',
				color: 'brightgreen',
				namedLogo: 'lighthouse',
				logoColor: 'white',
			});
		});
	});

	describe('renderPageSpeedSvg', () => {
		const sampleReport: PageSpeedReport = {
			mobile: {
				performance: 94,
				accessibility: 100,
				bestPractices: 100,
				seo: 92,
			},
			desktop: {
				performance: 100,
				accessibility: 100,
				bestPractices: 100,
				seo: 92,
			},
		};

		it('renders labeled dark and light SVGs with both Mobile and Desktop rows', () => {
			const darkSvg = renderPageSpeedSvg(sampleReport, {
				theme: 'dark',
				updatedAt: '2026-12-03',
			});
			const lightSvg = renderPageSpeedSvg(sampleReport, {
				theme: 'light',
				updatedAt: '2026-12-03',
			});

			for (const svg of [darkSvg, lightSvg]) {
				expect(svg).toContain('<svg');
				expect(svg).toContain('Google PageSpeed Insights');
				expect(svg).toContain('Mobile');
				expect(svg).toContain('Desktop');
				expect(svg).toContain('Updated 2026-12-03');
				expect(svg).toContain('Performance');
				expect(svg).toContain('Accessibility');
				expect(svg).toContain('Best Practices');
				expect(svg).toContain('SEO');
				expect(svg).toContain('>94<');
				expect(svg).toContain('>100<');
				expect(svg).toContain('>92<');
			}

			expect(darkSvg).not.toBe(lightSvg);
		});

		it('uses warning and error ring colors for lower scores', () => {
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
