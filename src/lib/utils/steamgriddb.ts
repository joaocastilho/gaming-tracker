const STEAMGRIDDB_API_BASE = 'https://www.steamgriddb.com/api/v2';
const STEAMGRIDDB_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 120;
const MAX_PAGE = 50;

export const STEAMGRIDDB_STYLE_VALUES = ['all', 'alternate', 'no_logo', 'blurred', 'white_logo', 'material'] as const;

export type SteamGridDBStyle = (typeof STEAMGRIDDB_STYLE_VALUES)[number];

export const STEAMGRIDDB_STYLE_OPTIONS: readonly { value: SteamGridDBStyle; label: string }[] = [
	{ value: 'all', label: 'All Styles' },
	{ value: 'alternate', label: 'Alternate' },
	{ value: 'no_logo', label: 'No Logo' },
	{ value: 'blurred', label: 'Blurred' },
	{ value: 'white_logo', label: 'White Logo' },
	{ value: 'material', label: 'Material' },
];

export interface SteamGridDBGame {
	id: number;
	name: string;
	releaseYear: number | null;
	verified: boolean;
}

export interface SteamGridDBGrid {
	id: number;
	url: string;
	thumb: string;
	width: number;
	height: number;
	style: string;
	author: string | null;
	upvotes: number;
}

export type SteamGridDBProxyErrorCode = 'MISSING_API_KEY' | 'UNAUTHORIZED' | 'BAD_REQUEST' | 'UPSTREAM_ERROR';

