import type { Game } from '#lib/types/game.js';
import { parseDate } from './dateUtils.js';

export const DAY_MS = 86_400_000;

export interface TimelineEntry {
	id: string;
	game: Game;
	timestamp: number;
	year: number;
	month: number;
	day: number;
}

export interface TimelineYearSummary {
	year: number;
	count: number;
	startMs: number;
	endMs: number;
}

export interface TimelineDomain {
	minTime: number;
	maxTime: number;
	years: TimelineYearSummary[];
}

export interface TimelineTick {
	id: string;
	timestamp: number;
	label: string;
	sublabel?: string;
	kind: 'year' | 'quarter' | 'month' | 'week' | 'day';
	major: boolean;
}

export interface ZoomAtAnchorParams {
	centerTimeMs: number;
	pxPerDay: number;
	nextPxPerDay: number;
	anchorX: number;
	viewportWidth: number;
	minPxPerDay: number;
	maxPxPerDay: number;
	minTime: number;
	maxTime: number;
}

export interface PosterLaneParams {
	entries: TimelineEntry[];
	minTime: number;
	pxPerDay: number;
	viewportWidth: number;
	stageHeight: number;
}

export interface LaneAssignedPoster {
	id: string;
	entry: TimelineEntry;
	domainX: number;
	y: number;
	width: number;
	height: number;
	lane: number;
	showCaption: boolean;
	stemTop: number;
	stemHeight: number;
	zIndex: number;
}

export interface TimelineLayoutParams {
	entries: TimelineEntry[];
	centerTimeMs: number;
	pxPerDay: number;
	viewportWidth: number;
	stageHeight: number;
	minTime?: number;
}

export interface PositionedPoster extends LaneAssignedPoster {
	x: number;
}

export interface StageRectLike {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function buildTimelineEntries(games: Game[]): TimelineEntry[] {
	const entries: TimelineEntry[] = [];

	for (const game of games) {
		if (game.status !== 'Completed' || !game.finishedDate) continue;
		const timestamp = parseDate(game.finishedDate);
		if (timestamp === null) continue;
		const date = new Date(timestamp);
		entries.push({
			id: game.id,
			game,
			timestamp,
			year: date.getFullYear(),
			month: date.getMonth(),
			day: date.getDate(),
		});
	}

	entries.sort((a, b) => {
		if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
		const orderA = a.game.completionOrder ?? Number.MAX_SAFE_INTEGER;
		const orderB = b.game.completionOrder ?? Number.MAX_SAFE_INTEGER;
		if (orderA !== orderB) return orderA - orderB;
		return a.game.title.localeCompare(b.game.title);
	});

