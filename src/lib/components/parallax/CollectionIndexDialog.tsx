import {
	BarChart3,
	Calendar,
	CheckCircle,
	Clock,
	Gamepad2,
	Library,
	List,
	LogIn,
	LogOut,
	Plus,
	Search,
	Sparkles,
	Users,
	X,
} from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createMemo, For, Show } from 'solid-js';
import ThemeToggle from '#lib/components/ThemeToggle.js';
import { editorStore } from '#lib/stores/editor.js';
import { filtersStore } from '#lib/stores/filters.js';
import { gamesStore } from '#lib/stores/games.js';
import { imageErrorStore } from '#lib/stores/imageErrors.js';
import { modalStore } from '#lib/stores/modal.js';
import type { Game } from '#lib/types/game.js';
import { getGenreClasses, getPlatformClasses } from '#lib/utils/colorConstants.js';
import { generateTinySrcset } from '#lib/utils/imageSrcset.js';
import { computeTotalPlaytimeMinutes, formatMinutes } from '#lib/utils/playtimeUtils.js';
import { goto } from '#lib/utils/routerBridge.js';
import { getTierClass } from '#lib/utils/tierUtils.js';
import './CollectionIndexDialog.css';

export type IndexDialogSection = 'overview' | 'playing' | 'recent';

export interface CollectionIndexDialogProps {
	open: boolean;
	initialSection?: IndexDialogSection;
	onClose: () => void;
	onOpenLogin?: () => void;
	onAddGame?: () => void;
}

const PLACEHOLDER_SRC = '/covers/placeholder_cover.webp';