export interface SteamGridDBProxyResult {
	status: number;
	body: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isValidHttpUrl(value: unknown): value is string {
	if (typeof value !== 'string' || value.length === 0) return false;
	try {
		const parsed = new URL(value);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

function isValidStyle(value: string): value is SteamGridDBStyle {
	return (STEAMGRIDDB_STYLE_VALUES as readonly string[]).includes(value);
}

export function buildSteamGridDBExternalSearchUrl(query: string): string {
	const trimmed = query.trim();
	if (!trimmed) return 'https://www.steamgriddb.com/';
	return `https://www.steamgriddb.com/search/grids?term=${encodeURIComponent(trimmed)}`;
}

export function normalizeSteamGridDBGames(raw: unknown): SteamGridDBGame[] {
	if (!Array.isArray(raw)) return [];
	const games: SteamGridDBGame[] = [];

	for (const item of raw) {
		if (!isRecord(item)) continue;
		const id = item.id;
		const name = item.name;
		if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) continue;
		if (typeof name !== 'string' || !name.trim()) continue;

		let releaseYear: number | null = null;
		if (typeof item.release_date === 'number' && Number.isFinite(item.release_date) && item.release_date > 0) {
			const year = new Date(item.release_date * 1000).getUTCFullYear();
			if (year >= 1970 && year <= 2100) {
				releaseYear = year;
			}
		}

		games.push({
			id,
			name: name.trim(),
			releaseYear,
			verified: item.verified === true,
		});
	}

	return games;
}

export function normalizeSteamGridDBGrids(raw: unknown): SteamGridDBGrid[] {
	if (!Array.isArray(raw)) return [];
	const grids: SteamGridDBGrid[] = [];

	for (const item of raw) {
		if (!isRecord(item)) continue;
		const id = item.id;
		const url = item.url;
		const thumb = item.thumb;
		if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) continue;
		if (!isValidHttpUrl(url)) continue;

		const safeThumb = isValidHttpUrl(thumb) ? thumb : url;
		const width = typeof item.width === 'number' && Number.isFinite(item.width) ? item.width : 600;
		const height = typeof item.height === 'number' && Number.isFinite(item.height) ? item.height : 900;
		const style = typeof item.style === 'string' && item.style.trim() ? item.style.trim() : 'alternate';
		const upvotes = typeof item.upvotes === 'number' && Number.isFinite(item.upvotes) ? item.upvotes : 0;

		let author: string | null = null;
		if (isRecord(item.author) && typeof item.author.name === 'string' && item.author.name.trim()) {
			author = item.author.name.trim();
		}

		grids.push({
			id,
			url,
			thumb: safeThumb,
			width,
			height,
			style,
			author,
			upvotes,
		});
	}

	return grids;
}

async function fetchSteamGridDBJson(
	url: string,
	apiKey: string,
	fetchImpl: typeof fetch
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; message: string }> {
	const response = await fetchImpl(url, {
		headers: {
			Authorization: `Bearer ${apiKey}`,
			Accept: 'application/json',
			'User-Agent': 'gaming-tracker/1.0',
		},
	});

	if (!response.ok) {
		return {
			ok: false,
			status: response.status,
			message:
				response.status === 401 || response.status === 403
					? 'SteamGridDB rejected the configured API key.'
					: `SteamGridDB request failed (${response.status}).`,
		};
	}

	let parsed: unknown;
	try {
		parsed = await response.json();
	} catch {
		return { ok: false, status: 502, message: 'Invalid JSON returned by SteamGridDB.' };
	}

	if (!isRecord(parsed) || parsed.success !== true) {
		return { ok: false, status: 502, message: 'SteamGridDB returned an unsuccessful response.' };
	}

	return { ok: true, data: parsed.data };
}

function buildGridsEndpointUrl(
	gameId: string,
	dimensions: string,
	page: number,
	style: SteamGridDBStyle,
	includeMimes: boolean
): string {
	const params = new URLSearchParams({
		dimensions,
		types: 'static',
		nsfw: 'false',
		humor: 'false',
		page: String(page),
	});
	if (includeMimes) {
		params.set('mimes', 'image/png,image/jpeg');
	}
	if (style !== 'all') {
		params.set('styles', style);
	}
	return `${STEAMGRIDDB_API_BASE}/grids/game/${gameId}?${params.toString()}`;
}

export async function handleSteamGridDBRequest({
	searchParams,
	apiKey,
	fetchImpl = fetch,
}: {
	searchParams: URLSearchParams;
	apiKey: string | undefined;
	fetchImpl?: typeof fetch;
}): Promise<SteamGridDBProxyResult> {
	const trimmedKey = apiKey?.trim();
	if (!trimmedKey) {
		return {
			status: 503,
			body: {
				error: 'SteamGridDB API key is not configured.',
				code: 'MISSING_API_KEY' satisfies SteamGridDBProxyErrorCode,
			},
		};
	}

	const action = searchParams.get('action');

	if (action === 'search') {
		const rawQuery = (searchParams.get('q') ?? '').trim();
		if (!rawQuery || rawQuery.length > MAX_QUERY_LENGTH) {
			return {
				status: 400,
				body: {
					error: 'A search query between 1 and 120 characters is required.',
					code: 'BAD_REQUEST' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}

		const upstreamUrl = `${STEAMGRIDDB_API_BASE}/search/autocomplete/${encodeURIComponent(rawQuery)}`;
		try {
			const res = await fetchSteamGridDBJson(upstreamUrl, trimmedKey, fetchImpl);
			if (!res.ok) {
				return {
					status: 502,
					body: {
						error: res.message,
						code: 'UPSTREAM_ERROR' satisfies SteamGridDBProxyErrorCode,
					},
				};
			}
			return {
				status: 200,
				body: {
					games: normalizeSteamGridDBGames(res.data),
				},
			};
		} catch {
			return {
				status: 502,
				body: {
					error: 'Unable to reach SteamGridDB right now.',
					code: 'UPSTREAM_ERROR' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}
	}

	if (action === 'grids') {
		const gameId = (searchParams.get('gameId') ?? '').trim();
		if (!/^\d+$/.test(gameId)) {
			return {
				status: 400,
				body: {
					error: 'A numeric SteamGridDB gameId is required.',
					code: 'BAD_REQUEST' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}

		const pageParam = searchParams.get('page');
		const page = pageParam === null || pageParam === '' ? 0 : Number(pageParam);
		if (!Number.isInteger(page) || page < 0 || page > MAX_PAGE) {
			return {
				status: 400,
				body: {
					error: 'Invalid page number.',
					code: 'BAD_REQUEST' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}

		const rawStyle = (searchParams.get('style') ?? 'all').trim();
		if (!isValidStyle(rawStyle)) {
			return {
				status: 400,
				body: {
					error: 'Invalid style filter.',
					code: 'BAD_REQUEST' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}

		try {
			const primaryUrl = buildGridsEndpointUrl(gameId, '600x900', page, rawStyle, true);
			let res = await fetchSteamGridDBJson(primaryUrl, trimmedKey, fetchImpl);
			if (!res.ok) {
				return {
					status: 502,
					body: {
						error: res.message,
						code: 'UPSTREAM_ERROR' satisfies SteamGridDBProxyErrorCode,
					},
				};
			}

			let rawItems = Array.isArray(res.data) ? res.data : [];

			// Older or niche titles sometimes only have 660x930 or 342x482 vertical grids.
			if (page === 0 && rawItems.length === 0) {
				const fallbackUrl = buildGridsEndpointUrl(gameId, '600x900,660x930,342x482', 0, rawStyle, false);
				const fallbackRes = await fetchSteamGridDBJson(fallbackUrl, trimmedKey, fetchImpl);
				if (fallbackRes.ok && Array.isArray(fallbackRes.data)) {
					res = fallbackRes;
					rawItems = fallbackRes.data;
				}
			}

			const grids = normalizeSteamGridDBGrids(rawItems);
			return {
				status: 200,
				body: {
					grids,
					page,
					hasMore: rawItems.length >= STEAMGRIDDB_PAGE_SIZE,
				},
			};
		} catch {
			return {
				status: 502,
				body: {
					error: 'Unable to load covers from SteamGridDB right now.',
					code: 'UPSTREAM_ERROR' satisfies SteamGridDBProxyErrorCode,
				},
			};
		}
	}

	return {
		status: 400,
		body: {
			error: 'Invalid action. Expected "search" or "grids".',
			code: 'BAD_REQUEST' satisfies SteamGridDBProxyErrorCode,
		},
	};
}
