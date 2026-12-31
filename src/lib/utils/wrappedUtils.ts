import type { Game, TierValue } from '#lib/types/game.js';
import { formatMinutes, parsePlaytimeToMinutes } from '#lib/utils/playtimeUtils.js';
import { getTierDisplayName } from '#lib/utils/tierUtils.js';
import { TIER_VALUES } from '#lib/validation/game.js';

export const WRAPPED_YEAR = 2026;

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_FULL = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December',
] as const;

export interface WrappedCategoryStat {
	name: string;
	count: number;
	minutes: number;
	formattedTime: string;
	percent: number;
	games: Game[];
}

export interface WrappedMonthStat {
	month: number;
	shortLabel: string;
	fullLabel: string;
	count: number;
	minutes: number;
	formattedTime: string;
	games: Game[];
}

export interface WrappedTierStat {
	tier: TierValue;
	letter: string;
	label: string;
	count: number;
	percent: number;
}

export interface WrappedAverages {
	score: number;
	presentation: number;
	story: number;
	gameplay: number;
	strongestCategory: 'Presentation' | 'Story' | 'Gameplay';
}

export interface WrappedSuperlatives {
	longest: { game: Game; minutes: number; formattedTime: string } | null;
	shortest: { game: Game; minutes: number; formattedTime: string } | null;
	oldestRelease: { game: Game; ageYears: number } | null;
	perfectPresentation: Game[];
	backToBackPair: { first: Game; second: Game; daysApart: number } | null;
}

export interface WrappedPersonaHighlight {
	game: Game;
	role: string;
	detail: string;
}

export interface WrappedPersona {
	title: string;
	tagline: string;
	traits: string[];
	highlights: WrappedPersonaHighlight[];
}

export interface WrappedMarathon {
	franchise: string;
	games: Game[];
	totalMinutes: number;
	formattedTime: string;
	spanDays: number;
}

export interface WrappedSummary {
	year: number;
	games: Game[];
	totalGames: number;
	totalMinutes: number;
	totalHours: number;
	formattedTotalTime: string;
	avgMinutes: number;
	formattedAvgTime: string;
	fullDaysPlayed: number;
	dlcCount: number;
	coOpCount: number;
	firstGame: Game | null;
	lastGame: Game | null;
	genres: WrappedCategoryStat[];
	platforms: WrappedCategoryStat[];
	releaseYearSpan: {
		oldestYear: number | null;
		newestYear: number | null;
		spanYears: number;
	};
	months: WrappedMonthStat[];
	peakMonths: WrappedMonthStat[];
	busiestHoursMonth: WrappedMonthStat | null;
	topGames: Game[];
	crownJewels: Game[];
	tiers: WrappedTierStat[];
	averages: WrappedAverages;
	superlatives: WrappedSuperlatives;
	marathons: WrappedMarathon[];
	persona: WrappedPersona;
}

interface ParsedCompletionDate {
	year: number;
	month: number; // 0-11
	day: number;
	timestamp: number;
}

function parseCompletionDate(dateStr: string | null | undefined): ParsedCompletionDate | null {
	if (!dateStr) return null;

	const dmy = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
	if (dmy) {
		const day = parseInt(dmy[1], 10);
		const month = parseInt(dmy[2], 10) - 1;
		const year = parseInt(dmy[3], 10);
		const timestamp = Date.UTC(year, month, day);
		if (!Number.isNaN(timestamp)) {
			return { year, month, day, timestamp };
		}
	}

	const iso = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (iso) {
		const year = parseInt(iso[1], 10);
		const month = parseInt(iso[2], 10) - 1;
		const day = parseInt(iso[3], 10);
		const timestamp = Date.UTC(year, month, day);
		if (!Number.isNaN(timestamp)) {
			return { year, month, day, timestamp };
		}
	}

	return null;
}

function tierRank(tier: TierValue | null): number {
	if (!tier) return 99;
	const idx = TIER_VALUES.indexOf(tier);
	return idx === -1 ? 99 : idx;
}

