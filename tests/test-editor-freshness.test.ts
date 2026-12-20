import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestGame } from './helpers/factories';
import { editorStore } from '#lib/stores/editor.js';

function gameList(games: unknown[]) {
	return { games };
}

describe('editor freshness guard (stale games.json overwrite)', () => {
	beforeEach(() => {
		editorStore.logout();
		vi.clearAllMocks();
		// default online
		Object.defineProperty(globalThis.navigator, 'onLine', {
			value: true,
			configurable: true,
			writable: true,
		});
	});

	it('fetchLatestGames returns server games', async () => {
		const fresh = [createTestGame({ id: 'a', genre: 'FPS' })];
		vi.mocked(globalThis.fetch).mockResolvedValueOnce({
			ok: true,
			json: () => Promise.resolve(gameList(fresh)),
		} as Response);

		const result = await editorStore.fetchLatestGames();

		expect(globalThis.fetch).toHaveBeenCalledWith(
			expect.stringContaining('/games.json'),
			expect.objectContaining({ cache: 'no-store' })
		);
		expect(result).toHaveLength(1);
		expect(result?.[0].genre).toBe('FPS');
	});

	it('fetchLatestGames transforms raw storage format (strips nothing, derives computed fields)', async () => {
		const transformed = createTestGame({ id: 'raw-1', title: 'Raw Title: Sub', status: 'Planned' });
		const { mainTitle, subtitle, ...raw } = transformed as unknown as Record<string, unknown>;
		vi.mocked(globalThis.fetch).mockResolvedValueOnce({
			ok: true,
			json: () => Promise.resolve({ games: [raw] }),
		} as Response);

		const result = await editorStore.fetchLatestGames();

		expect(result).toHaveLength(1);
		// Raw storage has no computed fields; the guard must derive them
		// or the server validation (mainTitle/subtitle required) rejects with 400.
		expect(result?.[0].mainTitle).toBe('Raw Title: Sub');
		expect(result?.[0].subtitle).toBeNull();
	});

	it('fetchLatestGames converts storage dates to ISO datetimes', async () => {
		const raw = {
			id: 'raw-date',
			title: 'Dated Game',
			platform: 'PC',
			year: 2024,
			genre: 'Action',
			coOp: 'No',
			status: 'Completed',
			coverImage: 'covers/dated.webp',
			playtime: '10h 0m',
			finishedDate: '20/09/2026',
			ratingPresentation: 8,
			ratingStory: 7,
			ratingGameplay: 9,
			score: 16,
			tier: 'A - Amazing',
		};
		vi.mocked(globalThis.fetch).mockResolvedValueOnce({
			ok: true,
			json: () => Promise.resolve({ games: [raw] }),
		} as Response);

		const result = await editorStore.fetchLatestGames();

		expect(result).toHaveLength(1);
		expect(result?.[0].finishedDate).toBe('2026-09-20T00:00:00.000Z');
	});

	it('fetchLatestGames returns null when server request fails', async () => {
		vi.mocked(globalThis.fetch).mockRejectedValueOnce(new Error('Network error'));

		const result = await editorStore.fetchLatestGames();

		expect(result).toBeNull();
	});

	it('applyAllChanges rebases pending edits onto fresh server data instead of stale cache', async () => {
		const staleUntouched = createTestGame({ id: 'untouched', title: 'Untouched', genre: 'Shooter' });
		const staleEdited = createTestGame({ id: 'edited', title: 'Edited', status: 'Planned' });
		const staleGames = [staleUntouched, staleEdited];

		const freshUntouchedBase = createTestGame({ id: 'untouched', title: 'Untouched', genre: 'FPS' });
		const {
			mainTitle: _u,
			subtitle: _us,
			...freshUntouchedRaw
		} = freshUntouchedBase as unknown as Record<string, unknown>;
		const freshEdited = createTestGame({ id: 'edited', title: 'Edited', status: 'Planned' });
		// Server stores raw games (no computed mainTitle/subtitle)
		const freshGames = [freshUntouchedRaw, freshEdited];

		const editedVersion = createTestGame({ id: 'edited', title: 'Edited', status: 'Playing' });
		editorStore.editPendingGame('edited', editedVersion);

		// First fetch: GET /games.json (freshness check). Second fetch: POST /api/games (save).
		vi.mocked(globalThis.fetch)
			.mockResolvedValueOnce({
				ok: true,
				json: () => Promise.resolve(gameList(freshGames)),
			} as Response)
			.mockResolvedValueOnce({
				ok: true,
				json: () => Promise.resolve({ ok: true }),
			} as Response);

		const success = await editorStore.applyAllChanges(staleGames);

		expect(success).toBe(true);
		expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('/games.json'), expect.anything());

		// Capture saved payload from the POST call
		const postCall = vi.mocked(globalThis.fetch).mock.calls.find((call) => String(call[0]).includes('/api/games'));
		expect(postCall).toBeDefined();
		const formData = postCall?.[1]?.body as FormData;
		const blob = formData.get('games') as Blob;
		const saved = JSON.parse(await blob.text()) as {
			games: Array<{ id: string; genre: string; status: string; mainTitle?: string }>;
		};

		const savedUntouched = saved.games.find((g) => g.id === 'untouched');
		const savedEdited = saved.games.find((g) => g.id === 'edited');

		// Untouched game must keep FRESH server value, not stale cache value
		expect(savedUntouched?.genre).toBe('FPS');
		// Raw server base must be transformed or validation rejects with 400
		expect(savedUntouched?.mainTitle).toBe('Untouched');
		// Edited game must carry the pending edit
		expect(savedEdited?.status).toBe('Playing');
	});

	it('applyAllChanges falls back to passed games when freshness fetch fails', async () => {
		const staleUntouched = createTestGame({ id: 'untouched', title: 'Untouched', genre: 'Shooter' });
		const staleEdited = createTestGame({ id: 'edited', title: 'Edited', status: 'Planned' });
		const staleGames = [staleUntouched, staleEdited];

		editorStore.editPendingGame('edited', createTestGame({ id: 'edited', title: 'Edited', status: 'Playing' }));

		vi.mocked(globalThis.fetch)
			.mockRejectedValueOnce(new Error('Network error'))
			.mockResolvedValueOnce({
				ok: true,
				json: () => Promise.resolve({ ok: true }),
			} as Response);

		const success = await editorStore.applyAllChanges(staleGames);

		expect(success).toBe(true);
		const postCall = vi.mocked(globalThis.fetch).mock.calls.find((call) => String(call[0]).includes('/api/games'));
		expect(postCall).toBeDefined();
	});

	it('does not downgrade to a stale /games.json snapshot after a recent save (Cloudflare Pages rebuild race)', async () => {
		const initialBioshock = createTestGame({
			id: 'bioshock-2',
			title: 'BioShock 2',
			status: 'Playing',
			playtime: '15h 0m',
		});
		const completedBioshock = createTestGame({
			id: 'bioshock-2',
			title: 'BioShock 2',
			status: 'Completed',
			playtime: '13h 38m',
			finishedDate: '2026-12-20T00:00:00.000Z',
			ratingPresentation: 9,
			ratingStory: 7,
			ratingGameplay: 7,
			score: 15,
			tier: 'B - Great',
		});
		const minervasDenWrongYear = createTestGame({
			id: 'bioshock-2-minerva-s-den-dlc',
			title: "BioShock 2: Minerva's Den",
			year: 2006,
			status: 'Playing',
			dlc: 'Yes',
		});
		const minervasDenFixedYear = { ...minervasDenWrongYear, year: 2010 };

		// Save 1: mark BioShock 2 Completed + add Minerva's Den (year 2006).
		editorStore.editPendingGame('bioshock-2', completedBioshock);
		editorStore.addPendingGame(minervasDenWrongYear);

		vi.mocked(globalThis.fetch)
			// Save 1 GET /games.json (pre-save)
			.mockResolvedValueOnce({
				ok: true,
				json: () =>
					Promise.resolve({
						games: [initialBioshock],
						meta: { lastUpdated: '2026-12-15T11:41:14.911Z' },
					}),
			} as Response)
			// Save 1 POST /api/games returns newer lastUpdated
			.mockResolvedValueOnce({
				ok: true,
				json: () =>
					Promise.resolve({
						ok: true,
						meta: { lastUpdated: '2026-12-20T21:12:15.032Z' },
					}),
			} as Response);

		const firstSaveOk = await editorStore.applyAllChanges([initialBioshock]);
		expect(firstSaveOk).toBe(true);

		// Save 2 (14s later): user fixes Minerva's Den year to 2010.
		// Cloudflare Pages is STILL serving the old pre-Save-1 /games.json!
		editorStore.editPendingGame('bioshock-2-minerva-s-den-dlc', minervasDenFixedYear);

		vi.mocked(globalThis.fetch)
			// Save 2 GET /games.json returns stale CDN snapshot
			.mockResolvedValueOnce({
				ok: true,
				json: () =>
					Promise.resolve({
						games: [initialBioshock],
						meta: { lastUpdated: '2026-12-15T11:41:14.911Z' },
					}),
			} as Response)
			// Save 2 POST /api/games
			.mockResolvedValueOnce({
				ok: true,
				json: () =>
					Promise.resolve({
						ok: true,
						meta: { lastUpdated: '2026-12-20T21:12:30.111Z' },
					}),
			} as Response);

		const secondSaveOk = await editorStore.applyAllChanges([completedBioshock, minervasDenWrongYear]);
		expect(secondSaveOk).toBe(true);

		const postCalls = vi.mocked(globalThis.fetch).mock.calls.filter((call) => String(call[0]).includes('/api/games'));
		expect(postCalls).toHaveLength(2);
		const secondFormData = postCalls[1]?.[1]?.body as FormData;
		const secondBlob = secondFormData.get('games') as Blob;
		const secondPayload = JSON.parse(await secondBlob.text()) as {
			games: Array<{ id: string; status: string; year: number }>;
		};

		const savedBioshock = secondPayload.games.find((g) => g.id === 'bioshock-2');
		const savedDlc = secondPayload.games.find((g) => g.id === 'bioshock-2-minerva-s-den-dlc');
		expect(savedBioshock?.status).toBe('Completed');
		expect(savedDlc?.year).toBe(2010);
	});
});
