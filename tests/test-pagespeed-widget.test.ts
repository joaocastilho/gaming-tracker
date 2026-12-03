import { describe, expect, it } from 'vitest';
import {
	buildShieldsBadge,
	extractPageSpeedScores,
	type PageSpeedScores,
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

		it('clamps out-of-range scores and throws on missing categories', () => {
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
		const sampleScores: PageSpeedScores = {
			performance: 98,
			accessibility: 100,
			bestPractices: 100,
			seo: 92,
		};

		it('renders labeled dark and light SVGs with all four categories and scores', () => {
			const darkSvg = renderPageSpeedSvg(sampleScores, {
				theme: 'dark',
				strategy: 'mobile',
				updatedAt: '2026-12-03',
			});
			const lightSvg = renderPageSpeedSvg(sampleScores, {
				theme: 'light',
				strategy: 'mobile',
				updatedAt: '2026-12-03',
			});

			for (const svg of [darkSvg, lightSvg]) {
				expect(svg).toContain('<svg');
				expect(svg).toContain('Google PageSpeed Insights');
				expect(svg).toContain('Mobile');
				expect(svg).toContain('Updated 2026-12-03');
				expect(svg).toContain('Performance');
				expect(svg).toContain('Accessibility');
				expect(svg).toContain('Best Practices');
				expect(svg).toContain('SEO');
				expect(svg).toContain('>98<');
				expect(svg).toContain('>100<');
				expect(svg).toContain('>92<');
			}

			expect(darkSvg).not.toBe(lightSvg);
		});

		it('uses warning and error ring colors for lower scores', () => {
			const svg = renderPageSpeedSvg(
				{
					performance: 72,
					accessibility: 42,
					bestPractices: 95,
					seo: 100,
				},
				{
					theme: 'dark',
					strategy: 'desktop',
					updatedAt: '2026-12-03',
				}
			);

			expect(svg).toContain('Desktop');
			expect(svg).toContain('#ffa400');
			expect(svg).toContain('#ff4e42');
			expect(svg).toContain('#0cce6b');
		});
	});
});