function extractFranchiseKey(title: string): string {
	const cleaned = title
		.replace(/\s*\([^)]*\)\s*/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	const beforeColon = cleaned.split(':')[0]?.trim() ?? cleaned;
	const withoutNumeral = beforeColon
		.replace(/\s+(?:\d+|0\d+|zero|infinite|remastered|remake|hd|i{1,3}|iv|v|vi|x)$/i, '')
		.trim();
	if (withoutNumeral.toLowerCase().includes('golden idol')) return 'Golden Idol';
	return withoutNumeral || beforeColon;
}

function detectMarathons(datedGames: Array<{ game: Game; parsed: ParsedCompletionDate }>): WrappedMarathon[] {
	const groups = new Map<string, Array<{ game: Game; parsed: ParsedCompletionDate }>>();
	for (const entry of datedGames) {
		const key = extractFranchiseKey(entry.game.title);
		if (key.length < 3) continue;
		const list = groups.get(key) ?? [];
		list.push(entry);
		groups.set(key, list);
	}

	const marathons: WrappedMarathon[] = [];
	for (const [franchise, entries] of groups.entries()) {
		if (entries.length < 2) continue;
		const sorted = [...entries].sort((a, b) => a.parsed.timestamp - b.parsed.timestamp);
		const firstTs = sorted[0]?.parsed.timestamp ?? 0;
		const lastTs = sorted[sorted.length - 1]?.parsed.timestamp ?? firstTs;
		const spanDays = Math.max(0, Math.round((lastTs - firstTs) / 86_400_000));
		const totalMinutes = sorted.reduce((sum, e) => sum + parsePlaytimeToMinutes(e.game.playtime), 0);
		marathons.push({
			franchise,
			games: sorted.map((e) => e.game),
			totalMinutes,
			formattedTime: formatMinutes(totalMinutes),
			spanDays,
		});
	}

	return marathons.sort(
		(a, b) => b.games.length - a.games.length || a.spanDays - b.spanDays || b.totalMinutes - a.totalMinutes
	);
}

function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

function buildCategoryStats(
	games: Game[],
	extractor: (game: Game) => string,
	totalGames: number
): WrappedCategoryStat[] {
	const map = new Map<string, { count: number; minutes: number; games: Game[] }>();
	for (const game of games) {
		const key = extractor(game) || 'Other';
		const prev = map.get(key) ?? { count: 0, minutes: 0, games: [] };
		prev.count += 1;
		prev.minutes += parsePlaytimeToMinutes(game.playtime);
		prev.games.push(game);
		map.set(key, prev);
	}

	return Array.from(map.entries())
		.map(([name, stat]) => ({
			name,
			count: stat.count,
			minutes: stat.minutes,
			formattedTime: formatMinutes(stat.minutes),
			percent: totalGames > 0 ? Math.round((stat.count / totalGames) * 100) : 0,
			games: [...stat.games].sort(
				(a, b) =>
					(b.score ?? -1) - (a.score ?? -1) || parsePlaytimeToMinutes(b.playtime) - parsePlaytimeToMinutes(a.playtime)
			),
		}))
		.sort((a, b) => b.count - a.count || b.minutes - a.minutes || a.name.localeCompare(b.name));
}

