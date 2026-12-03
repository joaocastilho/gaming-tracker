import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface PageSpeedScores {
	performance: number;
	accessibility: number;
	bestPractices: number;
	seo: number;
}

export type PageSpeedStrategy = 'mobile' | 'desktop';
export type SvgTheme = 'dark' | 'light';
export type ShieldsColor = 'brightgreen' | 'orange' | 'red';

export interface ShieldsEndpointBadge {
	schemaVersion: 1;
	label: string;
	message: string;
	color: ShieldsColor;
	namedLogo: string;
	logoColor: string;
}

export interface RenderSvgOptions {
	theme: SvgTheme;
	strategy: PageSpeedStrategy;
	updatedAt: string;
}

interface Palette {
	cardBg: string;
	cardBorder: string;
	divider: string;
	title: string;
	muted: string;
	label: string;
	goodStroke: string;
	goodText: string;
	goodFill: string;
	warnStroke: string;
	warnText: string;
	warnFill: string;
	badStroke: string;
	badText: string;
	badFill: string;
}

const PALETTES: Record<SvgTheme, Palette> = {
	dark: {
		cardBg: '#0d1117',
		cardBorder: '#30363d',
		divider: '#21262d',
		title: '#e6edf3',
		muted: '#8b949e',
		label: '#c9d1d9',
		goodStroke: '#0cce6b',
		goodText: '#0cce6b',
		goodFill: '#0cce6b',
		warnStroke: '#ffa400',
		warnText: '#ffa400',
		warnFill: '#ffa400',
		badStroke: '#ff4e42',
		badText: '#ff4e42',
		badFill: '#ff4e42',
	},
	light: {
		cardBg: '#ffffff',
		cardBorder: '#d0d7de',
		divider: '#d8dee4',
		title: '#1f2328',
		muted: '#656d76',
		label: '#24292f',
		goodStroke: '#008800',
		goodText: '#006600',
		goodFill: '#0cce6b',
		warnStroke: '#c76b00',
		warnText: '#9e5400',
		warnFill: '#ffa400',
		badStroke: '#cc0000',
		badText: '#b30000',
		badFill: '#ff4e42',
	},
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function readCategoryScore(categories: Record<string, unknown>, key: string): number {
	const entry = categories[key];
	if (!isRecord(entry) || typeof entry.score !== 'number' || Number.isNaN(entry.score)) {
		throw new Error(`Missing or invalid PageSpeed category score for "${key}"`);
	}
	return Math.max(0, Math.min(100, Math.round(entry.score * 100)));
}

export function extractPageSpeedScores(payload: unknown): PageSpeedScores {
	if (!isRecord(payload) || !isRecord(payload.lighthouseResult) || !isRecord(payload.lighthouseResult.categories)) {
		throw new Error('Invalid PageSpeed Insights response: missing lighthouseResult.categories');
	}
	const { categories } = payload.lighthouseResult;
	return {
		performance: readCategoryScore(categories, 'performance'),
		accessibility: readCategoryScore(categories, 'accessibility'),
		bestPractices: readCategoryScore(categories, 'best-practices'),
		seo: readCategoryScore(categories, 'seo'),
	};
}

export function scoreToShieldsColor(score: number): ShieldsColor {
	if (score >= 90) return 'brightgreen';
	if (score >= 50) return 'orange';
	return 'red';
}

export function buildShieldsBadge(label: string, score: number): ShieldsEndpointBadge {
	const clamped = Math.max(0, Math.min(100, Math.round(score)));
	return {
		schemaVersion: 1,
		label,
		message: `${clamped}/100`,
		color: scoreToShieldsColor(clamped),
		namedLogo: 'lighthouse',
		logoColor: 'white',
	};
}

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function ringColors(score: number, palette: Palette): { stroke: string; text: string; fill: string } {
	if (score >= 90) return { stroke: palette.goodStroke, text: palette.goodText, fill: palette.goodFill };
	if (score >= 50) return { stroke: palette.warnStroke, text: palette.warnText, fill: palette.warnFill };
	return { stroke: palette.badStroke, text: palette.badText, fill: palette.badFill };
}

export function renderPageSpeedSvg(scores: PageSpeedScores, options: RenderSvgOptions): string {
	const palette = PALETTES[options.theme];
	const strategyLabel = options.strategy === 'desktop' ? 'Desktop' : 'Mobile';
	const updatedLabel = `Updated ${escapeXml(options.updatedAt)}`;
	const fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

	const radius = 26;
	const circumference = 2 * Math.PI * radius;
	const ringY = 86;
	const labelY = 134;

	const metrics: Array<{ label: string; score: number; cx: number }> = [
		{ label: 'Performance', score: scores.performance, cx: 76 },
		{ label: 'Accessibility', score: scores.accessibility, cx: 198 },
		{ label: 'Best Practices', score: scores.bestPractices, cx: 322 },
		{ label: 'SEO', score: scores.seo, cx: 444 },
	];

	const gauges = metrics
		.map(({ label, score, cx }) => {
			const clamped = Math.max(0, Math.min(100, Math.round(score)));
			const { stroke, text, fill } = ringColors(clamped, palette);
			const dashOffset = (circumference * (1 - clamped / 100)).toFixed(2);
			const dashArray = circumference.toFixed(2);

			return [
				`  <g aria-label="${escapeXml(label)}: ${clamped} out of 100">`,
				`    <circle cx="${cx}" cy="${ringY}" r="${radius}" fill="${fill}" fill-opacity="0.10" stroke="${stroke}" stroke-opacity="0.22" stroke-width="4.5" />`,
				`    <circle cx="${cx}" cy="${ringY}" r="${radius}" fill="none" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 ${cx} ${ringY})" />`,
				`    <text x="${cx}" y="${ringY + 6}" text-anchor="middle" fill="${text}" font-family="${fontFamily}" font-size="17" font-weight="700">${clamped}</text>`,
				`    <text x="${cx}" y="${labelY}" text-anchor="middle" fill="${palette.label}" font-family="${fontFamily}" font-size="12" font-weight="500">${escapeXml(label)}</text>`,
				'  </g>',
			].join('\n');
		})
		.join('\n');

	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="520" height="156" viewBox="0 0 520 156" role="img" aria-labelledby="psi-title psi-desc">`,
		`  <title id="psi-title">Google PageSpeed Insights (${strategyLabel})</title>`,
		`  <desc id="psi-desc">Performance ${scores.performance}, Accessibility ${scores.accessibility}, Best Practices ${scores.bestPractices}, SEO ${scores.seo}</desc>`,
		`  <rect x="0.5" y="0.5" width="519" height="155" rx="10" fill="${palette.cardBg}" stroke="${palette.cardBorder}" />`,
		`  <line x1="1" y1="38" x2="519" y2="38" stroke="${palette.divider}" />`,
		`  <text x="18" y="24" fill="${palette.title}" font-family="${fontFamily}" font-size="12.5" font-weight="600">Google PageSpeed Insights · ${strategyLabel}</text>`,
		`  <text x="502" y="24" text-anchor="end" fill="${palette.muted}" font-family="${fontFamily}" font-size="11.5" font-weight="400">${updatedLabel}</text>`,
		gauges,
		'</svg>',
		'',
	].join('\n');
}

async function fetchPageSpeedScores(
	targetUrl: string,
	strategy: PageSpeedStrategy,
	apiKey?: string
): Promise<PageSpeedScores> {
	const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
	endpoint.searchParams.set('url', targetUrl);
	endpoint.searchParams.set('strategy', strategy);
	for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) {
		endpoint.searchParams.append('category', category);
	}
	if (apiKey) {
		endpoint.searchParams.set('key', apiKey);
	}

	const maxAttempts = 3;
	let lastError: unknown;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			const response = await fetch(endpoint, {
				headers: { accept: 'application/json' },
			});
			if (!response.ok) {
				const body = await response.text().catch(() => '');
				throw new Error(`PageSpeed API returned ${response.status}: ${body.slice(0, 300)}`);
			}
			const json: unknown = await response.json();
			return extractPageSpeedScores(json);
		} catch (error: unknown) {
			lastError = error;
			if (attempt < maxAttempts) {
				await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
			}
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function writePageSpeedAssets(
	outDir: string,
	scores: PageSpeedScores,
	meta: { url: string; strategy: PageSpeedStrategy; updatedAt: string }
): Promise<void> {
	await mkdir(outDir, { recursive: true });

	const badges: Array<[string, ShieldsEndpointBadge]> = [
		['performance.json', buildShieldsBadge('Performance', scores.performance)],
		['accessibility.json', buildShieldsBadge('Accessibility', scores.accessibility)],
		['best-practices.json', buildShieldsBadge('Best Practices', scores.bestPractices)],
		['seo.json', buildShieldsBadge('SEO', scores.seo)],
	];

	await Promise.all([
		...badges.map(([filename, data]) =>
			writeFile(join(outDir, filename), `${JSON.stringify(data, null, 2)}\n`, 'utf8')
		),
		writeFile(
			join(outDir, 'pagespeed-dark.svg'),
			renderPageSpeedSvg(scores, { theme: 'dark', strategy: meta.strategy, updatedAt: meta.updatedAt }),
			'utf8'
		),
		writeFile(
			join(outDir, 'pagespeed-light.svg'),
			renderPageSpeedSvg(scores, { theme: 'light', strategy: meta.strategy, updatedAt: meta.updatedAt }),
			'utf8'
		),
		writeFile(join(outDir, 'scores.json'), `${JSON.stringify({ ...meta, scores }, null, 2)}\n`, 'utf8'),
	]);
}

async function main(): Promise<void> {
	const url = process.env.PAGESPEED_URL?.trim() || 'https://gaming-tracker.pages.dev';
	const rawStrategy = process.env.PAGESPEED_STRATEGY?.trim().toLowerCase();
	const strategy: PageSpeedStrategy = rawStrategy === 'desktop' ? 'desktop' : 'mobile';
	const outDir = process.env.PAGESPEED_OUT_DIR?.trim() || '.pagespeed-out';
	const apiKey = process.env.PAGESPEED_API_KEY?.trim() || undefined;
	const updatedAt = new Date().toISOString().slice(0, 10);

	const scores = await fetchPageSpeedScores(url, strategy, apiKey);
	await writePageSpeedAssets(outDir, scores, { url, strategy, updatedAt });

	process.stdout.write(
		`PageSpeed (${strategy}) for ${url}: Performance=${scores.performance}, Accessibility=${scores.accessibility}, Best Practices=${scores.bestPractices}, SEO=${scores.seo}\n`
	);
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exit(1);
	});
}
