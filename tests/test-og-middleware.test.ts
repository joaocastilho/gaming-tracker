import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/_middleware.js';

function createHtmlResponse(body: string): Response {
	return new Response(body, {
		status: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' },
	});
}

describe('Cloudflare Pages OG middleware', () => {
	it('passes through non-GET and non-HTML responses untouched', async () => {
		const postNext = vi.fn().mockResolvedValue(new Response('ok'));
		const postRes = await onRequest({
			request: new Request('https://example.com/?game=hades', { method: 'POST' }),
			env: { ASSETS: { fetch: vi.fn() } },
			next: postNext,
		});
		expect(await postRes.text()).toBe('ok');

		const jsonNext = vi
			.fn()
			.mockResolvedValue(new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } }));
		const jsonRes = await onRequest({
			request: new Request('https://example.com/games.json?game=hades'),
			env: { ASSETS: { fetch: vi.fn() } },
			next: jsonNext,
		});
		expect(await jsonRes.text()).toBe('{"ok":true}');
	});

	it('injects escaped per-game OG and Twitter meta tags and strips default tags', async () => {
		const baseHtml =
			'<!doctype html><html><head><meta property="og:title" content="Default" /><meta name="twitter:title" content="Default" /></head><body></body></html>';
		const gamesJson = {
			games: [
				{
					title: 'Baldur\'s Gate 3 & "DLC"',
					status: 'Completed',
					ratingPresentation: 10,
					ratingStory: 10,
					ratingGameplay: 10,
					score: 20,
					tier: 'S - Masterpiece',
					coverImage: 'covers/bg3.webp',
				},
			],
		};

		const res = await onRequest({
			request: new Request('https://example.com/library?game=baldur-s-gate-3-dlc'),
			env: {
				ASSETS: {
					fetch: vi.fn().mockResolvedValue(new Response(JSON.stringify(gamesJson), { status: 200 })),
				},
			},
			next: vi.fn().mockResolvedValue(createHtmlResponse(baseHtml)),
		});

		const html = await res.text();
		expect(html).not.toContain('content="Default"');
		expect(html).toContain('property="og:title" content="Gaming Tracker - Baldur&#039;s Gate 3 &amp; &quot;DLC&quot;"');
		expect(html).toContain('property="og:image" content="https://example.com/covers/bg3.webp"');
		expect(html).toContain('name="twitter:card" content="summary_large_image"');
		expect(html).toContain('S - Masterpiece');
	});

	it('leaves HTML unchanged when game slug does not match', async () => {
		const baseHtml = '<html><head><meta property="og:title" content="Default" /></head><body></body></html>';
		const res = await onRequest({
			request: new Request('https://example.com/?game=nonexistent-game'),
			env: {
				ASSETS: {
					fetch: vi.fn().mockResolvedValue(new Response(JSON.stringify({ games: [] }), { status: 200 })),
				},
			},
			next: vi.fn().mockResolvedValue(createHtmlResponse(baseHtml)),
		});

		const html = await res.text();
		expect(html).toContain('content="Default"');
	});

	it('returns HTTP 200 with 2026 Wrapped OG tags even when static fallback returned 404', async () => {
		const baseHtml =
			'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Gaming Tracker</title><meta name="mobile-web-app-capable" content="yes"><meta name="description" content="Default desc" /><link rel="icon" href="/f.png"></head><body></body></html>';
		const gamesJson = {
			games: [
				{
					title: 'Alan Wake 2',
					status: 'Completed',
					finishedDate: '02/08/2026',
					playtime: '26h 29m',
					score: 17,
					coverImage: 'covers/alan-wake-2.webp',
				},
			],
		};

		const res = await onRequest({
			request: new Request('https://example.com/wrapped/2026'),
			env: {
				ASSETS: {
					fetch: vi.fn().mockResolvedValue(new Response(JSON.stringify(gamesJson), { status: 200 })),
				},
			},
			next: vi.fn().mockResolvedValue(
				new Response(baseHtml, {
					status: 404,
					statusText: 'Not Found',
					headers: { 'content-type': 'text/html; charset=utf-8' },
				})
			),
		});

		expect(res.status).toBe(200);
		const html = await res.text();
		expect(html).toContain('<title>2026 Gaming Wrapped — Gaming Tracker</title>');
		expect(html).toContain('property="og:title" content="2026 Gaming Wrapped — Gaming Tracker"');
		expect(html).toContain('property="og:image" content="https://example.com/og/wrapped-2026.jpg"');
		expect(html).toContain('property="og:image:width" content="1200"');
		expect(html).toContain('property="og:image:height" content="630"');
		// Stripping stale tags must not swallow unrelated head elements
		expect(html).toContain('<meta charset="utf-8">');
		expect(html).toContain('<meta name="viewport" content="width=device-width">');
		expect(html).toContain('<meta name="mobile-web-app-capable" content="yes">');
		expect(html.match(/<title>/g)).toHaveLength(1);
		expect(html).not.toContain('Default desc');
		expect(html).toContain('1 games finished and 26h+ played in 2026');
	});

	it('preserves HTTP 404 for unknown routes', async () => {
		const res = await onRequest({
			request: new Request('https://example.com/definitely-not-a-route'),
			env: { ASSETS: { fetch: vi.fn() } },
			next: vi.fn().mockResolvedValue(
				new Response('<html><head></head><body>404</body></html>', {
					status: 404,
					statusText: 'Not Found',
					headers: { 'content-type': 'text/html; charset=utf-8' },
				})
			),
		});

		expect(res.status).toBe(404);
	});
});
