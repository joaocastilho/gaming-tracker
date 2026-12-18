import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

type FormFactor = 'mobile' | 'desktop';
type CategoryId = 'performance' | 'accessibility' | 'best-practices' | 'seo';

interface CategoryAuditRef {
	id: string;
	weight: number;
}

interface LighthouseAuditItem {
	node?: {
		selector?: string;
		snippet?: string;
		explanation?: string;
	};
}

interface LighthouseAudit {
	id: string;
	title: string;
	score: number | null;
	displayValue?: string;
	details?: {
		items?: LighthouseAuditItem[];
	};
}

interface LighthouseReport {
	categories: Record<
		CategoryId,
		{
			score: number | null;
			auditRefs: CategoryAuditRef[];
		}
	>;
	audits: Record<string, LighthouseAudit>;
}

interface Thresholds {
	performance: number;
	accessibility: number;
	'best-practices': number;
	seo: number;
}

interface RunSummary {
	route: string;
	formFactor: FormFactor;
	scores: Record<CategoryId, number>;
	failures: string[];
}

const CONTENT_TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.webp': 'image/webp',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.woff2': 'font/woff2',
	'.txt': 'text/plain; charset=utf-8',
};

function findChromeExecutable(): string | undefined {
	const envChrome = process.env.CHROME_PATH?.trim();
	if (envChrome && existsSync(envChrome)) return envChrome;

	const candidates: string[] = [];
	if (process.platform === 'win32') {
		const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
		const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
		const localAppData = process.env.LOCALAPPDATA || '';
		candidates.push(
			join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
			join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
			join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
			join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
			join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
		);
		const pwRoot = join(localAppData, 'ms-playwright');
		if (existsSync(pwRoot)) {
			for (const entry of readdirSync(pwRoot).sort().reverse()) {
				if (entry.startsWith('chromium-')) {
					candidates.push(join(pwRoot, entry, 'chrome-win64', 'chrome.exe'));
					candidates.push(join(pwRoot, entry, 'chrome-win', 'chrome.exe'));
				}
			}
		}
	} else if (process.platform === 'darwin') {
		candidates.push(
			'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
			'/Applications/Chromium.app/Contents/MacOS/Chromium'
		);
	} else {
		candidates.push(
			'/usr/bin/google-chrome',
			'/usr/bin/google-chrome-stable',
			'/usr/bin/chromium',
			'/usr/bin/chromium-browser'
		);
	}

	return candidates.find((candidate) => existsSync(candidate));
}

function runProcess(
	command: string,
	args: string[],
	env: NodeJS.ProcessEnv
): Promise<{ code: number; stderr: string }> {
	return new Promise((resolvePromise, rejectPromise) => {
		const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
		let stderr = '';
		child.stderr?.on('data', (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.on('error', rejectPromise);
		child.on('close', (code) => {
			resolvePromise({ code: code ?? 1, stderr });
		});
	});
}

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);

function startStaticServer(distDir: string): { url: string; stop: () => void } {
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			let pathname = decodeURIComponent(url.pathname);
			if (pathname === '/') {
				pathname = '/index.html';
			}

			let filePath = resolve(distDir, `.${pathname}`);
			if (!filePath.startsWith(distDir)) {
				return new Response('Forbidden', { status: 403 });
			}

			if (!existsSync(filePath) && !extname(pathname)) {
				const routeHtml = resolve(distDir, `.${pathname}.html`);
				filePath = existsSync(routeHtml) ? routeHtml : resolve(distDir, 'index.html');
			}

			if (!existsSync(filePath)) {
				return new Response('Not Found', { status: 404 });
			}

			const ext = extname(filePath).toLowerCase();
			const headers: Record<string, string> = {
				'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
				'X-Content-Type-Options': 'nosniff',
				Vary: 'Accept-Encoding',
			};
			if (pathname.startsWith('/assets/') || pathname.startsWith('/covers/') || pathname.startsWith('/fonts/')) {
				headers['Cache-Control'] = 'public, max-age=31536000, immutable';
			} else {
				headers['Cache-Control'] = 'public, max-age=0, must-revalidate';
			}

			const acceptEncoding = req.headers.get('accept-encoding') ?? '';
			if (acceptEncoding.includes('br') && existsSync(`${filePath}.br`)) {
				headers['Content-Encoding'] = 'br';
				return new Response(Bun.file(`${filePath}.br`), { headers });
			}
			if (acceptEncoding.includes('gzip') && existsSync(`${filePath}.gz`)) {
				headers['Content-Encoding'] = 'gzip';
				return new Response(Bun.file(`${filePath}.gz`), { headers });
			}
			if (acceptEncoding.includes('gzip') && COMPRESSIBLE_EXTS.has(ext)) {
				const raw = new Uint8Array(await Bun.file(filePath).arrayBuffer());
				headers['Content-Encoding'] = 'gzip';
				return new Response(Bun.gzipSync(raw), { headers });
			}

			return new Response(Bun.file(filePath), { headers });
		},
	});

	return {
		url: `http://127.0.0.1:${server.port}`,
		stop: () => server.stop(true),
	};
}

