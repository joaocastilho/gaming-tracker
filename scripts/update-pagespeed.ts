import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface PageSpeedScores {
	performance: number;
	accessibility: number;
	bestPractices: number;
	seo: number;
}

export interface PageSpeedReport {
	mobile: PageSpeedScores;
	desktop: PageSpeedScores;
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
	updatedAt: string;
}

interface Palette {
	cardBg: string;
	cardBorder: string;
	divider: string;
	title: string;
	muted: string;
	label: string;
	pillBg: string;
	pillBorder: string;
	pillText: string;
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
		pillBg: '#161b22',
		pillBorder: '#30363d',
		pillText: '#e6edf3',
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
		pillBg: '#f6f8fa',
		pillBorder: '#d0d7de',
		pillText: '#1f2328',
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
	if (!isRecord(payload)) {
		throw new Error('Invalid PageSpeed payload: expected object with categories');
	}
	const rawCategories = isRecord(payload.lighthouseResult) ? payload.lighthouseResult.categories : payload.categories;
	if (!isRecord(rawCategories)) {
		throw new Error('Invalid PageSpeed payload: missing categories');
	}
	return {
		performance: readCategoryScore(rawCategories, 'performance'),
		accessibility: readCategoryScore(rawCategories, 'accessibility'),
		bestPractices: readCategoryScore(rawCategories, 'best-practices'),
		seo: readCategoryScore(rawCategories, 'seo'),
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

function renderStrategyRow(
	strategyLabel: 'Mobile' | 'Desktop',
	scores: PageSpeedScores,
	ringY: number,
	palette: Palette,
	fontFamily: string
): string {
	const radius = 22;
	const circumference = 2 * Math.PI * radius;
	const labelY = ringY + 40;
	const pillY = ringY - 12;

	const metrics: Array<{ label: string; score: number; cx: number }> = [
		{ label: 'Performance', score: scores.performance, cx: 158 },
		{ label: 'Accessibility', score: scores.accessibility, cx: 268 },
		{ label: 'Best Practices', score: scores.bestPractices, cx: 378 },
		{ label: 'SEO', score: scores.seo, cx: 488 },
	];

	const pill = [
		`  <g aria-label="${strategyLabel} audit">`,
		`    <rect x="18" y="${pillY}" width="74" height="24" rx="12" fill="${palette.pillBg}" stroke="${palette.pillBorder}" />`,
		`    <text x="55" y="${ringY + 4}" text-anchor="middle" fill="${palette.pillText}" font-family="${fontFamily}" font-size="11.5" font-weight="600">${strategyLabel}</text>`,
		'  </g>',
	].join('\n');

	const gauges = metrics
		.map(({ label, score, cx }) => {
			const clamped = Math.max(0, Math.min(100, Math.round(score)));
			const { stroke, text, fill } = ringColors(clamped, palette);
			const dashOffset = (circumference * (1 - clamped / 100)).toFixed(2);
			const dashArray = circumference.toFixed(2);

			return [
				`  <g aria-label="${strategyLabel} ${escapeXml(label)}: ${clamped} out of 100">`,
				`    <circle cx="${cx}" cy="${ringY}" r="${radius}" fill="${fill}" fill-opacity="0.10" stroke="${stroke}" stroke-opacity="0.22" stroke-width="4" />`,
				`    <circle cx="${cx}" cy="${ringY}" r="${radius}" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 ${cx} ${ringY})" />`,
				`    <text x="${cx}" y="${ringY + 5}" text-anchor="middle" fill="${text}" font-family="${fontFamily}" font-size="14.5" font-weight="700">${clamped}</text>`,
				`    <text x="${cx}" y="${labelY}" text-anchor="middle" fill="${palette.label}" font-family="${fontFamily}" font-size="11.5" font-weight="500">${escapeXml(label)}</text>`,
				'  </g>',
			].join('\n');
		})
		.join('\n');

	return `${pill}\n${gauges}`;
}

export function renderPageSpeedSvg(report: PageSpeedReport, options: RenderSvgOptions): string {
	const palette = PALETTES[options.theme];
	const updatedLabel = `Updated ${escapeXml(options.updatedAt)}`;
	const fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

	const mobileRow = renderStrategyRow('Mobile', report.mobile, 78, palette, fontFamily);
	const desktopRow = renderStrategyRow('Desktop', report.desktop, 178, palette, fontFamily);

	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="240" viewBox="0 0 560 240" role="img" aria-labelledby="psi-title psi-desc">`,
		`  <title id="psi-title">Google PageSpeed Insights (Mobile &amp; Desktop)</title>`,
		`  <desc id="psi-desc">Mobile: Performance ${report.mobile.performance}, Accessibility ${report.mobile.accessibility}, Best Practices ${report.mobile.bestPractices}, SEO ${report.mobile.seo}. Desktop: Performance ${report.desktop.performance}, Accessibility ${report.desktop.accessibility}, Best Practices ${report.desktop.bestPractices}, SEO ${report.desktop.seo}.</desc>`,
		`  <rect x="0.5" y="0.5" width="559" height="239" rx="10" fill="${palette.cardBg}" stroke="${palette.cardBorder}" />`,
		`  <line x1="1" y1="38" x2="559" y2="38" stroke="${palette.divider}" />`,
		`  <text x="18" y="24" fill="${palette.title}" font-family="${fontFamily}" font-size="12.5" font-weight="600">Google PageSpeed Insights</text>`,
		`  <text x="542" y="24" text-anchor="end" fill="${palette.muted}" font-family="${fontFamily}" font-size="11.5" font-weight="400">${updatedLabel}</text>`,
		mobileRow,
		`  <line x1="18" y1="138" x2="542" y2="138" stroke="${palette.divider}" />`,
		desktopRow,
		'</svg>',
		'',
	].join('\n');
}

async function fetchViaPageSpeedApi(
	targetUrl: string,
	strategy: PageSpeedStrategy,
	apiKey: string
): Promise<PageSpeedScores> {
	const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
	endpoint.searchParams.set('url', targetUrl);
	endpoint.searchParams.set('strategy', strategy);
	endpoint.searchParams.set('key', apiKey);
	for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) {
		endpoint.searchParams.append('category', category);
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
				throw new Error(`PageSpeed API (${strategy}) returned ${response.status}: ${body.slice(0, 300)}`);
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

async function runViaLighthouseCli(targetUrl: string, strategy: PageSpeedStrategy): Promise<PageSpeedScores> {
	const outputPath = join(tmpdir(), `lighthouse-${strategy}-${Date.now()}.json`);
	const args = [
		'bunx',
		'--yes',
		'lighthouse',
		targetUrl,
		'--only-categories=performance,accessibility,best-practices,seo',
		'--output=json',
		`--output-path=${outputPath}`,
		'--quiet',
		'--chrome-flags=--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage',
	];
	if (strategy === 'desktop') {
		args.push('--preset=desktop');
	}

	try {
		const proc = Bun.spawn(args, {
			stdout: 'pipe',
			stderr: 'pipe',
		});
		const exitCode = await proc.exited;
		if (exitCode !== 0) {
			const stderr = await new Response(proc.stderr).text();
			throw new Error(`Lighthouse (${strategy}) exited with ${exitCode}: ${stderr.slice(0, 400)}`);
		}
		const raw = await readFile(outputPath, 'utf8');
		const json: unknown = JSON.parse(raw);
		return extractPageSpeedScores(json);
	} finally {
		await rm(outputPath, { force: true }).catch(() => {});
	}
}

async function collectScores(
	targetUrl: string,
	strategy: PageSpeedStrategy,
	apiKey?: string
): Promise<PageSpeedScores> {
	if (apiKey) {
		return fetchViaPageSpeedApi(targetUrl, strategy, apiKey);
	}
	return runViaLighthouseCli(targetUrl, strategy);
}

export async function writePageSpeedAssets(
	outDir: string,
	report: PageSpeedReport,
	meta: { url: string; updatedAt: string; source: 'pagespeed-api' | 'lighthouse-cli' }
): Promise<void> {
	await mkdir(outDir, { recursive: true });

	const badges: Array<[string, ShieldsEndpointBadge]> = [
		['mobile-performance.json', buildShieldsBadge('Performance', report.mobile.performance)],
		['mobile-accessibility.json', buildShieldsBadge('Accessibility', report.mobile.accessibility)],
		['mobile-best-practices.json', buildShieldsBadge('Best Practices', report.mobile.bestPractices)],
		['mobile-seo.json', buildShieldsBadge('SEO', report.mobile.seo)],
		['desktop-performance.json', buildShieldsBadge('Performance', report.desktop.performance)],
		['desktop-accessibility.json', buildShieldsBadge('Accessibility', report.desktop.accessibility)],
		['desktop-best-practices.json', buildShieldsBadge('Best Practices', report.desktop.bestPractices)],
		['desktop-seo.json', buildShieldsBadge('SEO', report.desktop.seo)],
	];

	await Promise.all([
		...badges.map(([filename, data]) =>
			writeFile(join(outDir, filename), `${JSON.stringify(data, null, 2)}\n`, 'utf8')
		),
		writeFile(
			join(outDir, 'pagespeed-dark.svg'),
			renderPageSpeedSvg(report, { theme: 'dark', updatedAt: meta.updatedAt }),
			'utf8'
		),
		writeFile(
			join(outDir, 'pagespeed-light.svg'),
			renderPageSpeedSvg(report, { theme: 'light', updatedAt: meta.updatedAt }),
			'utf8'
		),
		writeFile(join(outDir, 'scores.json'), `${JSON.stringify({ ...meta, ...report }, null, 2)}\n`, 'utf8'),
	]);
}

async function main(): Promise<void> {
	const url = process.env.PAGESPEED_URL?.trim() || 'https://gaming-tracker.pages.dev';
	const outDir = process.env.PAGESPEED_OUT_DIR?.trim() || '.pagespeed-out';
	const apiKey = process.env.PAGESPEED_API_KEY?.trim() || undefined;
	const updatedAt = new Date().toISOString().slice(0, 10);
	const source = apiKey ? 'pagespeed-api' : 'lighthouse-cli';

	const mobile = await collectScores(url, 'mobile', apiKey);
	const desktop = await collectScores(url, 'desktop', apiKey);
	const report: PageSpeedReport = { mobile, desktop };

	await writePageSpeedAssets(outDir, report, { url, updatedAt, source });

	process.stdout.write(
		`PageSpeed (${source}) for ${url}\n` +
			`  Mobile:  Performance=${mobile.performance}, Accessibility=${mobile.accessibility}, Best Practices=${mobile.bestPractices}, SEO=${mobile.seo}\n` +
			`  Desktop: Performance=${desktop.performance}, Accessibility=${desktop.accessibility}, Best Practices=${desktop.bestPractices}, SEO=${desktop.seo}\n`
	);
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exit(1);
	});
}