function buildPersonaHighlights(
	crownJewels: Game[],
	perfectPresentation: Game[],
	longest: WrappedSuperlatives['longest'],
	oldestRelease: WrappedSuperlatives['oldestRelease'],
	lastGame: Game | null,
	topGames: Game[]
): WrappedPersonaHighlight[] {
	const highlights: WrappedPersonaHighlight[] = [];
	const used = new Set<string>();

	function pushUnique(game: Game | null | undefined, role: string, detail: string): void {
		if (!game || used.has(game.id) || highlights.length >= 5) return;
		used.add(game.id);
		highlights.push({ game, role, detail });
	}

	if (crownJewels[0]) {
		pushUnique(
			crownJewels[0],
			'Top Rated',
			`${crownJewels[0].score}/20 · ${crownJewels[0].tier?.charAt(0) ?? ''} Tier`
		);
	}
	if (perfectPresentation[0]) {
		const candidate = perfectPresentation.find((g) => !used.has(g.id)) ?? perfectPresentation[0];
		pushUnique(candidate, '10/10 Visuals', 'Perfect Presentation');
	}
	if (longest) {
		pushUnique(longest.game, 'Longest Odyssey', longest.formattedTime);
	}
	if (oldestRelease) {
		pushUnique(oldestRelease.game, 'Time Machine', `Released ${oldestRelease.game.year}`);
	}
	if (lastGame) {
		pushUnique(lastGame, '2026 Finale', lastGame.playtime || 'Final finish');
	}

	for (const g of topGames) {
		if (highlights.length >= 5) break;
		pushUnique(g, 'Standout Pick', g.score !== null ? `${g.score}/20` : g.genre);
	}

	return highlights;
}

function computePersona(
	totalGames: number,
	totalHours: number,
	avgMinutes: number,
	genres: WrappedCategoryStat[],
	platforms: WrappedCategoryStat[],
	averages: WrappedAverages,
	releaseSpanYears: number,
	perfectPresentationCount: number,
	highlights: WrappedPersonaHighlight[]
): WrappedPersona {
	const topGenre = genres[0]?.name ?? 'Action';
	const traits: string[] = [];

	if (perfectPresentationCount >= 2) {
		traits.push(`Visual connoisseur (${perfectPresentationCount} perfect 10/10 Presentation scores)`);
	} else if (averages.strongestCategory === 'Presentation') {
		traits.push(`Eye for craft (${averages.presentation}/10 avg Presentation)`);
	} else if (averages.strongestCategory === 'Story') {
		traits.push(`Narrative seeker (${averages.story}/10 avg Story)`);
	} else {
		traits.push(`Gameplay purist (${averages.gameplay}/10 avg Gameplay)`);
	}

	if (releaseSpanYears >= 20) {
		traits.push(`Time traveler (${releaseSpanYears}-year span of release eras)`);
	} else if (platforms.length >= 3) {
		traits.push(`Multi-platform explorer (${platforms.length} systems played)`);
	} else {
		traits.push(`${topGenre} devotee (${genres[0]?.count ?? 0} ${topGenre} completions)`);
	}

	if (avgMinutes >= 1200) {
		traits.push(`Long-haul voyager (${formatMinutes(avgMinutes)} avg per game)`);
	} else if (totalGames >= 20) {
		traits.push(`Relentless finisher (${totalGames} credits rolled)`);
	} else {
		traits.push(`Focused curator (${totalHours}h logged)`);
	}

	if (totalGames >= 20 && averages.strongestCategory === 'Presentation') {
		return {
			title: 'The Prestige Completionist',
			tagline:
				'You rolled credits all year long with an unerring eye for atmosphere, art direction, and unforgettable worlds.',
			traits,
			highlights,
		};
	}

	if (avgMinutes >= 1500) {
		return {
			title: 'The Grand Odyssey Architect',
			tagline: 'Short detours are fine, but you live for sprawling worlds you can sink dozens of hours into.',
			traits,
			highlights,
		};
	}

	if (releaseSpanYears >= 20) {
		return {
			title: 'The Era-Hopping Archivist',
			tagline: 'From retro legends to brand-new releases, you treat all of gaming history as your playground.',
			traits,
			highlights,
		};
	}

	return {
		title: `The ${topGenre} Virtuoso`,
		tagline: `${topGenre} led your year, anchored by sharp taste and a steady pace from January to December.`,
		traits,
		highlights,
	};
}