function parseArg(name: string): string | undefined {
	const prefix = `--${name}=`;
	const match = process.argv.find((arg) => arg.startsWith(prefix));
	return match ? match.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
	return process.argv.includes(`--${name}`);
}

async function runLighthouseAudit(
	targetUrl: string,
	formFactor: FormFactor,
	chromePath: string | undefined,
	outFile: string
): Promise<LighthouseReport> {
	const args = [
		'lighthouse',
		targetUrl,
		'--output=json',
		`--output-path=${outFile}`,
		'--only-categories=performance,accessibility,best-practices,seo',
		'--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage',
		'--quiet',
	];

	if (formFactor === 'desktop') {
		args.push('--preset=desktop');
	} else {
		args.push('--form-factor=mobile');
	}

	const env: NodeJS.ProcessEnv = { ...process.env };
	if (chromePath) {
		env.CHROME_PATH = chromePath;
	}

	const result = await runProcess('bunx', args, env);
	if (result.code !== 0) {
		throw new Error(`Lighthouse (${formFactor}) failed for ${targetUrl}:\n${result.stderr}`);
	}

	const raw = await readFile(outFile, 'utf8');
	return JSON.parse(raw) as LighthouseReport;
}

function formatFailingAudits(report: LighthouseReport, categories: CategoryId[]): string[] {
	const lines: string[] = [];
	for (const category of categories) {
		const cat = report.categories[category];
		if (!cat) continue;
		const score = Math.round((cat.score ?? 0) * 100);
		if (score >= 100) continue;

		for (const ref of cat.auditRefs) {
			if (ref.weight <= 0) continue;
			const audit = report.audits[ref.id];
			if (!audit || audit.score === null || audit.score >= 1) continue;
			lines.push(
				`    - [${category}] ${ref.id} (weight ${ref.weight}): ${audit.title}${audit.displayValue ? ` — ${audit.displayValue}` : ''}`
			);
			const items = audit.details?.items?.slice(0, 3) ?? [];
			for (const item of items) {
				if (item.node?.selector) {
					lines.push(
						`      • ${item.node.selector}${item.node.explanation ? ` (${item.node.explanation.split('\n')[1]?.trim() || item.node.explanation.split('\n')[0]})` : ''}`
					);
				}
			}
		}
	}
	return lines;
}