	return entries;
}

export function computeTimelineDomain(entries: TimelineEntry[]): TimelineDomain {
	if (entries.length === 0) {
		const now = Date.now();
		return {
			minTime: now - 180 * DAY_MS,
			maxTime: now + 14 * DAY_MS,
			years: [],
		};
	}

	const first = entries[0].timestamp;
	const last = entries[entries.length - 1].timestamp;
	// Keep tight margins around the actual first & last completed games so we don't expose empty future/past years
	const padMs = 21 * DAY_MS;

	const yearCounts = new Map<number, number>();
	for (const entry of entries) {
		yearCounts.set(entry.year, (yearCounts.get(entry.year) ?? 0) + 1);
	}

	const years: TimelineYearSummary[] = Array.from(yearCounts.entries())
		.sort((a, b) => a[0] - b[0])
		.map(([year, count]) => ({
			year,
			count,
			startMs: new Date(year, 0, 1).getTime(),
			endMs: new Date(year, 11, 31).getTime(),
		}));

	return {
		minTime: first - padMs,
		maxTime: last + padMs,
		years,
	};
}

export function clampCenterTime(centerTimeMs: number, minTime: number, maxTime: number): number {
	return Math.min(maxTime, Math.max(minTime, centerTimeMs));
}

export function clampViewportCenter(
	centerTimeMs: number,
	minTime: number,
	maxTime: number,
	viewportWidth: number,
	pxPerDay: number
): number {
	if (viewportWidth <= 0 || pxPerDay <= 0) return clampCenterTime(centerTimeMs, minTime, maxTime);
	const halfSpanMs = (viewportWidth / 2 / pxPerDay) * DAY_MS;
	const domainSpanMs = maxTime - minTime;
	if (halfSpanMs * 2 >= domainSpanMs) {
		return (minTime + maxTime) / 2;
	}
	return Math.min(maxTime - halfSpanMs, Math.max(minTime + halfSpanMs, centerTimeMs));
}

export function clientToStagePoint(
	clientX: number,
	clientY: number,
	rect: StageRectLike,
	rotated: boolean
): { x: number; y: number } {
	if (!rotated) {
		return {
			x: clientX - rect.left,
			y: clientY - rect.top,
		};
	}
	// Element is rotated 90deg clockwise (top-left origin shifted right by 100vw):
	// physical +Y runs along logical +X (timeline axis), physical -X runs along logical +Y.
	return {
		x: clientY - rect.top,
		y: rect.right - clientX,
	};
}

export function computeZoomAtAnchor(params: ZoomAtAnchorParams): { centerTimeMs: number; pxPerDay: number } {
	const clampedPxPerDay = Math.min(params.maxPxPerDay, Math.max(params.minPxPerDay, params.nextPxPerDay));
	const offsetPx = params.anchorX - params.viewportWidth / 2;
	const anchorTimeMs = params.centerTimeMs + (offsetPx / params.pxPerDay) * DAY_MS;
	const nextCenter = anchorTimeMs - (offsetPx / clampedPxPerDay) * DAY_MS;

	return {
		pxPerDay: clampedPxPerDay,
		centerTimeMs: clampViewportCenter(
			nextCenter,
			params.minTime,
			params.maxTime,
			params.viewportWidth,
			clampedPxPerDay
		),
	};
}

export function timeToViewportX(
	timestamp: number,
	centerTimeMs: number,
	pxPerDay: number,
	viewportWidth: number
): number {
	return viewportWidth / 2 + ((timestamp - centerTimeMs) / DAY_MS) * pxPerDay;
}

export function formatZoomRangeSummary(
	viewStartMs: number,
	viewEndMs: number,
	minTime: number,
	maxTime: number,
	visibleCount: number
): { label: string; countLabel: string } {
	const clampedStart = Math.max(minTime, Math.min(maxTime, viewStartMs));
	const clampedEnd = Math.max(clampedStart, Math.min(maxTime, viewEndMs));
	const startYear = new Date(clampedStart).getFullYear();
	const endYear = new Date(clampedEnd).getFullYear();
	const label = startYear === endYear ? String(startYear) : `${startYear} to ${endYear}`;
	const countLabel = `${visibleCount} ${visibleCount === 1 ? 'game' : 'games'}`;
	return { label, countLabel };
}

export function computeTimeTicks(viewStartMs: number, viewEndMs: number, pxPerDay: number): TimelineTick[] {
	if (viewEndMs <= viewStartMs || !Number.isFinite(pxPerDay) || pxPerDay <= 0) return [];

	const ticks: TimelineTick[] = [];
	const startDate = new Date(viewStartMs);
	const endDate = new Date(viewEndMs);
	const startYear = startDate.getFullYear();
	const endYear = endDate.getFullYear();

	if (pxPerDay < 1.2) {
		for (let year = startYear; year <= endYear + 1; year++) {
			const ts = new Date(year, 0, 1).getTime();
			if (ts >= viewStartMs && ts <= viewEndMs) {
				ticks.push({ id: `y-${year}`, timestamp: ts, label: String(year), kind: 'year', major: true });
			}
			if (pxPerDay >= 0.45) {
				for (const qMonth of [3, 6, 9]) {
					const qTs = new Date(year, qMonth, 1).getTime();
					if (qTs >= viewStartMs && qTs <= viewEndMs) {
						ticks.push({
							id: `q-${year}-${qMonth}`,
							timestamp: qTs,
							label: MONTH_SHORT[qMonth],
							kind: 'quarter',
							major: false,
						});
					}
				}
			}
		}
		return ticks;
	}

	if (pxPerDay < 18) {
		const monthStep = pxPerDay < 2.4 ? 2 : 1;
		for (let year = startYear; year <= endYear + 1; year++) {
			for (let month = 0; month < 12; month += monthStep) {
				const ts = new Date(year, month, 1).getTime();
				if (ts < viewStartMs || ts > viewEndMs) continue;
				const isYearStart = month === 0;
				ticks.push({
					id: `m-${year}-${month}`,
					timestamp: ts,
					label: isYearStart ? String(year) : MONTH_SHORT[month],
					sublabel: isYearStart ? 'Jan' : undefined,
					kind: isYearStart ? 'year' : 'month',
					major: isYearStart,
				});
			}
		}
		return ticks;
	}

	const dayStep = pxPerDay >= 40 ? 1 : pxPerDay >= 26 ? 2 : 5;
	const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
	let guard = 0;
	while (cursor.getTime() <= viewEndMs && guard < 400) {
		guard++;
		const ts = cursor.getTime();
		const day = cursor.getDate();
		const month = cursor.getMonth();
		const year = cursor.getFullYear();
		const isMonthStart = day === 1;
		if (ts >= viewStartMs && (isMonthStart || (day - 1) % dayStep === 0)) {
			ticks.push({
				id: `d-${year}-${month}-${day}`,
				timestamp: ts,
				label: isMonthStart ? `${MONTH_SHORT[month]} ${year}` : `${MONTH_SHORT[month]} ${day}`,
				kind: isMonthStart ? 'month' : 'day',
				major: isMonthStart,
			});
		}
		cursor.setDate(day + 1);
	}

	return ticks;
}

export function computePosterSize(
	pxPerDay: number,
	viewportWidth: number
): {
	width: number;
	height: number;
	showCaption: boolean;
} {
	const minWidth = viewportWidth < 600 ? 52 : 60;
	const maxWidth = viewportWidth < 600 ? 104 : 132;
	const logMin = Math.log(0.45);
	const logMax = Math.log(20);
	const clamped = Math.min(20, Math.max(0.45, pxPerDay));
	const t = (Math.log(clamped) - logMin) / (logMax - logMin);
	const width = Math.round(minWidth + t * (maxWidth - minWidth));
	const height = Math.round(width * 1.5);
	const showCaption = width >= 98;
	return { width, height, showCaption };
}

/**
 * Assigns stable vertical lanes in domain-space (independent of pan position)
 * so posters never jump between lanes while dragging horizontally.
 */
export function computePosterLanes(params: PosterLaneParams): LaneAssignedPoster[] {
	const { entries, minTime, pxPerDay, viewportWidth, stageHeight } = params;
	if (entries.length === 0 || viewportWidth <= 0 || stageHeight <= 0 || pxPerDay <= 0) return [];

	const { width, height, showCaption } = computePosterSize(pxPerDay, viewportWidth);
	const captionHeight = showCaption ? 34 : 0;
	const totalCardHeight = height + captionHeight;
	const axisY = Math.round(stageHeight / 2);
	const axisClearance = 26;
	const edgePadding = 14;
	const halfSpace = Math.max(totalCardHeight, axisY - axisClearance - edgePadding);

	const maxLanesPerSide = width <= 78 ? 3 : 2;
	const laneOrder: number[] = [];
	for (let i = 1; i <= maxLanesPerSide; i++) {
		laneOrder.push(i, -i);
	}

	const verticalSpan = Math.max(0, halfSpace - totalCardHeight);
	const laneStep = maxLanesPerSide > 1 ? Math.min(totalCardHeight + 10, verticalSpan / (maxLanesPerSide - 1)) : 0;
	const horizontalGap = width <= 74 ? 6 : 10;

	const laneRightEdge = new Map<number, number>();
	for (const lane of laneOrder) {
		laneRightEdge.set(lane, Number.NEGATIVE_INFINITY);
	}

	const assigned: LaneAssignedPoster[] = [];

	for (let i = 0; i < entries.length; i++) {
		const entry = entries[i];
		const domainX = ((entry.timestamp - minTime) / DAY_MS) * pxPerDay;
		const leftEdge = domainX - width / 2;

		let chosenLane = laneOrder[0];
		let foundCleanLane = false;

		for (const lane of laneOrder) {
			const prevRight = laneRightEdge.get(lane) ?? Number.NEGATIVE_INFINITY;
			if (leftEdge >= prevRight + horizontalGap) {
				chosenLane = lane;
				foundCleanLane = true;
				break;
			}
		}

		if (!foundCleanLane) {
			let bestRight = Number.POSITIVE_INFINITY;
			for (const lane of laneOrder) {
				const prevRight = laneRightEdge.get(lane) ?? Number.NEGATIVE_INFINITY;
				if (prevRight < bestRight) {
					bestRight = prevRight;
					chosenLane = lane;
				}
			}
		}

		laneRightEdge.set(chosenLane, domainX + width / 2);

		const depth = Math.abs(chosenLane) - 1;
		const isAbove = chosenLane > 0;
		const rawY = isAbove
			? axisY - axisClearance - totalCardHeight - depth * laneStep
			: axisY + axisClearance + depth * laneStep;
		const y = Math.round(Math.max(edgePadding, Math.min(stageHeight - totalCardHeight - edgePadding, rawY)));

		const stemTop = isAbove ? y + totalCardHeight : axisY;
		const stemBottom = isAbove ? axisY : y;
		const stemHeight = Math.max(0, Math.round(stemBottom - stemTop));
		const zIndex = (maxLanesPerSide - depth) * 10 + (i % 9);

		assigned.push({
			id: entry.id,
			entry,
			domainX,
			y,
			width,
			height,
			lane: chosenLane,
			showCaption,
			stemTop: Math.round(stemTop),
			stemHeight,
			zIndex,
		});
	}

	return assigned;
}

export function cullPostersByWorldOffset(
	assigned: LaneAssignedPoster[],
	worldOffsetX: number,
	viewportWidth: number,
	cullMargin: number
): LaneAssignedPoster[] {
	if (assigned.length === 0 || viewportWidth <= 0) return [];
	const minScreenX = -cullMargin;
	const maxScreenX = viewportWidth + cullMargin;
	const visible: LaneAssignedPoster[] = [];
	for (const item of assigned) {
		const screenX = item.domainX + worldOffsetX;
		if (screenX < minScreenX || screenX > maxScreenX) continue;
		visible.push(item);
	}
	return visible;
}

export function projectVisiblePosters(
	assigned: LaneAssignedPoster[],
	centerTimeMs: number,
	pxPerDay: number,
	viewportWidth: number
): PositionedPoster[] {
	if (assigned.length === 0 || viewportWidth <= 0 || pxPerDay <= 0) return [];
	const sampleWidth = assigned[0].width;
	const cullMargin = sampleWidth * 2 + 120;
	const minVisibleX = -cullMargin;
	const maxVisibleX = viewportWidth + cullMargin;

	const visible: PositionedPoster[] = [];
	for (const item of assigned) {
		const x = timeToViewportX(item.entry.timestamp, centerTimeMs, pxPerDay, viewportWidth);
		if (x < minVisibleX || x > maxVisibleX) continue;
		visible.push({ ...item, x });
	}
	return visible;
}

export function layoutTimelinePosters(params: TimelineLayoutParams): PositionedPoster[] {
	const { entries, centerTimeMs, pxPerDay, viewportWidth, stageHeight } = params;
	if (entries.length === 0) return [];
	const minTime = params.minTime ?? entries[0].timestamp;
	const assigned = computePosterLanes({ entries, minTime, pxPerDay, viewportWidth, stageHeight });
	return projectVisiblePosters(assigned, centerTimeMs, pxPerDay, viewportWidth);
}

export function computeActivityBuckets(
	entries: TimelineEntry[],
	minTime: number,
	maxTime: number,
	bucketCount: number
): number[] {
	if (bucketCount <= 0) return [];
	const counts = new Array<number>(bucketCount).fill(0);
	const span = maxTime - minTime;
	if (entries.length === 0 || span <= 0) return counts;

	for (const entry of entries) {
		const ratio = (entry.timestamp - minTime) / span;
		const index = Math.min(bucketCount - 1, Math.max(0, Math.floor(ratio * bucketCount)));
		counts[index] = (counts[index] ?? 0) + 1;
	}

	const maxCount = Math.max(...counts, 1);
	return counts.map((c) => c / maxCount);
}