export default function CollectionIndexDialog(props: CollectionIndexDialogProps): JSX.Element {
	let dialogEl: HTMLDialogElement | undefined;

	const games = createMemo(() => gamesStore.games);
	const completedGames = createMemo(() => games().filter((g) => g.status === 'Completed'));
	const plannedGames = createMemo(() => games().filter((g) => g.status === 'Planned'));
	const playingGames = createMemo(() => games().filter((g) => g.status === 'Playing'));
	const totalPlaytimeLabel = createMemo(() => formatMinutes(computeTotalPlaytimeMinutes(completedGames())));

	const recentCompletions = createMemo(() => {
		const sorted = [...completedGames()].toSorted((a, b) => {
			if (!a.finishedDate && !b.finishedDate) return 0;
			if (!a.finishedDate) return 1;
			if (!b.finishedDate) return -1;
			return new Date(b.finishedDate).getTime() - new Date(a.finishedDate).getTime();
		});
		return sorted.slice(0, 8);
	});

	createEffect(
		() => props.open,
		(isOpen) => {
			const el = dialogEl;
			if (!el) return;
			if (isOpen) {
				if (!el.open && typeof el.showModal === 'function') {
					el.showModal();
				} else if (!el.open) {
					el.setAttribute('open', '');
				}
			} else if (el.open) {
				if (typeof el.close === 'function') {
					el.close();
				} else {
					el.removeAttribute('open');
				}
			}
		}
	);

	function coverSource(coverImage: string): string {
		if (!coverImage || imageErrorStore.hasFailed(`/${coverImage}`)) {
			return PLACEHOLDER_SRC;
		}
		return `/${coverImage}`;
	}

	function coverSrcset(coverImage: string): string | undefined {
		const src = coverSource(coverImage);
		if (src === PLACEHOLDER_SRC) return undefined;
		return generateTinySrcset(src);
	}

	function handleCoverError(event: Event): void {
		const target = event.currentTarget;
		if (!(target instanceof HTMLImageElement)) return;
		if (target.getAttribute('src')?.includes('placeholder_cover')) return;
		const failedSrc = target.currentSrc || target.src;
		if (failedSrc && !failedSrc.includes('placeholder_cover')) {
			imageErrorStore.markFailed(failedSrc);
		}
		target.src = PLACEHOLDER_SRC;
		target.srcset = '';
	}

	function handleBackdropClick(event: MouseEvent): void {
		if (event.target === dialogEl) {
			props.onClose();
		}
	}

	function navigateRoute(path: string, openSearch = false): void {
		props.onClose();
		if (openSearch) {
			filtersStore.setDesktopSearchOpen(true);
		}
		void goto(path);
	}

	function openGameDetail(game: Game, list: Game[]): void {
		props.onClose();
		modalStore.openViewModal(game, list);
	}

	const headingTitle = createMemo(() => {
		if (props.initialSection === 'playing') return 'Active Sessions';
		if (props.initialSection === 'recent') return 'Recent Completions';
		return 'Collection Index';
	});

	return (
		<dialog
			ref={dialogEl}
			class="index-dialog"
			aria-labelledby="index-dialog-title"
			onCancel={(e) => {
				e.preventDefault();
				props.onClose();
			}}
			onKeyDown={(e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					props.onClose();
				}
			}}
			onClick={handleBackdropClick}
		>
			<div class="index-dialog-panel">
				<header class="index-dialog-header">
					<div>
						<h2 id="index-dialog-title" class="index-dialog-title">
							{headingTitle()}
						</h2>
						<p class="index-dialog-subtitle tabular">
							{games().length} tracked, {completedGames().length} completed, {totalPlaytimeLabel()} logged
						</p>
					</div>
					<div class="index-dialog-header-actions">
						<ThemeToggle />
						<Show
							when={editorStore.editorMode}
							fallback={
								<button
									type="button"
									class="index-icon-btn"
									onClick={() => {
										props.onClose();
										props.onOpenLogin?.();
									}}
									title="Editor login"
									aria-label="Editor login"
								>
									<LogIn size={16} />
								</button>
							}
						>
							<button
								type="button"
								class="index-icon-btn index-icon-btn--accent"
								onClick={() => {
									props.onClose();
									props.onAddGame?.();
								}}
								title="Add new game"
								aria-label="Add new game"
							>
								<Plus size={16} />
							</button>
							<button
								type="button"
								class="index-icon-btn"
								onClick={() => void editorStore.logout()}
								title="Logout"
								aria-label="Logout"
							>
								<LogOut size={16} />
							</button>
						</Show>
						<button
							type="button"
							class="index-icon-btn"
							onClick={() => props.onClose()}
							aria-label="Close collection index"
							title="Close"
						>
							<X size={18} />
						</button>
					</div>
				</header>

				<div class="index-dialog-body">
					<nav class="index-route-grid" aria-label="Archive sections">
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/library')}>
							<Library size={18} aria-hidden="true" />
							<span class="index-route-label">Library</span>
							<span class="index-route-count tabular">{games().length}</span>
						</button>
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/completed')}>
							<CheckCircle size={18} aria-hidden="true" />
							<span class="index-route-label">Completed</span>
							<span class="index-route-count tabular">{completedGames().length}</span>
						</button>
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/planned')}>
							<Calendar size={18} aria-hidden="true" />
							<span class="index-route-label">Planned</span>
							<span class="index-route-count tabular">{plannedGames().length}</span>
						</button>
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/tierlist')}>
							<List size={18} aria-hidden="true" />
							<span class="index-route-label">Tier List</span>
							<span class="index-route-count">S-E</span>
						</button>
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/stats')}>
							<BarChart3 size={18} aria-hidden="true" />
							<span class="index-route-label">Analytics</span>
							<span class="index-route-count">Charts</span>
						</button>
						<button type="button" class="index-route-card" onClick={() => navigateRoute('/library', true)}>
							<Search size={18} aria-hidden="true" />
							<span class="index-route-label">Search</span>
							<span class="index-route-count">Instant</span>
						</button>
					</nav>

					<section class="index-section" aria-label="Now Playing">
						<div class="index-section-head">
							<h3 class="index-section-title">
								<Sparkles size={14} aria-hidden="true" />
								<span>Now Playing</span>
							</h3>
						</div>
						<Show
							when={playingGames().length > 0}
							fallback={
								<div class="index-empty-row">
									<Gamepad2 size={18} aria-hidden="true" />
									<span>No game currently in progress. Mark a title as Playing in the library to track it here.</span>
								</div>
							}
						>
							<div class="index-playing-grid">
								<For each={playingGames()}>
									{(game) => (
										<button
											type="button"
											class="index-playing-card"
											onClick={() => openGameDetail(game, playingGames())}
										>
											<img
												class="np-cover"
												src={coverSource(game.coverImage)}
												srcset={coverSrcset(game.coverImage)}
												sizes="96px"
												alt=""
												width={84}
												height={112}
												onError={handleCoverError}
											/>
											<div class="index-playing-meta">
												<span class="index-playing-title">{game.title}</span>
												<div class="index-playing-chips">
													<span class={['chip', getPlatformClasses(game.platform)]}>{game.platform}</span>
													<span class={['chip', getGenreClasses(game.genre)]}>{game.genre}</span>
													<Show when={game.coOp === 'Yes'}>
														<span class="chip index-coop-chip" title="Co-op Available">
															<Users size={12} aria-hidden="true" />
															<span class="sr-only">Co-op</span>
														</span>
													</Show>
													<Show when={game.dlc === 'Yes'}>
														<span class="chip index-dlc-chip" title="DLC">
															DLC
														</span>
													</Show>
												</div>
												<div class="index-playing-time">
													<Clock size={13} aria-hidden="true" />
													<span class="np-playtime-value">{game.playtime || 'Unlogged'}</span>
												</div>
											</div>
										</button>
									)}
								</For>
							</div>
						</Show>
					</section>

					<Show when={recentCompletions().length > 0}>
						<section class="index-section" aria-label="Recent Completions">
							<div class="index-section-head">
								<h3 class="index-section-title">Recent Completions</h3>
								<button type="button" class="index-text-btn" onClick={() => navigateRoute('/completed')}>
									View all completed
								</button>
							</div>
							<div class="index-recent-grid">
								<For each={recentCompletions()}>
									{(game) => (
										<button
											type="button"
											class="index-recent-card"
											onClick={() => openGameDetail(game, recentCompletions())}
										>
											<img
												class="index-recent-cover"
												src={coverSource(game.coverImage)}
												srcset={coverSrcset(game.coverImage)}
												sizes="120px"
												alt=""
												width={120}
												height={180}
												loading="lazy"
												onError={handleCoverError}
											/>
											<div class="index-recent-info">
												<span class="index-recent-title">{game.title}</span>
												<div class="index-recent-sub">
													<Show when={game.tier}>
														{(tier) => (
															<span class={['index-tier-pill', getTierClass(tier())]}>{tier().charAt(0)}</span>
														)}
													</Show>
													<span class="tabular">{game.playtime || game.year}</span>
												</div>
											</div>
										</button>
									)}
								</For>
							</div>
						</section>
					</Show>
				</div>
			</div>
		</dialog>
	);
}