async function main(): Promise<void> {
	const explicitUrl = parseArg('url');
	const routesArg = parseArg('routes') ?? '/,/library';
	const routes = routesArg
		.split(',')
		.map((r) => r.trim())
		.filter(Boolean);
	const skipBuild = hasFlag('skip-build');
	const distDir = resolve(process.cwd(), 'dist', 'client');

	// Deterministic categories must stay at 100; lab performance varies across
	// local CPUs / shared CI runners, so --min-perf defaults to 0 unless opted in.
	const thresholds: Thresholds = {
		performance: Number(parseArg('min-perf') ?? 0),
		accessibility: Number(parseArg('min-a11y') ?? 100),
		'best-practices': Number(parseArg('min-bp') ?? 100),
		seo: Number(parseArg('min-seo') ?? 100),
	};

	const chromePath = findChromeExecutable();
	let server: { url: string; stop: () => void } | null = null;
	let baseUrl = explicitUrl?.replace(/\/$/, '') ?? '';

	if (!baseUrl) {
		if (!skipBuild && !existsSync(join(distDir, 'index.html'))) {
			process.stdout.write('Building production bundle first...\n');
			const buildRes = await runProcess('bun', ['run', 'build'], process.env);
			if (buildRes.code !== 0) {
				throw new Error(`Build failed:\n${buildRes.stderr}`);
			}
		}
		server = startStaticServer(distDir);
		baseUrl = server.url;
	}

	const tempDir = await mkdtemp(join(tmpdir(), 'gt-lighthouse-'));
	const summaries: RunSummary[] = [];
	const categories: CategoryId[] = ['performance', 'accessibility', 'best-practices', 'seo'];
	const formFactors: FormFactor[] = ['mobile', 'desktop'];

	try {
		for (const route of routes) {
			const normalizedRoute = route.startsWith('/') ? route : `/${route}`;
			const targetUrl = `${baseUrl}${normalizedRoute}`;

			for (const formFactor of formFactors) {
				const outFile = join(tempDir, `${formFactor}-${normalizedRoute.replace(/[^a-z0-9]/gi, '_')}.json`);
				const report = await runLighthouseAudit(targetUrl, formFactor, chromePath, outFile);

				const scores: Record<CategoryId, number> = {
					performance: Math.round((report.categories.performance?.score ?? 0) * 100),
					accessibility: Math.round((report.categories.accessibility?.score ?? 0) * 100),
					'best-practices': Math.round((report.categories['best-practices']?.score ?? 0) * 100),
					seo: Math.round((report.categories.seo?.score ?? 0) * 100),
				};

				const failures: string[] = [];
				for (const category of categories) {
					if (scores[category] < thresholds[category]) {
						failures.push(`${category} ${scores[category]} < ${thresholds[category]}`);
					}
				}

				summaries.push({ route: normalizedRoute, formFactor, scores, failures });

				const status = failures.length === 0 ? 'PASS' : 'FAIL';
				process.stdout.write(
					`[${status}] ${formFactor.padEnd(7)} ${normalizedRoute.padEnd(10)} ` +
						`Perf=${String(scores.performance).padStart(3)} ` +
						`A11y=${String(scores.accessibility).padStart(3)} ` +
						`BP=${String(scores['best-practices']).padStart(3)} ` +
						`SEO=${String(scores.seo).padStart(3)}\n`
				);

				const details = formatFailingAudits(report, categories);
				if (details.length > 0) {
					process.stdout.write(`${details.join('\n')}\n`);
				}
			}
		}
	} finally {
		server?.stop();
		await rm(tempDir, { recursive: true, force: true });
	}

	const failedRuns = summaries.filter((s) => s.failures.length > 0);
	if (failedRuns.length > 0) {
		process.stderr.write(
			`\nLighthouse gate failed (${failedRuns.length}/${summaries.length} runs below threshold):\n` +
				failedRuns.map((r) => `  - ${r.formFactor} ${r.route}: ${r.failures.join(', ')}`).join('\n') +
				'\n'
		);
		process.exit(1);
	}

	process.stdout.write('\nAll Lighthouse mobile & desktop audits passed!\n');
}

main().catch((error: unknown) => {
	process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
	process.exit(1);
});
