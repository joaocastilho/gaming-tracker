import { describe, expect, it } from 'vitest';
import {
	buildTimelineEntries,
	clampViewportCenter,
	clientToStagePoint,
	computeActivityBuckets,
	computePosterLanes,
	computeTimelineDomain,
	computeTimeTicks,
	computeZoomAtAnchor,
	formatZoomRangeSummary,
	layoutTimelinePosters,
} from '#lib/utils/timelineUtils.js';
import { createCompletedGame, createTestGame } from './helpers/factories.js';

describe('timelineUtils', () => {
	describe('buildTimelineEntries', () => {
		it('filters to completed games with valid finishedDate and sorts chronologically', () => {
			const games = [
				createCompletedGame({ id: 'g3', title: 'Later Game', finishedDate: '15/06/2025' }),
				createCompletedGame({ id: 'g1', title: 'First Game', finishedDate: '10/01/2023' }),
				createCompletedGame({ id: 'g2', title: 'Middle Game', finishedDate: '20/03/2024' }),
				createCompletedGame({ id: 'no-date', title: 'Undated', finishedDate: null }),
				createTestGame({ id: 'planned', title: 'Planned Game', status: 'Planned', finishedDate: '01/01/2025' }),
				createTestGame({ id: 'playing', title: 'Playing Game', status: 'Playing', finishedDate: '01/02/2025' }),
			];

			const entries = buildTimelineEntries(games);
			expect(entries.map((e) => e.game.id)).toEqual(['g1', 'g2', 'g3']);
			expect(entries[0]?.year).toBe(2023);
			expect(entries[1]?.year).toBe(2024);
			expect(entries[2]?.year).toBe(2025);
		});

		it('breaks same-day ties deterministically by completionOrder then title', () => {
			const games = [
				createCompletedGame({ id: 'b', title: 'Zelda', finishedDate: '05/05/2024', completionOrder: 2 }),
				createCompletedGame({ id: 'a', title: 'Astro', finishedDate: '05/05/2024', completionOrder: 1 }),
				createCompletedGame({ id: 'c', title: 'Braid', finishedDate: '05/05/2024', completionOrder: null }),
			];

			const entries = buildTimelineEntries(games);
			expect(entries.map((e) => e.game.id)).toEqual(['a', 'b', 'c']);
		});
	});

	describe('computeTimelineDomain', () => {
		it('returns padded time bounds and sorted year summaries', () => {
			const entries = buildTimelineEntries([
				createCompletedGame({ id: 'g1', title: 'G1', finishedDate: '01/03/2022' }),
				createCompletedGame({ id: 'g2', title: 'G2', finishedDate: '15/07/2022' }),
				createCompletedGame({ id: 'g3', title: 'G3', finishedDate: '20/11/2024' }),
			]);

			const domain = computeTimelineDomain(entries);
			expect(domain.minTime).toBeLessThan(entries[0].timestamp);
			expect(domain.maxTime).toBeGreaterThan(entries[2].timestamp);
			expect(domain.years).toEqual([
				{ year: 2022, count: 2, startMs: expect.any(Number), endMs: expect.any(Number) },
				{ year: 2024, count: 1, startMs: expect.any(Number), endMs: expect.any(Number) },
			]);
		});

		it('handles empty entries safely', () => {
			const domain = computeTimelineDomain([]);
			expect(domain.years).toEqual([]);
			expect(domain.maxTime).toBeGreaterThan(domain.minTime);
		});
	});

	describe('computeZoomAtAnchor', () => {
		it('keeps the timestamp under the cursor anchor stationary when zooming in', () => {
			const dayMs = 86_400_000;
			const centerTimeMs = Date.UTC(2024, 5, 15);
			const viewportWidth = 1000;
			const pxPerDay = 2;
			const anchorX = 750; // 250px right of center = +125 days

			const timeAtAnchorBefore = centerTimeMs + ((anchorX - viewportWidth / 2) / pxPerDay) * dayMs;

			const next = computeZoomAtAnchor({
				centerTimeMs,
				pxPerDay,
				nextPxPerDay: 8,
				anchorX,
				viewportWidth,
				minPxPerDay: 0.2,
				maxPxPerDay: 60,
				minTime: Date.UTC(2020, 0, 1),
				maxTime: Date.UTC(2027, 0, 1),
			});

			const timeAtAnchorAfter = next.centerTimeMs + ((anchorX - viewportWidth / 2) / next.pxPerDay) * dayMs;
			expect(next.pxPerDay).toBe(8);
			expect(Math.abs(timeAtAnchorAfter - timeAtAnchorBefore)).toBeLessThan(1000);
		});

		it('clamps zoom to [minPxPerDay, maxPxPerDay]', () => {
			const result = computeZoomAtAnchor({
				centerTimeMs: Date.UTC(2024, 5, 15),
				pxPerDay: 2,
				nextPxPerDay: 500,
				anchorX: 500,
				viewportWidth: 1000,
				minPxPerDay: 0.3,
				maxPxPerDay: 40,
				minTime: Date.UTC(2020, 0, 1),
				maxTime: Date.UTC(2027, 0, 1),
			});
			expect(result.pxPerDay).toBe(40);
		});
	});

	describe('computeTimeTicks', () => {
		it('produces year ticks when zoomed out and month/day ticks when zoomed in', () => {
			const start = Date.UTC(2023, 0, 1);
			const end = Date.UTC(2025, 11, 31);

			const yearTicks = computeTimeTicks(start, end, 0.5);
			expect(yearTicks.some((t) => t.kind === 'year' && t.label === '2024')).toBe(true);

			const monthStart = Date.UTC(2024, 0, 1);
			const monthEnd = Date.UTC(2024, 5, 30);
			const monthTicks = computeTimeTicks(monthStart, monthEnd, 6);
			expect(monthTicks.some((t) => t.kind === 'month')).toBe(true);

			const dayStart = Date.UTC(2024, 4, 1);
			const dayEnd = Date.UTC(2024, 4, 20);
			const dayTicks = computeTimeTicks(dayStart, dayEnd, 35);
			expect(dayTicks.some((t) => t.kind === 'day')).toBe(true);
		});
	});

	describe('layoutTimelinePosters', () => {
		it('assigns non-overlapping lanes to games completed on consecutive days', () => {
			const entries = buildTimelineEntries([
				createCompletedGame({ id: 'g1', title: 'Game 1', finishedDate: '10/05/2024' }),
				createCompletedGame({ id: 'g2', title: 'Game 2', finishedDate: '11/05/2024' }),
				createCompletedGame({ id: 'g3', title: 'Game 3', finishedDate: '12/05/2024' }),
			]);

			const centerTimeMs = entries[1].timestamp;
			const positioned = layoutTimelinePosters({
				entries,
				centerTimeMs,
				pxPerDay: 4,
				viewportWidth: 1000,
				stageHeight: 560,
			});

			expect(positioned).toHaveLength(3);
			const lanes = new Set(positioned.map((p) => p.lane));
			expect(lanes.size).toBe(3);
		});

		it('culls posters far outside the visible viewport', () => {
			const entries = buildTimelineEntries([
				createCompletedGame({ id: 'old', title: 'Old Game', finishedDate: '01/01/2021' }),
				createCompletedGame({ id: 'now', title: 'Visible Game', finishedDate: '15/06/2024' }),
				createCompletedGame({ id: 'future', title: 'Later Game', finishedDate: '01/12/2026' }),
			]);

			const positioned = layoutTimelinePosters({
				entries,
				centerTimeMs: entries[1].timestamp,
				pxPerDay: 10,
				viewportWidth: 800,
				stageHeight: 560,
			});

			expect(positioned.map((p) => p.entry.game.id)).toEqual(['now']);
		});
	});

	describe('computeActivityBuckets', () => {
		it('normalizes bucket density between 0 and 1', () => {
			const entries = buildTimelineEntries([
				createCompletedGame({ id: 'g1', title: 'G1', finishedDate: '01/02/2024' }),
				createCompletedGame({ id: 'g2', title: 'G2', finishedDate: '05/02/2024' }),
				createCompletedGame({ id: 'g3', title: 'G3', finishedDate: '01/11/2024' }),
			]);
			const minTime = Date.UTC(2024, 0, 1);
			const maxTime = Date.UTC(2024, 11, 31);

			const buckets = computeActivityBuckets(entries, minTime, maxTime, 12);
			expect(buckets).toHaveLength(12);
			expect(Math.max(...buckets)).toBe(1);
			expect(Math.min(...buckets)).toBe(0);
		});
	});

	describe('clientToStagePoint', () => {
		const rect = { left: 10, top: 20, right: 410, bottom: 820 };

		it('maps client coordinates directly when not rotated', () => {
			expect(clientToStagePoint(110, 220, rect, false)).toEqual({ x: 100, y: 200 });
		});

		it('maps vertical phone drag to horizontal stage X when rotated 90deg clockwise', () => {
			// Moving down the phone screen (clientY increases) increases logical stage X
			const p1 = clientToStagePoint(200, 120, rect, true);
			const p2 = clientToStagePoint(200, 320, rect, true);
			expect(p1).toEqual({ x: 100, y: 210 });
			expect(p2).toEqual({ x: 300, y: 210 });
			expect(p2.x - p1.x).toBe(200);
		});
	});

	describe('clampViewportCenter & stable lanes & range summary', () => {
		it('prevents viewport edges from panning past minTime or maxTime', () => {
			const minTime = Date.UTC(2022, 0, 1);
			const maxTime = Date.UTC(2025, 0, 1);
			// viewportWidth = 1000, pxPerDay = 2 => halfSpan = 250 days
			const clampedRight = clampViewportCenter(maxTime + 500 * 86_400_000, minTime, maxTime, 1000, 2);
			expect(clampedRight + 250 * 86_400_000).toBeLessThanOrEqual(maxTime + 1);

			const clampedLeft = clampViewportCenter(minTime - 500 * 86_400_000, minTime, maxTime, 1000, 2);
			expect(clampedLeft - 250 * 86_400_000).toBeGreaterThanOrEqual(minTime - 1);
		});

		it('keeps poster lane assignments stable regardless of pan position', () => {
			const entries = buildTimelineEntries([
				createCompletedGame({ id: 'g1', title: 'G1', finishedDate: '01/03/2023' }),
				createCompletedGame({ id: 'g2', title: 'G2', finishedDate: '03/03/2023' }),
				createCompletedGame({ id: 'g3', title: 'G3', finishedDate: '05/03/2023' }),
				createCompletedGame({ id: 'g4', title: 'G4', finishedDate: '07/03/2023' }),
			]);
			const lanes = computePosterLanes({
				entries,
				minTime: entries[0].timestamp,
				pxPerDay: 4,
				viewportWidth: 800,
				stageHeight: 560,
			});
			const viewA = layoutTimelinePosters({
				entries,
				minTime: entries[0].timestamp,
				centerTimeMs: entries[0].timestamp,
				pxPerDay: 4,
				viewportWidth: 800,
				stageHeight: 560,
			});
			const viewB = layoutTimelinePosters({
				entries,
				minTime: entries[0].timestamp,
				centerTimeMs: entries[3].timestamp,
				pxPerDay: 4,
				viewportWidth: 800,
				stageHeight: 560,
			});

			for (const p of viewA) {
				const matchB = viewB.find((b) => b.id === p.id);
				const matchLane = lanes.find((l) => l.id === p.id);
				expect(matchB?.lane).toBe(matchLane?.lane);
				expect(matchB?.y).toBe(matchLane?.y);
			}
		});

		it('formats single-year and multi-year zoomed range summaries', () => {
			const minTime = Date.UTC(2021, 0, 1);
			const maxTime = Date.UTC(2026, 6, 1);

			expect(formatZoomRangeSummary(Date.UTC(2024, 1, 1), Date.UTC(2024, 9, 1), minTime, maxTime, 13)).toEqual({
				label: '2024',
				countLabel: '13 games',
			});

			expect(formatZoomRangeSummary(Date.UTC(2021, 2, 1), Date.UTC(2024, 10, 1), minTime, maxTime, 60)).toEqual({
				label: '2021 to 2024',
				countLabel: '60 games',
			});
		});
	});
});
