import { ExternalLink, Image, LoaderCircle, Search, Sparkles, X } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createSignal, For, onSettled, Repeat, Show, untrack } from 'solid-js';
import {
	buildSteamGridDBExternalSearchUrl,
	STEAMGRIDDB_STYLE_OPTIONS,
	type SteamGridDBGame,
	type SteamGridDBGrid,
	type SteamGridDBStyle,
} from '#lib/utils/steamgriddb.js';
import './SteamGridDBPickerModal.css';

export interface SteamGridDBPickerModalProps {
	initialQuery: string;
	onSelect: (coverUrl: string) => void;
	onClose: () => void;
}

interface SearchApiResponse {
	games?: SteamGridDBGame[];
	error?: string;
	code?: string;
}

interface GridsApiResponse {
	grids?: SteamGridDBGrid[];
	page?: number;
	hasMore?: boolean;
	error?: string;
	code?: string;
}

function formatStyleLabel(style: string): string {
	return style
		.split('_')
		.map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
		.join(' ');
}

export default function SteamGridDBPickerModal(props: SteamGridDBPickerModalProps): JSX.Element {
	const [query, setQuery] = createSignal(untrack(() => props.initialQuery));
	const [games, setGames] = createSignal<SteamGridDBGame[]>([]);
	const [selectedGameId, setSelectedGameId] = createSignal<number | null>(null);
	const [selectedStyle, setSelectedStyle] = createSignal<SteamGridDBStyle>('all');
	const [grids, setGrids] = createSignal<SteamGridDBGrid[]>([]);
	const [page, setPage] = createSignal(0);
	const [hasMore, setHasMore] = createSignal(false);
	const [searching, setSearching] = createSignal(false);
	const [loadingGrids, setLoadingGrids] = createSignal(false);
	const [loadingMore, setLoadingMore] = createSignal(false);
	const [hasSearched, setHasSearched] = createSignal(false);
	const [error, setError] = createSignal<string | null>(null);
	const [missingApiKey, setMissingApiKey] = createSignal(false);

	let dialogRef: HTMLDialogElement | undefined;
	let searchController: AbortController | null = null;
	let gridsController: AbortController | null = null;
	let closedNotified = false;

	function notifyClosed(): void {
		if (closedNotified) return;
		closedNotified = true;
		props.onClose();
	}

	function closeDialog(): void {
		const el = dialogRef;
		if (el?.open && typeof el.close === 'function') {
			el.close();
			return;
		}
		if (el) {
			el.removeAttribute('open');
		}
		notifyClosed();
	}

	async function fetchGrids(gameId: number, style: SteamGridDBStyle, nextPage: number, append: boolean): Promise<void> {
		gridsController?.abort();
		const controller = new AbortController();
		gridsController = controller;

		setError(null);
		setMissingApiKey(false);
		if (append) {
			setLoadingMore(true);
		} else {
			setLoadingGrids(true);
			setGrids([]);
			setHasMore(false);
		}

		try {
			const params = new URLSearchParams({
				action: 'grids',
				gameId: String(gameId),
				page: String(nextPage),
				style,
			});
			const res = await fetch(`/api/steamgriddb?${params.toString()}`, {
				credentials: 'include',
				signal: controller.signal,
			});
			const data = (await res.json().catch(() => ({}))) as GridsApiResponse;

			if (controller.signal.aborted) return;

			if (!res.ok) {
				if (data.code === 'MISSING_API_KEY') {
					setMissingApiKey(true);
				}
				setError(data.error || 'Failed to load covers from SteamGridDB.');
				return;
			}

			const incoming = Array.isArray(data.grids) ? data.grids : [];
			setPage(nextPage);
			setHasMore(Boolean(data.hasMore));
			if (append) {
				const existingIds = new Set(grids().map((g) => g.id));
				const uniqueIncoming = incoming.filter((g) => !existingIds.has(g.id));
				setGrids([...grids(), ...uniqueIncoming]);
			} else {
				setGrids(incoming);
			}
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') return;
			setError('Could not reach the SteamGridDB proxy. Check your connection and try again.');
		} finally {
			if (gridsController === controller) {
				setLoadingGrids(false);
				setLoadingMore(false);
			}
		}
	}

	async function runSearch(rawTerm: string): Promise<void> {
		const trimmed = rawTerm.trim();
		if (!trimmed) {
			setError('Enter a game name to search SteamGridDB.');
			return;
		}

		searchController?.abort();
		gridsController?.abort();
		const controller = new AbortController();
		searchController = controller;

		setSearching(true);
		setHasSearched(true);
		setError(null);
		setMissingApiKey(false);
		setGames([]);
		setSelectedGameId(null);
		setGrids([]);
		setHasMore(false);
		setPage(0);

		try {
			const params = new URLSearchParams({
				action: 'search',
				q: trimmed,
			});
			const res = await fetch(`/api/steamgriddb?${params.toString()}`, {
				credentials: 'include',
				signal: controller.signal,
			});
			const data = (await res.json().catch(() => ({}))) as SearchApiResponse;

			if (controller.signal.aborted) return;

			if (!res.ok) {
				if (data.code === 'MISSING_API_KEY') {
					setMissingApiKey(true);
				}
				setError(data.error || 'Failed to search SteamGridDB.');
				return;
			}

			const matchedGames = Array.isArray(data.games) ? data.games : [];
			setGames(matchedGames);

			if (matchedGames.length > 0) {
				const firstGame = matchedGames[0];
				setSelectedGameId(firstGame.id);
				void fetchGrids(firstGame.id, selectedStyle(), 0, false);
			}
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') return;
			setError('Could not reach the SteamGridDB proxy. Check your connection and try again.');
		} finally {
			if (searchController === controller) {
				setSearching(false);
			}
		}
	}

	function handleSelectGame(gameId: number): void {
		if (selectedGameId() === gameId) return;
		setSelectedGameId(gameId);
		void fetchGrids(gameId, selectedStyle(), 0, false);
	}

	function handleSelectStyle(style: SteamGridDBStyle): void {
		if (selectedStyle() === style) return;
		setSelectedStyle(style);
		const gameId = selectedGameId();
		if (gameId !== null) {
			void fetchGrids(gameId, style, 0, false);
		}
	}

	function handlePickCover(grid: SteamGridDBGrid): void {
		props.onSelect(grid.url);
		closeDialog();
	}

	function handleSearchSubmit(event: SubmitEvent): void {
		event.preventDefault();
		void runSearch(query());
	}

	onSettled(() => {
		const el = dialogRef;
		const cleanups: (() => void)[] = [];

		if (el) {
			el.setAttribute('closedby', 'any');

			const onDialogClose = () => {
				notifyClosed();
			};
			el.addEventListener('close', onDialogClose);
			cleanups.push(() => el.removeEventListener('close', onDialogClose));

			// Safari fallback for light-dismiss when <dialog closedby="any"> is unsupported
			if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
				let pressedOutside = false;
				const isOutside = (e: PointerEvent) => {
					const r = el.getBoundingClientRect();
					return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
				};
				const onPointerDown = (e: PointerEvent) => {
					pressedOutside = isOutside(e);
				};
				const onPointerUp = (e: PointerEvent) => {
					if (pressedOutside && isOutside(e)) {
						closeDialog();
					}
					pressedOutside = false;
				};
				el.addEventListener('pointerdown', onPointerDown);
				el.addEventListener('pointerup', onPointerUp);
				cleanups.push(() => {
					el.removeEventListener('pointerdown', onPointerDown);
					el.removeEventListener('pointerup', onPointerUp);
				});
			}

			if (!el.open) {
				if (typeof el.showModal === 'function') {
					el.showModal();
				} else {
					el.setAttribute('open', '');
				}
			}
		}

		const initial = untrack(() => props.initialQuery).trim();
		if (initial) {
			void runSearch(initial);
		}

		return () => {
			searchController?.abort();
			gridsController?.abort();
			for (const cleanup of cleanups) {
				cleanup();
			}
			if (el?.open && typeof el.close === 'function') {
				el.close();
			}
		};
	});

	return (
		<dialog
			ref={(el) => {
				dialogRef = el;
			}}
			class="sgdb-dialog"
			aria-labelledby="sgdb-picker-title"
		>
			<div class="sgdb-header">
				<div class="sgdb-title-group">
					<span class="sgdb-brand-icon" aria-hidden="true">
						<Sparkles size={16} />
					</span>
					<div>
						<h1 id="sgdb-picker-title" class="sgdb-title">
							SteamGridDB Covers
						</h1>
						<p class="sgdb-subtitle">Pick a vertical cover or switch matched titles below</p>
					</div>
				</div>

				<div class="sgdb-header-actions">
					<a
						class="sgdb-external-link"
						href={buildSteamGridDBExternalSearchUrl(query())}
						target="_blank"
						rel="noopener noreferrer"
						aria-label="Browse on SteamGridDB"
						title="Browse on SteamGridDB"
					>
						<span>Browse site</span>
						<ExternalLink size={13} aria-hidden="true" />
					</a>
					<button type="button" class="sgdb-close-btn" onClick={closeDialog} aria-label="Close SteamGridDB picker">
						<X size={18} />
					</button>
				</div>
			</div>

			<form class="sgdb-search-form" onSubmit={handleSearchSubmit}>
				<div class="sgdb-search-input-wrap">
					<Search size={15} class="sgdb-search-icon" aria-hidden="true" />
					<input
						type="text"
						inputmode="search"
						enterkeyhint="search"
						class="sgdb-search-input"
						aria-label="Search SteamGridDB"
						placeholder="Search game title..."
						value={query()}
						onInput={(e) => setQuery(e.currentTarget.value)}
						autofocus
					/>
				</div>
				<button type="submit" class="sgdb-search-btn" disabled={searching()}>
					{searching() ? 'Searching...' : 'Search'}
				</button>
			</form>

			<Show when={games().length > 0}>
				<div class="sgdb-section-bar">
					<fieldset class="sgdb-games-list" aria-label="Matched games">
						<For each={games()} keyed={(game) => game.id}>
							{(game) => (
								<button
									type="button"
									class={['sgdb-game-chip', { active: selectedGameId() === game().id }]}
									aria-pressed={selectedGameId() === game().id ? 'true' : 'false'}
									onClick={() => handleSelectGame(game().id)}
								>
									<span class="sgdb-game-name">{game().name}</span>
									<Show when={game().releaseYear}>{(year) => <span class="sgdb-game-year">{year()}</span>}</Show>
								</button>
							)}
						</For>
					</fieldset>

					<fieldset class="sgdb-style-filters" aria-label="Cover style filter">
						<For each={STEAMGRIDDB_STYLE_OPTIONS} keyed={(opt) => opt.value}>
							{(opt) => (
								<button
									type="button"
									class={['sgdb-style-chip', { active: selectedStyle() === opt().value }]}
									aria-pressed={selectedStyle() === opt().value ? 'true' : 'false'}
									onClick={() => handleSelectStyle(opt().value)}
								>
									{opt().label}
								</button>
							)}
						</For>
					</fieldset>
				</div>
			</Show>

			<div class="sgdb-body">
				<Show when={missingApiKey()}>
					<div class="sgdb-status-card sgdb-config-card" role="alert">
						<p class="sgdb-status-title">SteamGridDB API key not configured</p>
						<p class="sgdb-status-text">
							Add your free SteamGridDB API key as <code>STEAMGRIDDB_API_KEY</code> in Cloudflare Pages Secrets (and{' '}
							<code>.env</code> locally) to browse covers right inside the editor.
						</p>
						<div class="sgdb-status-actions">
							<a
								class="sgdb-btn-primary"
								href="https://www.steamgriddb.com/profile/preferences/api"
								target="_blank"
								rel="noopener noreferrer"
							>
								<span>Get free API key</span>
								<ExternalLink size={14} aria-hidden="true" />
							</a>
							<a
								class="sgdb-btn-secondary"
								href={buildSteamGridDBExternalSearchUrl(query())}
								target="_blank"
								rel="noopener noreferrer"
							>
								<span>Open on SteamGridDB</span>
								<ExternalLink size={14} aria-hidden="true" />
							</a>
						</div>
					</div>
				</Show>

				<Show when={error() && !missingApiKey()}>
					<div class="sgdb-status-card sgdb-error-card" role="alert">
						<p class="sgdb-status-title">Something went wrong</p>
						<p class="sgdb-status-text">{error()}</p>
						<div class="sgdb-status-actions">
							<button
								type="button"
								class="sgdb-btn-primary"
								onClick={() => {
									const gameId = selectedGameId();
									if (gameId !== null) {
										void fetchGrids(gameId, selectedStyle(), 0, false);
									} else {
										void runSearch(query());
									}
								}}
							>
								Try again
							</button>
						</div>
					</div>
				</Show>

				<Show when={(searching() || loadingGrids()) && !error()}>
					<div class="sgdb-grid" role="status" aria-busy="true" aria-label="Loading SteamGridDB covers">
						<Repeat count={8}>{() => <div class="sgdb-cover-skeleton" />}</Repeat>
					</div>
				</Show>

				<Show when={!searching() && !loadingGrids() && !error() && grids().length > 0}>
					<div class="sgdb-grid">
						<For each={grids()} keyed={(grid) => grid.id}>
							{(grid) => (
								<button
									type="button"
									class="sgdb-cover-card"
									aria-label={`Select cover (${grid().width}x${grid().height}${grid().author ? ` by ${grid().author}` : ''})`}
									onClick={() => handlePickCover(grid())}
								>
									<img
										src={grid().thumb}
										alt={`Cover art${grid().author ? ` by ${grid().author}` : ''}`}
										loading="lazy"
										decoding="async"
										referrerpolicy="no-referrer"
									/>
									<div class="sgdb-cover-overlay">
										<span class="sgdb-cover-dims">
											{grid().width}×{grid().height}
										</span>
										<span class="sgdb-cover-meta">{grid().author || formatStyleLabel(grid().style)}</span>
									</div>
								</button>
							)}
						</For>
					</div>

					<Show when={hasMore()}>
						<div class="sgdb-load-more-row">
							<button
								type="button"
								class="sgdb-btn-secondary"
								disabled={loadingMore()}
								onClick={() => {
									const gameId = selectedGameId();
									if (gameId !== null) {
										void fetchGrids(gameId, selectedStyle(), page() + 1, true);
									}
								}}
							>
								<Show when={loadingMore()}>
									<LoaderCircle size={14} class="sgdb-spin" aria-hidden="true" />
								</Show>
								<span>{loadingMore() ? 'Loading more...' : 'Load more covers'}</span>
							</button>
						</div>
					</Show>
				</Show>

				<Show when={!searching() && !loadingGrids() && !error() && grids().length === 0}>
					<div class="sgdb-empty-state">
						<Image size={28} aria-hidden="true" />
						<Show
							when={hasSearched()}
							fallback={<p class="sgdb-empty-title">Type a game title above to search SteamGridDB covers.</p>}
						>
							<p class="sgdb-empty-title">
								{games().length === 0
									? 'No matching games found on SteamGridDB.'
									: 'No vertical covers found for this filter.'}
							</p>
							<p class="sgdb-empty-hint">
								{games().length === 0
									? 'Try a shorter title or remove subtitles and edition names.'
									: 'Try switching to "All Styles" or picking another matched game above.'}
							</p>
						</Show>
					</div>
				</Show>
			</div>
		</dialog>
	);
}
