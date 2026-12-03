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

export interface RenderSvgOptions {
	theme: SvgTheme;
	updatedAt: string;
}

interface Palette {
	title: string;
	pillBg: string;
	pillBorder: string;
	label: string;
	goodDot: string;
	goodText: string;
	warnDot: string;
	warnText: string;
	badDot: string;
	badText: string;
}

const PALETTES: Record<SvgTheme, Palette> = {
	dark: {
		title: '#e6edf3',
		pillBg: '#161b22',
		pillBorder: '#30363d',
		label: '#c9d1d9',
		goodDot: '#0cce6b',
		goodText: '#0cce6b',
		warnDot: '#ffa400',
		warnText: '#ffa400',
		badDot: '#ff4e42',
		badText: '#ff4e42',
	},
	light: {
		title: '#1f2328',
		pillBg: '#f6f8fa',
		pillBorder: '#d0d7de',
		label: '#24292f',
		goodDot: '#008800',
		goodText: '#006600',
		warnDot: '#c76b00',
		warnText: '#9e5400',
		badDot: '#cc0000',
		badText: '#b30000',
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

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function scoreColors(score: number, palette: Palette): { dot: string; text: string } {
	if (score >= 90) return { dot: palette.goodDot, text: palette.goodText };
	if (score >= 50) return { dot: palette.warnDot, text: palette.warnText };
	return { dot: palette.badDot, text: palette.badText };
}

function renderPillRow(
	strategyLabel: 'Mobile' | 'Desktop',
	scores: PageSpeedScores,
	y: number,
	palette: Palette,
	fontFamily: string
): string {
	const items: Array<{ label: string; score: number; x: number; width: number }> = [
		{ label: 'Performance', score: scores.performance, x: 68, width: 128 },
		{ label: 'Accessibility', score: scores.accessibility, x: 204, width: 134 },
		{ label: 'Best Practices', score: scores.bestPractices, x: 346, width: 142 },
		{ label: 'SEO', score: scores.seo, x: 496, width: 86 },
	];

	const pills = items
		.map(({ label, score, x, width }) => {
			const clamped = Math.max(0, Math.min(100, Math.round(score)));
			const { dot, text } = scoreColors(clamped, palette);

			return [
				`  <g aria-label="${strategyLabel} ${escapeXml(label)}: ${clamped} out of 100">`,
				`    <rect x="${x}" y="${y}" width="${width}" height="24" rx="12" fill="${palette.pillBg}" stroke="${palette.pillBorder}" />`,
				`    <circle cx="${x + 12}" cy="${y + 12}" r="4" fill="${dot}" />`,
				`    <text x="${x + 22}" y="${y + 16}" fill="${palette.label}" font-family="${fontFamily}" font-size="11.5" font-weight="500">${escapeXml(label)}</text>`,
				`    <text x="${x + width - 10}" y="${y + 16}" text-anchor="end" fill="${text}" font-family="${fontFamily}" font-size="11.5" font-weight="700">${clamped}</text>`,
				'  </g>',
			].join('\n');
		})
		.join('\n');

	return [
		`  <text x="0" y="${y + 16}" fill="${palette.title}" font-family="${fontFamily}" font-size="12" font-weight="600">${strategyLabel}</text>`,
		pills,
	].join('\n');
}

export function renderPageSpeedSvg(report: PageSpeedReport, options: RenderSvgOptions): string {
	const palette = PALETTES[options.theme];
	const fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

	const mobileRow = renderPillRow('Mobile', report.mobile, 3, palette, fontFamily);
	const desktopRow = renderPillRow('Desktop', report.desktop, 35, palette, fontFamily);

	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="584" height="62" viewBox="0 0 584 62" role="img" aria-labelledby="psi-title psi-desc">`,
		`  <title id="psi-title">Google PageSpeed Insights — Updated ${escapeXml(options.updatedAt)}</title>`,
		`  <desc id="psi-desc">Mobile: Performance ${report.mobile.performance}, Accessibility ${report.mobile.accessibility}, Best Practices ${report.mobile.bestPractices}, SEO ${report.mobile.seo}. Desktop: Performance ${report.desktop.performance}, Accessibility ${report.desktop.accessibility}, Best Practices ${report.desktop.bestPractices}, SEO ${report.desktop.seo}.</desc>`,
		mobileRow,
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

	await Promise.all([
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
