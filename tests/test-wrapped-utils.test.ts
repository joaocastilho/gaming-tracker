import { describe, expect, it } from 'vitest';
import { computeWrappedSummary } from '#lib/utils/wrappedUtils.js';
import { createCompletedGame, createTestGame } from './helpers/factories.js';

describe('computeWrappedSummary', () => {
	it('filters strictly to Completed games finished in 2026 and sorts chronologically', () => {
		const games = [
			createCompletedGame({
				id: 'old-2025',
				title: 'Finished in 2025',
				finishedDate: '2025-12-31T00:00:00.000Z',
				playtime: '20h 0m',
			}),
			createTestGame({
				id: 'planned-2026',
				title: 'Planned Game',
				status: 'Planned',
				finishedDate: null,
			}),
			createCompletedGame({
				id: 'dec-2026',
				title: 'BioShock Infinite',
				finishedDate: '2026-12-30T00:00:00.000Z',
				playtime: '15h 30m',
				genre: 'Shooter',
				platform: 'PC',
				score: 17,
				tier: 'A - Amazing',
				ratingPresentation: 10,
				ratingStory: 8,
				ratingGameplay: 7,
				year: 2013,
			}),
			createCompletedGame({
				id: 'jan-2026',
				title: 'Ocarina of Time',
				finishedDate: '03/01/2026',
				playtime: '38h 8m',
				genre: 'Action Adventure',
				platform: 'N64',
				score: 16,
				tier: 'B - Great',
				ratingPresentation: 9,
				ratingStory: 7,
				ratingGameplay: 8,
				year: 1998,
			}),
			createCompletedGame({
				id: 'nov-2026',
				title: 'Phantom Blade Zero',
				finishedDate: '2026-11-29T00:00:00.000Z',
				playtime: '59h 52m',
				genre: 'Action',
				platform: 'PC',
				score: 16,
				tier: 'B - Great',
				ratingPresentation: 9,
				ratingStory: 8,
				ratingGameplay: 7,
				year: 2026,
			}),
			createCompletedGame({
				id: 'dec-dlc',
				title: 'Minerva Den',
				finishedDate: '2026-12-21T00:00:00.000Z',
				playtime: '4h 5m',
				genre: 'Shooter',
				platform: 'PC',
				score: 16,
				tier: 'B - Great',
				ratingPresentation: 9,
				ratingStory: 8,
				ratingGameplay: 7,
				dlc: 'Yes',
				year: 2010,
			}),
		];

		const summary = computeWrappedSummary(games, 2026);

		expect(summary.year).toBe(2026);
		expect(summary.totalGames).toBe(4);
		expect(summary.firstGame?.id).toBe('jan-2026');
		expect(summary.lastGame?.id).toBe('dec-2026');
		expect(summary.dlcCount).toBe(1);
		expect(summary.formattedTotalTime).toBe('117h 35m');
		expect(summary.genres[0]?.name).toBe('Shooter');
		expect(summary.genres[0]?.count).toBe(2);
		expect(summary.platforms[0]?.name).toBe('PC');
		expect(summary.releaseYearSpan).toEqual({ oldestYear: 1998, newestYear: 2026, spanYears: 28 });
		expect(summary.peakMonths.map((m) => m.shortLabel)).toEqual(['Dec']);
		expect(summary.topGames[0]?.id).toBe('dec-2026');
		expect(summary.crownJewels.map((g) => g.id)).toEqual(['dec-2026']);
		expect(summary.tiers.map((t) => `${t.letter}:${t.count}`)).toEqual(['A:1', 'B:3']);
		expect(summary.superlatives.longest?.game.id).toBe('nov-2026');
		expect(summary.superlatives.shortest?.game.id).toBe('dec-dlc');
		expect(summary.superlatives.oldestRelease?.game.id).toBe('jan-2026');
		expect(summary.superlatives.perfectPresentation.map((g) => g.id)).toEqual(['dec-2026']);
		expect(summary.averages.strongestCategory).toBe('Presentation');
		expect(summary.persona.title.length).toBeGreaterThan(0);
		expect(summary.persona.traits).toHaveLength(3);
	});

	it('handles an empty year gracefully without NaN values', () => {
		const summary = computeWrappedSummary([], 2026);

		expect(summary.totalGames).toBe(0);
		expect(summary.formattedTotalTime).toBe('0h');
		expect(summary.formattedAvgTime).toBe('0h');
		expect(summary.averages.score).toBe(0);
		expect(summary.peakMonths).toEqual([]);
		expect(summary.topGames).toEqual([]);
		expect(summary.firstGame).toBeNull();
	});
});
