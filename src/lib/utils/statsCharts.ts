import type { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import type {} from 'chartjs-plugin-datalabels';

import type { Game } from '#lib/types/game.js';
import { type ColorTheme, getGenreChartColor } from '#lib/utils/colorConstants.js';
import { formatMinutes, parsePlaytimeToMinutes } from '#lib/utils/playtimeUtils.js';
import { computeGenreStats, computeScoreDistribution } from '#lib/utils/statsUtils.js';
import { TIER_BAR_COLORS, TIER_BG_COLORS, TIER_LETTERS, TIER_ORDER } from '#lib/utils/tierUtils.js';

const PLAYTIME_BUCKETS = [
	{ label: '0-5h', min: 0, max: 300 },
	{ label: '5-10h', min: 301, max: 600 },
	{ label: '10-20h', min: 601, max: 1200 },
	{ label: '20-40h', min: 1201, max: 2400 },
	{ label: '40h+', min: 2401, max: Infinity },
] as const;

const PLAYTIME_COLORS = ['#14b8a6', '#10b981', '#ff5533', '#f59e0b', '#e11d48'];
const PLAYTIME_BGS = [
	'rgba(20,184,166,0.22)',
	'rgba(16,185,129,0.22)',
	'rgba(255,85,51,0.22)',
	'rgba(245,158,11,0.22)',
	'rgba(225,29,72,0.22)',
];

const SCORE_COLORS = ['#64748b', '#14b8a6', '#f59e0b', '#ff7357', '#ff5533'];
const SCORE_BGS = [
	'rgba(100,116,139,0.2)',
	'rgba(20,184,166,0.2)',
	'rgba(245,158,11,0.22)',
	'rgba(255,115,87,0.22)',
	'rgba(255,85,51,0.24)',
];

export interface ChartConfig {
	data: ChartData;
	options: ChartOptions<'bar'>;
}

function labelColor(theme: ColorTheme): string {
	return theme === 'dark' ? '#f3f5f8' : '#0f131a';
}

function tickColor(theme: ColorTheme): string {
	return theme === 'dark' ? '#9fa8b8' : '#475061';
}

export function buildTierChart(games: Game[], theme: ColorTheme = 'dark'): ChartConfig {
	const completed = games.filter((game) => game.status === 'Completed');
	const counts: number[] = TIER_ORDER.map((tier) => completed.filter((game) => game.tier === tier).length);
	return {
		data: {
			labels: [...TIER_LETTERS],
			datasets: [
				{
					label: 'Games',
					data: counts,
					backgroundColor: TIER_BG_COLORS,
					borderColor: TIER_BAR_COLORS,
					borderWidth: 2,
					borderRadius: 5,
					clip: false as const,
				},
			],
		},
		options: {
			indexAxis: 'y' as const,
			clip: false,
			plugins: {
				legend: { display: false },
				datalabels: {
					color: labelColor(theme),
					font: { weight: 'bold' as const, size: 14 },
					anchor: 'end' as const,
					align: 'end' as const,
					offset: 6,
					formatter: (value: number) => value || '',
				},
				tooltip: {
					callbacks: {
						label: (item: TooltipItem<'bar'>) => `${item.raw} game${Number(item.raw) !== 1 ? 's' : ''}`,
					},
				},
			},
			layout: { padding: { right: 40 } },
			scales: {
				x: { grid: { display: false }, ticks: { display: false }, beginAtZero: true },
				y: {
					grid: { display: false },
					ticks: { color: labelColor(theme), font: { size: 14, weight: 'bold' as const } },
				},
			},
		},
	};
}

export function buildGenreChart(games: Game[], theme: ColorTheme): ChartConfig {
	const genreStats = computeGenreStats(games);
	const colors = genreStats.map((genre) => getGenreChartColor(genre.name, theme));
	return {
		data: {
			labels: genreStats.map((genre) => genre.name),
			datasets: [
				{
					label: 'Games',
					data: genreStats.map((genre) => genre.count),
					backgroundColor: colors.map((color) => `${color}44`),
					borderColor: colors,
					borderWidth: 2,
					borderRadius: 5,
					clip: false as const,
				},
			],
		},
		options: {
			indexAxis: 'y' as const,
			plugins: {
				legend: { display: false },
				datalabels: {
					color: labelColor(theme),
					font: { weight: 'bold' as const, size: 13 },
					anchor: 'end' as const,
					align: 'end' as const,
					offset: 6,
					formatter: (value: number) => value || '',
				},
				tooltip: {
					callbacks: {
						label: (item: TooltipItem<'bar'>) => {
							const genre = genreStats.find((entry) => entry.name === item.label);
							if (!genre) return `${item.raw} games`;
							const score = genre.ratedCount > 0 ? ` · avg ${genre.averageScore}/20` : '';
							return `${genre.count} games · ${genre.percentage}% of completed${score}`;
						},
					},
				},
			},
			layout: { padding: { right: 40 } },
			scales: {
				x: { grid: { display: false }, ticks: { display: false }, beginAtZero: true },
				y: {
					grid: { display: false },
					ticks: {
						autoSkip: false,
						color: tickColor(theme),
						font: { size: 12 },
						padding: 8,
					},
				},
			},
		},
	};
}

export function buildPlaytimeChart(games: Game[], theme: ColorTheme = 'dark'): ChartConfig {
	const completed = games.filter((game) => game.status === 'Completed');
	const playtimeCounts = PLAYTIME_BUCKETS.map(
		(b) => completed.filter((g) => playtimeOf(g) >= b.min && playtimeOf(g) <= b.max).length
	);
	const playtimeTotals = PLAYTIME_BUCKETS.map((b) =>
		completed.filter((g) => playtimeOf(g) >= b.min && playtimeOf(g) <= b.max).reduce((s, g) => s + playtimeOf(g), 0)
	);

	return {
		data: {
			labels: PLAYTIME_BUCKETS.map((b) => b.label),
			datasets: [
				{
					label: 'Games',
					data: playtimeCounts,
					backgroundColor: PLAYTIME_BGS,
					borderColor: PLAYTIME_COLORS,
					borderWidth: 2,
					borderRadius: 5,
				},
			],
		},
		options: {
			plugins: {
				legend: { display: false },
				datalabels: {
					color: labelColor(theme),
					font: { weight: 'bold' as const, size: 13 },
					anchor: 'end' as const,
					align: 'end' as const,
					offset: 4,
					formatter: (value: number) => value || '',
				},
				tooltip: {
					callbacks: {
						label: (item: TooltipItem<'bar'>) => {
							const count = Number(item.raw);
							const idx = item.dataIndex;
							const totalMins = playtimeTotals[idx] ?? 0;
							const hoursLabel = totalMins ? ` · ${formatMinutes(totalMins)} total` : '';
							return `${count} game${count !== 1 ? 's' : ''}${hoursLabel}`;
						},
					},
				},
			},
			layout: { padding: { top: 22 } },
			scales: {
				x: {
					grid: { display: false },
					ticks: { color: tickColor(theme), font: { size: 12, weight: 'bold' as const } },
				},
				y: { grid: { display: false }, ticks: { display: false }, beginAtZero: true },
			},
		},
	};
}

export function buildScoreChart(games: Game[], theme: ColorTheme = 'dark'): ChartConfig {
	const scoreDistribution = computeScoreDistribution(games);
	return {
		data: {
			labels: scoreDistribution.map((band) => band.label),
			datasets: [
				{
					label: 'Games',
					data: scoreDistribution.map((band) => band.count),
					backgroundColor: SCORE_BGS,
					borderColor: SCORE_COLORS,
					borderWidth: 2,
					borderRadius: 6,
					clip: false as const,
				},
			],
		},
		options: {
			plugins: {
				legend: { display: false },
				datalabels: {
					color: labelColor(theme),
					font: { weight: 'bold' as const, size: 13 },
					anchor: 'end' as const,
					align: 'end' as const,
					offset: 4,
					formatter: (value: number) => value || '',
				},
				tooltip: {
					callbacks: {
						label: (item: TooltipItem<'bar'>) => {
							const band = scoreDistribution[item.dataIndex];
							if (!band) return `${item.raw} games`;
							return `${band.count} game${band.count === 1 ? '' : 's'} · ${band.percentage}% of rated games`;
						},
					},
				},
			},
			layout: { padding: { top: 22 } },
			scales: {
				x: {
					grid: { display: false },
					ticks: { color: tickColor(theme), font: { size: 12, weight: 'bold' as const } },
				},
				y: { grid: { display: false }, ticks: { display: false }, beginAtZero: true },
			},
		},
	};
}

export function buildYearChart(games: Game[], theme: ColorTheme): ChartConfig {
	const yearMap = new Map<number, number>();
	const hoursMap = new Map<number, number>();
	for (const g of games) {
		if (g.status !== 'Completed' || !g.finishedDate) continue;
		const year = new Date(g.finishedDate).getFullYear();
		yearMap.set(year, (yearMap.get(year) ?? 0) + 1);
		hoursMap.set(year, (hoursMap.get(year) ?? 0) + playtimeOf(g));
	}
	const sorted = [...yearMap.entries()].toSorted((a, b) => a[0] - b[0]);
	const labels = sorted.map(([y]) => String(y));
	const counts = sorted.map(([, c]) => c);
	const yearHours = sorted.map(([y]) => Math.round(((hoursMap.get(y) ?? 0) / 60) * 10) / 10);
	let cumulative = 0;
	const cumulData = counts.map((c) => (cumulative += c));

	return {
		data: {
			labels,
			datasets: [
				{
					type: 'bar' as const,
					label: 'Games',
					data: counts,
					backgroundColor: theme === 'dark' ? 'rgba(255,85,51,0.52)' : 'rgba(214,54,25,0.48)',
					borderColor: theme === 'dark' ? '#ff5533' : '#d63619',
					borderWidth: 1.5,
					borderRadius: 5,
					clip: false as const,
					order: 2,
					yAxisID: 'y',
					barPercentage: 0.72,
					categoryPercentage: 0.85,
					maxBarThickness: 64,
				},
				{
					type: 'line' as const,
					label: 'Cumulative',
					data: cumulData,
					borderColor: theme === 'dark' ? '#14b8a6' : '#0f766e',
					backgroundColor: 'transparent',
					borderWidth: 2,
					pointRadius: 3,
					pointBackgroundColor: theme === 'dark' ? '#2dd4bf' : '#0f766e',
					pointBorderColor: theme === 'dark' ? '#12151b' : '#ffffff',
					pointBorderWidth: 1.5,
					tension: 0.35,
					yAxisID: 'y1',
					order: 1,
					borderDash: [6, 4],
				},
			],
		},
		options: {
			plugins: {
				legend: {
					display: true,
					position: 'bottom' as const,
					labels: {
						color: tickColor(theme),
						boxWidth: 12,
						font: { size: 12 },
						padding: 12,
						usePointStyle: true,
					},
				},
				datalabels: {
					display: (ctx: { datasetIndex: number }) => ctx.datasetIndex === 0,
					color: labelColor(theme),
					font: { weight: 'bold' as const, size: 11 },
					anchor: 'end' as const,
					align: 'end' as const,
					offset: 4,
					clip: false,
					formatter: (value: number) => (value ? String(value) : ''),
				},
				tooltip: {
					mode: 'index' as const,
					intersect: false,
					callbacks: {
						label: (item: TooltipItem<'bar'>) =>
							item.datasetIndex === 0 ? `Games: ${item.raw}` : `Cumulative: ${item.raw}`,
						afterBody: (items: TooltipItem<'bar'>[]) => {
							const idx = items[0]?.dataIndex;
							if (idx == null) return '';
							const h = yearHours[idx];
							return h ? `Hours: ${h}h` : '';
						},
					},
				},
			},
			layout: { padding: { top: 22, right: 8, bottom: 0 } },
			scales: {
				x: {
					grid: { display: false },
					ticks: {
						font: { size: 11 },
						color: tickColor(theme),
						maxRotation: 45,
						minRotation: 0,
						autoSkip: false,
					},
				},
				y: {
					grid: {
						display: true,
						color: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.07)',
						drawTicks: false,
					},
					ticks: {
						display: true,
						font: { size: 11 },
						color: tickColor(theme),
						maxTicksLimit: 5,
						precision: 0,
					},
					beginAtZero: true,
					grace: '15%',
					title: { display: false },
				},
				y1: {
					position: 'right' as const,
					grid: { display: false },
					ticks: { display: false },
					beginAtZero: true,
					grace: '15%',
				},
			},
		},
	};
}

function playtimeOf(game: Game): number {
	return parsePlaytimeToMinutes(game.playtime);
}