export function computeWrappedSummary(allGames: Game[], year = WRAPPED_YEAR): WrappedSummary {
	const datedGames: Array<{ game: Game; parsed: ParsedCompletionDate }> = [];
	for (const game of allGames) {
		if (game.status !== 'Completed') continue;
		const parsed = parseCompletionDate(game.finishedDate);
		if (!parsed || parsed.year !== year) continue;
		datedGames.push({ game, parsed });
	}

	datedGames.sort(
		(a, b) =>
			a.parsed.timestamp - b.parsed.timestamp ||
			(a.game.completionOrder ?? 0) - (b.game.completionOrder ?? 0) ||
			a.game.title.localeCompare(b.game.title)
	);

	const games = datedGames.map((entry) => entry.game);
	const totalGames = games.length;

	let totalMinutes = 0;
	let dlcCount = 0;
	let coOpCount = 0;

	let scoreSum = 0;
	let scoreCount = 0;
	let presSum = 0;
	let presCount = 0;
	let storySum = 0;
	let storyCount = 0;
	let gpSum = 0;
	let gpCount = 0;

	const months: WrappedMonthStat[] = MONTH_SHORT.map((shortLabel, idx) => ({
		month: idx,
		shortLabel,
		fullLabel: MONTH_FULL[idx],
		count: 0,
		minutes: 0,
		formattedTime: '0h',
		games: [],
	}));

	let longest: WrappedSuperlatives['longest'] = null;
	let shortest: WrappedSuperlatives['shortest'] = null;
	let oldestRelease: WrappedSuperlatives['oldestRelease'] = null;
	let oldestYear: number | null = null;
	let newestYear: number | null = null;
	const perfectPresentation: Game[] = [];

	for (const { game, parsed } of datedGames) {
		const mins = parsePlaytimeToMinutes(game.playtime);
		totalMinutes += mins;
		if (game.dlc === 'Yes') dlcCount += 1;
		if (game.coOp === 'Yes') coOpCount += 1;

		if (game.score !== null) {
			scoreSum += game.score;
			scoreCount += 1;
		}
		if (game.ratingPresentation !== null) {
			presSum += game.ratingPresentation;
			presCount += 1;
			if (game.ratingPresentation === 10) {
				perfectPresentation.push(game);
			}
		}
		if (game.ratingStory !== null) {
			storySum += game.ratingStory;
			storyCount += 1;
		}
		if (game.ratingGameplay !== null) {
			gpSum += game.ratingGameplay;
			gpCount += 1;
		}

		const bucket = months[parsed.month];
		if (bucket) {
			bucket.count += 1;
			bucket.minutes += mins;
			bucket.games.push(game);
		}

		if (mins > 0) {
			if (!longest || mins > longest.minutes) {
				longest = { game, minutes: mins, formattedTime: formatMinutes(mins) };
			}
			if (!shortest || mins < shortest.minutes) {
				shortest = { game, minutes: mins, formattedTime: formatMinutes(mins) };
			}
		}

		if (game.year && game.year > 1970) {
			if (oldestYear === null || game.year < oldestYear) {
				oldestYear = game.year;
				oldestRelease = { game, ageYears: Math.max(0, year - game.year) };
			}
			if (newestYear === null || game.year > newestYear) {
				newestYear = game.year;
			}
		}
	}

	for (const m of months) {
		m.formattedTime = formatMinutes(m.minutes);
	}

	let backToBackPair: WrappedSuperlatives['backToBackPair'] = null;
	for (let i = 1; i < datedGames.length; i++) {
		const prev = datedGames[i - 1];
		const curr = datedGames[i];
		const daysApart = Math.round((curr.parsed.timestamp - prev.parsed.timestamp) / 86_400_000);
		if (daysApart >= 0 && (!backToBackPair || daysApart < backToBackPair.daysApart)) {
			backToBackPair = { first: prev.game, second: curr.game, daysApart };
		}
	}

	const maxMonthCount = Math.max(0, ...months.map((m) => m.count));
	const peakMonths = maxMonthCount > 0 ? months.filter((m) => m.count === maxMonthCount) : [];

	let busiestHoursMonth: WrappedMonthStat | null = null;
	for (const m of months) {
		if (m.minutes > 0 && (!busiestHoursMonth || m.minutes > busiestHoursMonth.minutes)) {
			busiestHoursMonth = m;
		}
	}

	const sortedByRating = [...games].sort(
		(a, b) =>
			(b.score ?? -1) - (a.score ?? -1) ||
			tierRank(a.tier) - tierRank(b.tier) ||
			parsePlaytimeToMinutes(b.playtime) - parsePlaytimeToMinutes(a.playtime) ||
			a.title.localeCompare(b.title)
	);

	const topScore = sortedByRating[0]?.score ?? null;
	const crownJewels =
		topScore !== null ? sortedByRating.filter((g) => g.score === topScore).slice(0, 6) : sortedByRating.slice(0, 4);

	const tierCounts = new Map<TierValue, number>();
	for (const game of games) {
		if (game.tier) {
			tierCounts.set(game.tier, (tierCounts.get(game.tier) ?? 0) + 1);
		}
	}

	const tiers: WrappedTierStat[] = TIER_VALUES.filter((t) => (tierCounts.get(t) ?? 0) > 0).map((tier) => {
		const count = tierCounts.get(tier) ?? 0;
		return {
			tier,
			letter: tier.charAt(0),
			label: getTierDisplayName(tier).replace(/^[A-Z]\s*-\s*/, ''),
			count,
			percent: totalGames > 0 ? Math.round((count / totalGames) * 100) : 0,
		};
	});

	const avgScore = scoreCount > 0 ? round1(scoreSum / scoreCount) : 0;
	const avgPres = presCount > 0 ? round1(presSum / presCount) : 0;
	const avgStory = storyCount > 0 ? round1(storySum / storyCount) : 0;
	const avgGp = gpCount > 0 ? round1(gpSum / gpCount) : 0;

	let strongestCategory: WrappedAverages['strongestCategory'] = 'Presentation';
	if (avgStory >= avgPres && avgStory >= avgGp && avgStory > avgPres) {
		strongestCategory = 'Story';
	} else if (avgGp > avgPres && avgGp > avgStory) {
		strongestCategory = 'Gameplay';
	}

	const averages: WrappedAverages = {
		score: avgScore,
		presentation: avgPres,
		story: avgStory,
		gameplay: avgGp,
		strongestCategory,
	};

	const avgMinutes = totalGames > 0 ? Math.round(totalMinutes / totalGames) : 0;
	const totalHours = Math.round(totalMinutes / 60);
	const fullDaysPlayed = round1(totalMinutes / 1440);
	const genres = buildCategoryStats(games, (g) => g.genre, totalGames);
	const platforms = buildCategoryStats(games, (g) => g.platform, totalGames);
	const spanYears = oldestYear !== null && newestYear !== null ? Math.max(0, newestYear - oldestYear) : 0;

	const personaHighlights = buildPersonaHighlights(
		crownJewels,
		perfectPresentation,
		longest,
		oldestRelease,
		games[games.length - 1] ?? null,
		sortedByRating.slice(0, 5)
	);

	const persona = computePersona(
		totalGames,
		totalHours,
		avgMinutes,
		genres,
		platforms,
		averages,
		spanYears,
		perfectPresentation.length,
		personaHighlights
	);

	const marathons = detectMarathons(datedGames);

	return {
		year,
		games,
		totalGames,
		totalMinutes,
		totalHours,
		formattedTotalTime: formatMinutes(totalMinutes),
		avgMinutes,
		formattedAvgTime: formatMinutes(avgMinutes),
		fullDaysPlayed,
		dlcCount,
		coOpCount,
		firstGame: games[0] ?? null,
		lastGame: games[games.length - 1] ?? null,
		genres,
		platforms,
		releaseYearSpan: {
			oldestYear,
			newestYear,
			spanYears,
		},
		months,
		peakMonths,
		busiestHoursMonth,
		topGames: sortedByRating.slice(0, 5),
		crownJewels,
		tiers,
		averages,
		superlatives: {
			longest,
			shortest,
			oldestRelease,
			perfectPresentation,
			backToBackPair,
		},
		marathons,
		persona,
	};
}
