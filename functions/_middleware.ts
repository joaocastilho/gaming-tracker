import { buildOgDescription } from '../src/lib/utils/ogDescription';

interface Env {
	ASSETS: {
		fetch: (request: URL | Request) => Promise<Response>;
	};
}

function escapeHtml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#039;');
}

function toSlug(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

const VALID_SPA_ROUTES = new Set([
	'/',
	'/library',
	'/completed',
	'/planned',
	'/tierlist',
	'/stats',
	'/wrapped',
	'/wrapped/2026',
	'/login',
]);

function normalizePathname(pathname: string): string {
	return pathname.replace(/\/+$/, '') || '/';
}

export const onRequest = async (context: { request: Request; env: Env; next: () => Promise<Response> }) => {
	const { request, env } = context;
	const url = new URL(request.url);

	if (request.method !== 'GET') {
		return context.next();
	}

	const response = await context.next();

	const contentType = response.headers.get('content-type') || '';
	if (!contentType.includes('text/html')) {
		return response;
	}

	try {
		const html = await response.text();
		const origin = url.origin;
		let modifiedHtml = html;

		const normalizedPath = normalizePathname(url.pathname);
		const gameSlug = url.searchParams.get('game');
		const isWrappedRoute = normalizedPath === '/wrapped' || normalizedPath === '/wrapped/2026';
		const isValidSpaRoute = VALID_SPA_ROUTES.has(normalizedPath);

		if (isWrappedRoute) {
			const gamesRes = await env.ASSETS.fetch(new URL('/games.json', url));
			if (gamesRes.ok) {
				const { games } = (await gamesRes.json()) as { games: Array<Record<string, unknown>> };
				const completed2026 = games.filter(
					(g) =>
						g.status === 'Completed' &&
						typeof g.finishedDate === 'string' &&
						(g.finishedDate.endsWith('/2026') || g.finishedDate.startsWith('2026-'))
				);

				let totalMinutes = 0;
				for (const g of completed2026) {
					if (typeof g.playtime === 'string') {
						const m = g.playtime.match(/^(\d+)h\s*(\d+)m$/);
						if (m) totalMinutes += parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
					}
				}
				const totalHours = Math.round(totalMinutes / 60);

				const topGame = [...completed2026].sort((a, b) => Number(b.score ?? -1) - Number(a.score ?? -1))[0];
				const coverUrl =
					topGame && typeof topGame.coverImage === 'string'
						? `${origin}/${topGame.coverImage}`
						: `${origin}/covers/placeholder_cover.webp`;

				const ogTitle = '2026 Gaming Wrapped — Gaming Tracker';
				const ogDescription = `${completed2026.length} games finished and ${totalHours}h+ played in 2026. Explore top scores, genres, awards, and the 2026 Wrapped summary card.`;

				const ogTags = [
					`<meta name="description" content="${escapeHtml(ogDescription)}" />`,
					`<meta property="og:site_name" content="Gaming Tracker" />`,
					`<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
					`<meta property="og:description" content="${escapeHtml(ogDescription)}" />`,
					`<meta property="og:image" content="${escapeHtml(coverUrl)}" />`,
					`<meta property="og:image:width" content="300" />`,
					`<meta property="og:image:height" content="450" />`,
					`<meta property="og:image:alt" content="2026 Gaming Wrapped" />`,
					`<meta property="og:url" content="${escapeHtml(request.url)}" />`,
					`<meta property="og:type" content="website" />`,
					`<meta name="twitter:card" content="summary_large_image" />`,
					`<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
					`<meta name="twitter:description" content="${escapeHtml(ogDescription)}" />`,
					`<meta name="twitter:image" content="${escapeHtml(coverUrl)}" />`,
				].join('\n    ');

				modifiedHtml = modifiedHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(ogTitle)}</title>`);
				modifiedHtml = modifiedHtml.replace(
					/<meta[\s\S]*?(?:name="description"|property="og:(?:title|type|description|url|site_name|image(?::width|:height|:alt)?)"|name="twitter:(?:card|title|description|image)")[\s\S]*?\/?>/g,
					''
				);
				modifiedHtml = modifiedHtml.replace('</head>', `    ${ogTags}\n  </head>`);
			}
		} else if (gameSlug) {
			const gamesRes = await env.ASSETS.fetch(new URL('/games.json', url));
			if (gamesRes.ok) {
				const { games } = (await gamesRes.json()) as { games: Array<Record<string, unknown>> };
				const decodedSlug = decodeURIComponent(gameSlug).toLowerCase();

				const game = games.find((g) => toSlug(g.title as string) === decodedSlug);
				if (game) {
					const ogTitle = `Gaming Tracker - ${game.title as string}`;
					const ogDescription = buildOgDescription({
						status: game.status as 'Planned' | 'Completed' | 'Playing',
						ratingPresentation: (game.ratingPresentation as number | null) ?? null,
						ratingStory: (game.ratingStory as number | null) ?? null,
						ratingGameplay: (game.ratingGameplay as number | null) ?? null,
						score: (game.score as number | null) ?? null,
						tier: (game.tier as string | null) ?? null,
					});

					const coverUrl = game.coverImage
						? `${origin}/${game.coverImage as string}`
						: `${origin}/covers/placeholder_cover.webp`;

					const ogTags = [
						`<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
						`<meta property="og:description" content="${escapeHtml(ogDescription)}" />`,
						`<meta property="og:image" content="${escapeHtml(coverUrl)}" />`,
						`<meta property="og:image:width" content="300" />`,
						`<meta property="og:image:height" content="450" />`,
						`<meta property="og:image:alt" content="${escapeHtml(game.title as string)}" />`,
						`<meta property="og:url" content="${escapeHtml(request.url)}" />`,
						`<meta property="og:type" content="website" />`,
						`<meta name="twitter:card" content="summary_large_image" />`,
						`<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
						`<meta name="twitter:description" content="${escapeHtml(ogDescription)}" />`,
						`<meta name="twitter:image" content="${escapeHtml(coverUrl)}" />`,
					].join('\n    ');

					// Strip existing OG/twitter meta tags
					modifiedHtml = modifiedHtml.replace(
						/<meta[\s\S]*?(?:property="og:(?:title|type|description|url|site_name|image(?::width|:height|:alt)?)"|name="twitter:(?:card|title|description|image)")[\s\S]*?\/?>/g,
						''
					);

					// Inject game-specific OG tags
					modifiedHtml = modifiedHtml.replace('</head>', `    ${ogTags}\n  </head>`);
				}
			}
		}

		const status = isValidSpaRoute && response.status === 404 ? 200 : response.status;
		const statusText = isValidSpaRoute && response.status === 404 ? 'OK' : response.statusText;

		return new Response(modifiedHtml, {
			headers: {
				...Object.fromEntries(response.headers),
				'content-length': String(new TextEncoder().encode(modifiedHtml).length),
			},
			status,
			statusText,
		});
	} catch {
		return response;
	}
};
