import {
	ArrowRight,
	Award,
	Calendar,
	Check,
	ChevronLeft,
	ChevronRight,
	Clock,
	Crown,
	Flame,
	Gamepad2,
	Home,
	Hourglass,
	Pause,
	Play,
	RotateCcw,
	Share2,
	Sparkles,
	Trophy,
	Zap,
} from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createMemo, createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import { gamesStore } from '#lib/stores/games.js';
import { modalStore } from '#lib/stores/modal.js';
import type { Game } from '#lib/types/game.js';
import { formatShortDate } from '#lib/utils/dateUtils.js';
import { browser } from '#lib/utils/env.js';
import { goto } from '#lib/utils/routerBridge.js';
import { getTierClass } from '#lib/utils/tierUtils.js';
import { computeWrappedSummary, WRAPPED_YEAR } from '#lib/utils/wrappedUtils.js';
import './WrappedPage.css';

const PLACEHOLDER_SRC = '/covers/placeholder_cover.webp';
const TOTAL_SLIDES = 8;
const SLIDE_DURATIONS_MS = [4800, 9800, 10800, 13000, 10800, 10800, 11800, 0] as const;
const SLIDE_EXIT_MS = 450;

const GENRE_ROW_COLORS = ['#ffbe3b', '#ff5c8a', '#38e8ff', '#b77bff', '#38f9a5'] as const;
const AWARD_COLORS = ['#f5b942', '#38e8ff', '#c084fc', '#ff6b7a'] as const;
const PERSONA_ROLE_COLORS = ['#f5b942', '#ff5c8a', '#38e8ff', '#ffb347', '#38f9a5'] as const;

const SLIDE_THEMES = [
	'theme-intro',
	'theme-numbers',
	'theme-categories',
	'theme-rhythm',
	'theme-crowns',
	'theme-awards',
	'theme-persona',
	'theme-poster',
] as const;

const SLIDE_LABELS = [
	'2026 Wrapped Intro',
	'The Big Numbers',
	'Genres and Platforms',
	'2026 Timeline Reel',
	'Top Scores and Tiers',
	'Awards and Marathons',
	'Your 2026 Persona',
	'Shareable 2026 Poster',
] as const;

function coverSrc(game: Game): string {
	return game.coverImage ? `/${game.coverImage}` : PLACEHOLDER_SRC;
}

export default function WrappedPage(): JSX.Element {
	const [slideIndex, setSlideIndex] = createSignal(0);
	const [isPlaying, setIsPlaying] = createSignal(true);
	const [elapsedMs, setElapsedMs] = createSignal(0);
	// Manual navigation while paused has no running clock, so show the slide fully.
	const [revealAll, setRevealAll] = createSignal(false);
	const [pinnedTimelineIdx, setPinnedTimelineIdx] = createSignal<number | null>(null);
	const [shareStatus, setShareStatus] = createSignal<'idle' | 'copied'>('idle');

	let shareTimer: ReturnType<typeof setTimeout> | null = null;
	let touchStartX = 0;
	let touchStartY = 0;
	let trackedSlide = -1;

	const summary = createMemo(() => computeWrappedSummary(gamesStore.games, WRAPPED_YEAR));
	const mosaicGames = createMemo(() => {
		const seen = new Set<string>();
		const picks: Game[] = [];
		for (const g of [...summary().topGames, ...summary().games]) {
			if (!seen.has(g.id)) {
				seen.add(g.id);
				picks.push(g);
			}
			if (picks.length >= 7) break;
		}
		return picks;
	});
	const backdropWallGames = createMemo(() => summary().games.slice(0, 24));
	const maxGenreCount = createMemo(() => Math.max(1, summary().genres[0]?.count ?? 1));

	const activeTimelineIndex = createMemo(() => {
		const total = summary().games.length;
		if (total === 0) return 0;
		const pinned = pinnedTimelineIdx();
		if (pinned !== null) return Math.min(total - 1, Math.max(0, pinned));
		if (slideIndex() !== 3) return 0;
		const duration = SLIDE_DURATIONS_MS[3];
		const ratio = Math.min(0.9999, Math.max(0, elapsedMs() / duration));
		return Math.min(total - 1, Math.floor(ratio * total));
	});

	const activeTimelineGame = createMemo(() => summary().games[activeTimelineIndex()] ?? null);

	function getTimelineStoryNote(game: Game, index: number): string {
		const s = summary();
		if (index === 0) return `How ${WRAPPED_YEAR} began`;
		if (index === s.games.length - 1) return `Your ${WRAPPED_YEAR} grand finale`;
		if (s.superlatives.longest?.game.id === game.id) return `Longest odyssey of ${WRAPPED_YEAR} (${game.playtime})`;
		if (s.superlatives.shortest?.game.id === game.id) return `Quickest sprint of ${WRAPPED_YEAR} (${game.playtime})`;
		if (s.superlatives.oldestRelease?.game.id === game.id) return `Time machine classic (${game.year})`;
		if (game.ratingPresentation === 10) return 'Perfect 10/10 Presentation';
		if (game.dlc === 'Yes') return 'Expansion / DLC chapter';
		if (game.tier?.startsWith('A')) return 'A-Tier standout of the year';
		return `${game.genre} on ${game.platform}`;
	}

	const currentSlideDuration = createMemo(() => SLIDE_DURATIONS_MS[slideIndex()] ?? 12000);
	const slideProgressPct = createMemo(() => {
		const duration = currentSlideDuration();
		if (duration <= 0) return 100;
		return Math.min(100, Math.max(0, (elapsedMs() / duration) * 100));
	});
	const isActivelyPlaying = createMemo(
		() => isPlaying() && !modalStore.isOpen && summary().totalGames > 0 && slideIndex() < TOTAL_SLIDES - 1
	);
	const isSlideExiting = createMemo(() => {
		if (!isActivelyPlaying()) return false;
		const duration = currentSlideDuration();
		if (duration <= 0) return false;
		return elapsedMs() >= duration - SLIDE_EXIT_MS;
	});

	function isRevealed(delayMs: number): boolean {
		return revealAll() || elapsedMs() >= delayMs;
	}

	function goToSlide(index: number): void {
		const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, index));
		setElapsedMs(0);
		setPinnedTimelineIdx(null);
		setRevealAll(!isPlaying());
		setSlideIndex(clamped);
	}

	function replayFromStart(): void {
		trackedSlide = -1;
		setElapsedMs(0);
		setRevealAll(false);
		setSlideIndex(0);
		setIsPlaying(true);
	}

	function toggleAutoPlay(): void {
		if (slideIndex() === TOTAL_SLIDES - 1 && !isPlaying()) {
			replayFromStart();
			return;
		}
		setIsPlaying((prev) => !prev);
	}

	createEffect(
		() => ({
			slide: slideIndex(),
			playing: isPlaying(),
			modalOpen: modalStore.isOpen,
			hasGames: summary().totalGames > 0,
		}),
		({ slide, playing, modalOpen, hasGames }) => {
			if (slide !== trackedSlide) {
				trackedSlide = slide;
				setElapsedMs(0);
				if (playing) setRevealAll(false);
			}

			if (!browser || !hasGames) return;
			const isFinalSlide = slide >= TOTAL_SLIDES - 1;
			if (!playing && !isFinalSlide) return;
			if (modalOpen) return;

			const duration = isFinalSlide ? 2800 : (SLIDE_DURATIONS_MS[slide] ?? 10000);
			if (duration <= 0) return;

			const TICK_MS = 50;
			const interval = setInterval(() => {
				setElapsedMs((prev) => {
					const next = prev + TICK_MS;
					if (next >= duration) {
						if (isFinalSlide) {
							clearInterval(interval);
							setIsPlaying(false);
							return duration;
						}
						setSlideIndex((curr) => Math.min(TOTAL_SLIDES - 1, curr + 1));
						return 0;
					}
					return next;
				});
			}, TICK_MS);

			return () => clearInterval(interval);
		}
	);

	function nextSlide(): void {
		if (slideIndex() < TOTAL_SLIDES - 1) {
			setRevealAll(!isPlaying());
			setSlideIndex((prev) => prev + 1);
		}
	}

	function prevSlide(): void {
		if (slideIndex() > 0) {
			setRevealAll(!isPlaying());
			setSlideIndex((prev) => prev - 1);
		}
	}

	function openGameDetail(game: Game): void {
		modalStore.openViewModal(game, summary().games);
	}

	async function handleShare(): Promise<void> {
		if (!browser) return;
		const shareUrl = `${window.location.origin}/wrapped/${WRAPPED_YEAR}`;
		const s = summary();
		const shareText = `My ${WRAPPED_YEAR} Gaming Wrapped: ${s.totalGames} games finished (${s.formattedTotalTime} played), avg ${s.averages.score}/20 — "${s.persona.title}"!`;

		try {
			if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.innerWidth < 768) {
				await navigator.share({
					title: `${WRAPPED_YEAR} Gaming Wrapped`,
					text: shareText,
					url: shareUrl,
				});
				return;
			}
		} catch {
			// Fall back to clipboard copy when native share is dismissed or unavailable.
		}

		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(shareUrl);
			}
		} catch {
			// Ignore clipboard permission errors in restricted contexts.
		}

		setShareStatus('copied');
		if (shareTimer) clearTimeout(shareTimer);
		shareTimer = setTimeout(() => {
			setShareStatus('idle');
			shareTimer = null;
		}, 2400);
	}

	function handleTouchStart(event: TouchEvent): void {
		const touch = event.touches[0];
		if (!touch) return;
		touchStartX = touch.clientX;
		touchStartY = touch.clientY;
	}

	function handleTouchEnd(event: TouchEvent): void {
		const touch = event.changedTouches[0];
		if (!touch) return;
		const dx = touch.clientX - touchStartX;
		const dy = touch.clientY - touchStartY;
		if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
			if (dx < 0) nextSlide();
			else prevSlide();
		}
	}

	onSettled(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (modalStore.isOpen) return;
			if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
			if (event.key === 'ArrowRight') {
				event.preventDefault();
				nextSlide();
			} else if (event.key === 'ArrowLeft') {
				event.preventDefault();
				prevSlide();
			} else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
				event.preventDefault();
				toggleAutoPlay();
			}
		};

		window.addEventListener('keydown', onKeyDown);
		return () => {
			window.removeEventListener('keydown', onKeyDown);
			if (shareTimer) {
				clearTimeout(shareTimer);
				shareTimer = null;
			}
		};
	});

	const currentTheme = createMemo(() => SLIDE_THEMES[slideIndex()] ?? 'theme-intro');

	return (
		<div
			class={['wrapped-shell', currentTheme(), { 'is-paused': !isActivelyPlaying() }]}
			onTouchStart={handleTouchStart}
			onTouchEnd={handleTouchEnd}
		>
			<div class="wrapped-aura" aria-hidden="true" />
			<Show when={slideIndex() === 0 || slideIndex() === 6}>
				<div class="wrapped-cover-wall" aria-hidden="true">
					<For each={backdropWallGames()} keyed={(g) => g.id}>
						{(game) => <img src={coverSrc(game())} alt="" loading="lazy" decoding="async" />}
					</For>
				</div>
			</Show>

			<header class="wrapped-topbar">
				<div class="wrapped-progress" role="tablist" aria-label="2026 Wrapped slides">
					<For each={SLIDE_LABELS.map((label, idx) => ({ label, idx }))} keyed={(item) => item.idx}>
						{(item) => {
							const isActive = createMemo(() => slideIndex() === item().idx);
							const isDone = createMemo(() => item().idx < slideIndex());
							const fillWidth = createMemo(() => {
								if (isDone()) return '100%';
								if (!isActive()) return '0%';
								return `${slideProgressPct()}%`;
							});
							return (
								<button
									type="button"
									role="tab"
									aria-selected={isActive() ? 'true' : 'false'}
									aria-label={`Slide ${item().idx + 1}: ${item().label}`}
									class={['wrapped-progress-seg', { active: isActive(), done: isDone() }]}
									onClick={() => goToSlide(item().idx)}
								>
									<span
										class={['wrapped-progress-fill', { done: isDone(), active: isActive() }]}
										style={{ width: fillWidth() }}
									/>
								</button>
							);
						}}
					</For>
				</div>

				<div class="wrapped-topbar-row">
					<button
						type="button"
						class="wrapped-top-btn"
						onClick={() => void goto('/')}
						aria-label="Go to Gaming Tracker main website"
					>
						<Home size={15} aria-hidden="true" />
						<span>Main site</span>
					</button>

					<span class="wrapped-step-pill" aria-live="polite">
						{WRAPPED_YEAR} Wrapped · {slideIndex() + 1} / {TOTAL_SLIDES}
					</span>

					<div class="wrapped-topbar-actions">
						<button
							type="button"
							class="wrapped-top-btn wrapped-play-btn"
							onClick={toggleAutoPlay}
							aria-pressed={isPlaying() ? 'true' : 'false'}
							aria-label={isPlaying() ? 'Pause auto-play' : 'Play auto-play'}
							title={isPlaying() ? 'Pause auto-play (Space)' : 'Resume auto-play (Space)'}
						>
							<Show when={isPlaying()} fallback={<Play size={14} aria-hidden="true" />}>
								<Pause size={14} aria-hidden="true" />
							</Show>
							<span class="wrapped-play-label">{isPlaying() ? 'Pause' : 'Play'}</span>
						</button>

						<button
							type="button"
							class={['wrapped-top-btn wrapped-share-top-btn', { copied: shareStatus() === 'copied' }]}
							onClick={() => void handleShare()}
							aria-label="Share 2026 Wrapped link"
						>
							<Show when={shareStatus() === 'copied'} fallback={<Share2 size={15} aria-hidden="true" />}>
								<Check size={15} aria-hidden="true" />
							</Show>
							<span>{shareStatus() === 'copied' ? 'Copied!' : 'Share'}</span>
						</button>
					</div>
				</div>
			</header>

			<main class="wrapped-stage">
				<Show
					when={summary().totalGames > 0}
					fallback={
						<section class="wrapped-slide wrapped-empty">
							<h1 class="wrapped-hero-title">{WRAPPED_YEAR} Wrapped</h1>
							<p class="wrapped-subtitle">No completed games logged for {WRAPPED_YEAR} yet.</p>
							<button type="button" class="wrapped-cta-primary" onClick={() => void goto('/completed')}>
								Go to Completed Games
							</button>
						</section>
					}
				>
					<div class={['wrapped-slide-frame', { 'is-exiting': isSlideExiting() }]}>
						<Switch>
							{/* SLIDE 0: INTRO */}
							<Match when={slideIndex() === 0}>
								<section class="wrapped-slide slide-intro" aria-label={SLIDE_LABELS[0]}>
									<div class="intro-kicker">
										<Sparkles size={15} aria-hidden="true" />
										<span>Year in Gaming</span>
									</div>

									<h1 class="wrapped-hero-title">
										<span class="hero-year">{WRAPPED_YEAR}</span>
										<span class="hero-word">WRAPPED</span>
									</h1>

									<p class="wrapped-subtitle">
										{summary().totalGames} worlds conquered, {summary().formattedTotalTime} logged, and a year of
										unforgettable credits rolled.
									</p>

									<div class="intro-mosaic" aria-hidden="true">
										<For each={mosaicGames()} keyed={(g) => g.id}>
											{(game, idx) => (
												<div
													class={[
														'mosaic-card wrapped-reveal',
														`mosaic-pos-${idx()}`,
														{ 'is-revealed': isRevealed(200 + idx() * 140) },
													]}
												>
													<img src={coverSrc(game())} alt="" loading="eager" decoding="async" />
												</div>
											)}
										</For>
									</div>

									<div class={['intro-actions wrapped-reveal', { 'is-revealed': isRevealed(1150) }]}>
										<button type="button" class="wrapped-cta-primary" onClick={nextSlide}>
											<span>Start your {WRAPPED_YEAR} Wrapped</span>
											<ArrowRight size={18} aria-hidden="true" />
										</button>
									</div>
								</section>
							</Match>

							{/* SLIDE 1: THE BIG NUMBERS */}
							<Match when={slideIndex() === 1}>
								<section class="wrapped-slide slide-numbers" aria-label={SLIDE_LABELS[1]}>
									<div class="slide-eyebrow">The Big Picture</div>
									<h2 class="slide-headline">
										<span class="accent-pop">{summary().totalGames} games</span> finished in {WRAPPED_YEAR}.
									</h2>

									<div class="numbers-hero-grid">
										<div class={['big-stat-card primary-stat wrapped-reveal', { 'is-revealed': isRevealed(500) }]}>
											<Clock size={24} class="stat-icon" aria-hidden="true" />
											<div class="big-stat-value">{summary().formattedTotalTime}</div>
											<div class="big-stat-label">Total playtime ({summary().fullDaysPlayed} full days)</div>
										</div>

										<div class={['big-stat-card wrapped-reveal', { 'is-revealed': isRevealed(1550) }]}>
											<Hourglass size={24} class="stat-icon" aria-hidden="true" />
											<div class="big-stat-value">{summary().formattedAvgTime}</div>
											<div class="big-stat-label">Average length per game</div>
										</div>

										<div class={['big-stat-card wrapped-reveal', { 'is-revealed': isRevealed(2600) }]}>
											<Gamepad2 size={24} class="stat-icon" aria-hidden="true" />
											<div class="big-stat-value">
												{summary().dlcCount > 0
													? `${summary().totalGames - summary().dlcCount} + ${summary().dlcCount}`
													: summary().totalGames}
											</div>
											<div class="big-stat-label">
												{summary().dlcCount > 0 ? 'Full games + expansions/DLC' : 'Completed titles'}
											</div>
										</div>
									</div>

									<Show when={summary().firstGame && summary().lastGame}>
										<div class="bookends-grid">
											<Show when={summary().firstGame}>
												{(first) => (
													<button
														type="button"
														class={['bookend-card wrapped-reveal', { 'is-revealed': isRevealed(3650) }]}
														onClick={() => openGameDetail(first())}
													>
														<img src={coverSrc(first())} alt={first().title} class="bookend-cover" />
														<div class="bookend-copy">
															<span class="bookend-tag">First finish · {formatShortDate(first().finishedDate)}</span>
															<strong class="bookend-title">{first().title}</strong>
															<span class="bookend-meta">
																{first().platform} · {first().playtime}
															</span>
														</div>
													</button>
												)}
											</Show>

											<Show when={summary().lastGame}>
												{(last) => (
													<button
														type="button"
														class={['bookend-card wrapped-reveal', { 'is-revealed': isRevealed(4700) }]}
														onClick={() => openGameDetail(last())}
													>
														<img src={coverSrc(last())} alt={last().title} class="bookend-cover" />
														<div class="bookend-copy">
															<span class="bookend-tag">Grand finale · {formatShortDate(last().finishedDate)}</span>
															<strong class="bookend-title">{last().title}</strong>
															<span class="bookend-meta">
																{last().platform} · {last().playtime}
															</span>
														</div>
													</button>
												)}
											</Show>
										</div>
									</Show>
								</section>
							</Match>

							{/* SLIDE 2: GENRES & PLATFORMS */}
							<Match when={slideIndex() === 2}>
								<section class="wrapped-slide slide-categories" aria-label={SLIDE_LABELS[2]}>
									<div class="slide-eyebrow">Your Taste</div>
									<h2 class="slide-headline">
										<span class="accent-pop">{summary().genres[0]?.name ?? 'Action'}</span> ran the show.
									</h2>

									<div class="genre-bars">
										<For each={summary().genres.slice(0, 5)} keyed={(g) => g.name}>
											{(genre, idx) => (
												<div
													class={['genre-bar-row wrapped-reveal', { 'is-revealed': isRevealed(500 + idx() * 950) }]}
													style={{
														'--row-color': GENRE_ROW_COLORS[idx() % GENRE_ROW_COLORS.length],
													}}
												>
													<div class="genre-bar-main">
														<div class="genre-bar-meta">
															<span class="genre-rank">#{idx() + 1}</span>
															<span class="genre-name">{genre().name}</span>
															<span class="genre-stats">
																{genre().count} {genre().count === 1 ? 'game' : 'games'} · {genre().formattedTime}
															</span>
														</div>
														<div class="genre-bar-track">
															<div
																class="genre-bar-fill"
																style={{
																	width: isRevealed(500 + idx() * 950)
																		? `${Math.max(12, Math.round((genre().count / maxGenreCount()) * 100))}%`
																		: '0%',
																}}
															/>
														</div>
													</div>
													<div class="genre-cover-stack">
														<For each={genre().games.slice(0, 4)} keyed={(g) => g.id}>
															{(g) => (
																<button
																	type="button"
																	class="genre-mini-cover-btn"
																	onClick={() => openGameDetail(g())}
																	title={g().title}
																	aria-label={`View ${g().title}`}
																>
																	<img src={coverSrc(g())} alt={g().title} loading="lazy" decoding="async" />
																</button>
															)}
														</For>
													</div>
												</div>
											)}
										</For>
									</div>

									<div class={['platforms-footer wrapped-reveal', { 'is-revealed': isRevealed(5400) }]}>
										<div class="platforms-pills">
											<For each={summary().platforms} keyed={(p) => p.name}>
												{(platform) => (
													<div class="platform-pill">
														<strong>{platform().name}</strong>
														<span>
															{platform().count} ({platform().percent}%)
														</span>
													</div>
												)}
											</For>
										</div>

										<Show when={summary().releaseYearSpan.oldestYear && summary().releaseYearSpan.newestYear}>
											<div class="era-span-callout">
												<Calendar size={16} aria-hidden="true" />
												<span>
													Release eras spanned{' '}
													<strong>
														{summary().releaseYearSpan.oldestYear} → {summary().releaseYearSpan.newestYear}
													</strong>{' '}
													({summary().releaseYearSpan.spanYears} years of gaming history)
												</span>
											</div>
										</Show>
									</div>
								</section>
							</Match>

							{/* SLIDE 3: CINEMATIC 2026 TIMELINE REEL */}
							<Match when={slideIndex() === 3}>
								<section class="wrapped-slide slide-rhythm" aria-label={SLIDE_LABELS[3]}>
									<div class="timeline-reel-head">
										<div>
											<div class="slide-eyebrow">Your {WRAPPED_YEAR} Timeline Reel</div>
											<h2 class="slide-headline">
												From <span class="accent-pop">January</span> to <span class="accent-pop">December</span>.
											</h2>
										</div>
										<Show when={summary().peakMonths.length > 0}>
											<div class="timeline-peak-badge">
												<Flame size={15} aria-hidden="true" />
												<span>
													Peak:{' '}
													{summary()
														.peakMonths.map((m) => m.shortLabel)
														.join(' · ')}{' '}
													({summary().peakMonths[0]?.count} games)
												</span>
											</div>
										</Show>
									</div>

									<Show when={activeTimelineGame()} keyed>
										{(game) => (
											<button
												type="button"
												class="timeline-spotlight-card"
												onClick={() => openGameDetail(game)}
												aria-label={`Inspect ${game.title}`}
											>
												<div class="timeline-spotlight-cover-wrap">
													<img src={coverSrc(game)} alt={game.title} class="timeline-spotlight-cover" />
													<span class="timeline-spotlight-index">
														#{activeTimelineIndex() + 1} / {summary().totalGames}
													</span>
												</div>

												<div class="timeline-spotlight-body">
													<div class="timeline-spotlight-date">{formatShortDate(game.finishedDate)}</div>
													<h3 class="timeline-spotlight-title">{game.title}</h3>
													<div class="timeline-spotlight-note">{getTimelineStoryNote(game, activeTimelineIndex())}</div>

													<div class="timeline-spotlight-pills">
														<Show when={game.score !== null}>
															<span class="timeline-pill accent">{game.score}/20</span>
														</Show>
														<Show when={game.tier}>
															{(tier) => (
																<span class={['timeline-pill wrapped-tier-pill', getTierClass(tier())]}>{tier()}</span>
															)}
														</Show>
														<span class="timeline-pill">{game.playtime}</span>
														<span class="timeline-pill">{game.platform}</span>
													</div>
												</div>
											</button>
										)}
									</Show>

									<div class="timeline-filmstrip" role="group" aria-label="2026 chronological game timeline">
										<For each={summary().games} keyed={(g) => g.id}>
											{(g, idx) => {
												const isCurrent = createMemo(() => activeTimelineIndex() === idx());
												const isPast = createMemo(() => idx() < activeTimelineIndex());
												return (
													<button
														type="button"
														class={['filmstrip-item', { current: isCurrent(), past: isPast() }]}
														onClick={() => setPinnedTimelineIdx(idx())}
														aria-pressed={isCurrent() ? 'true' : 'false'}
														title={`${formatShortDate(g().finishedDate)} — ${g().title}`}
														aria-label={`${formatShortDate(g().finishedDate)}: ${g().title}`}
													>
														<img src={coverSrc(g())} alt="" loading="lazy" decoding="async" />
													</button>
												);
											}}
										</For>
									</div>
								</section>
							</Match>

							{/* SLIDE 4: CROWN JEWELS & TIERS */}
							<Match when={slideIndex() === 4}>
								<section class="wrapped-slide slide-crowns" aria-label={SLIDE_LABELS[4]}>
									<div class="slide-eyebrow">Top Scores & Tiers</div>
									<h2 class="slide-headline">
										Your <span class="accent-pop">Crown Jewels</span> of {WRAPPED_YEAR}.
									</h2>

									<div class="crowns-grid">
										<For each={summary().crownJewels.slice(0, 4)} keyed={(g) => g.id}>
											{(game, idx) => (
												<button
													type="button"
													class={['crown-card wrapped-reveal', { 'is-revealed': isRevealed(500 + idx() * 1000) }]}
													onClick={() => openGameDetail(game())}
												>
													<div class="crown-cover-wrap">
														<img src={coverSrc(game())} alt={game().title} class="crown-cover" />
														<span class="crown-score-pill">
															<Crown size={13} aria-hidden="true" />
															{game().score}/20
														</span>
													</div>
													<strong class="crown-title">{game().title}</strong>
													<span class="crown-sub">
														<Show when={game().tier}>
															{(tier) => (
																<span class={['wrapped-tier-badge', getTierClass(tier())]}>
																	{tier().charAt(0)} Tier
																</span>
															)}
														</Show>
														<span>{game().playtime}</span>
													</span>
												</button>
											)}
										</For>
									</div>

									<div class="tiers-and-avgs">
										<div class={['tier-breakdown-box wrapped-reveal', { 'is-revealed': isRevealed(4600) }]}>
											<div class="box-title">
												<Trophy size={15} aria-hidden="true" />
												<span>Tier Breakdown</span>
											</div>
											<div class="tier-pills-row">
												<For each={summary().tiers} keyed={(t) => t.tier}>
													{(tier) => (
														<div class={['wrapped-tier-chip', getTierClass(tier().tier)]}>
															<span class="wt-letter">{tier().letter}</span>
															<span class="wt-count">{tier().count}</span>
															<span class="wt-pct">{tier().percent}%</span>
														</div>
													)}
												</For>
											</div>
										</div>

										<div class={['avg-scores-box wrapped-reveal', { 'is-revealed': isRevealed(5500) }]}>
											<div class="box-title">
												<Award size={15} aria-hidden="true" />
												<span>Avg Score: {summary().averages.score}/20</span>
											</div>
											<div class="avg-triplet">
												<div class={['avg-pill', { best: summary().averages.strongestCategory === 'Presentation' }]}>
													<span>Presentation</span>
													<strong>{summary().averages.presentation}</strong>
												</div>
												<div class={['avg-pill', { best: summary().averages.strongestCategory === 'Story' }]}>
													<span>Story</span>
													<strong>{summary().averages.story}</strong>
												</div>
												<div class={['avg-pill', { best: summary().averages.strongestCategory === 'Gameplay' }]}>
													<span>Gameplay</span>
													<strong>{summary().averages.gameplay}</strong>
												</div>
											</div>
										</div>
									</div>
								</section>
							</Match>

							{/* SLIDE 5: SUPERLATIVES / FUN AWARDS */}
							<Match when={slideIndex() === 5}>
								<section class="wrapped-slide slide-awards" aria-label={SLIDE_LABELS[5]}>
									<div class="slide-eyebrow">2026 Superlatives</div>
									<h2 class="slide-headline">
										The <span class="accent-pop">Highs, Sprints</span> & Time Travel.
									</h2>

									<div class="awards-grid">
										<Show when={summary().superlatives.longest}>
											{(item) => (
												<button
													type="button"
													class={['award-card wrapped-reveal', { 'is-revealed': isRevealed(500) }]}
													style={{ '--award-color': AWARD_COLORS[0] }}
													onClick={() => openGameDetail(item().game)}
												>
													<img src={coverSrc(item().game)} alt={item().game.title} class="award-cover" />
													<div class="award-body">
														<span class="award-kicker">Longest Odyssey</span>
														<strong class="award-title">{item().game.title}</strong>
														<span class="award-metric">{item().formattedTime}</span>
													</div>
												</button>
											)}
										</Show>

										<Show when={summary().superlatives.shortest}>
											{(item) => (
												<button
													type="button"
													class={['award-card wrapped-reveal', { 'is-revealed': isRevealed(1550) }]}
													style={{ '--award-color': AWARD_COLORS[1] }}
													onClick={() => openGameDetail(item().game)}
												>
													<img src={coverSrc(item().game)} alt={item().game.title} class="award-cover" />
													<div class="award-body">
														<span class="award-kicker">Quickest Sprint</span>
														<strong class="award-title">{item().game.title}</strong>
														<span class="award-metric">{item().formattedTime}</span>
													</div>
												</button>
											)}
										</Show>

										<Show when={summary().superlatives.oldestRelease}>
											{(item) => (
												<button
													type="button"
													class={['award-card wrapped-reveal', { 'is-revealed': isRevealed(2600) }]}
													style={{ '--award-color': AWARD_COLORS[2] }}
													onClick={() => openGameDetail(item().game)}
												>
													<img src={coverSrc(item().game)} alt={item().game.title} class="award-cover" />
													<div class="award-body">
														<span class="award-kicker">Time Machine Award</span>
														<strong class="award-title">{item().game.title}</strong>
														<span class="award-metric">
															Released {item().game.year} ({item().ageYears} yrs ago)
														</span>
													</div>
												</button>
											)}
										</Show>

										<Show when={summary().superlatives.backToBackPair}>
											{(pair) => (
												<button
													type="button"
													class={['award-card wrapped-reveal', { 'is-revealed': isRevealed(3650) }]}
													style={{ '--award-color': AWARD_COLORS[3] }}
													onClick={() => openGameDetail(pair().second)}
												>
													<img src={coverSrc(pair().second)} alt={pair().second.title} class="award-cover" />
													<div class="award-body">
														<span class="award-kicker">Fastest Back-to-Back</span>
														<strong class="award-title">
															{pair().first.title} → {pair().second.title}
														</strong>
														<span class="award-metric">
															{pair().daysApart === 0
																? 'Same day!'
																: `${pair().daysApart} ${pair().daysApart === 1 ? 'day' : 'days'} apart`}
														</span>
													</div>
												</button>
											)}
										</Show>
									</div>

									<Show when={summary().marathons.length > 0}>
										<div class={['marathons-strip wrapped-reveal', { 'is-revealed': isRevealed(4750) }]}>
											<div class="marathons-strip-label">
												<Flame size={15} aria-hidden="true" />
												<span>2026 Franchise Marathons</span>
											</div>
											<div class="marathons-grid">
												<For each={summary().marathons.slice(0, 3)} keyed={(m) => m.franchise}>
													{(marathon) => (
														<div class="marathon-card">
															<div class="marathon-covers">
																<For each={marathon().games.slice(0, 4)} keyed={(g) => g.id}>
																	{(g) => (
																		<button
																			type="button"
																			class="marathon-cover-btn"
																			onClick={() => openGameDetail(g())}
																			title={g().title}
																			aria-label={`View ${g().title}`}
																		>
																			<img src={coverSrc(g())} alt={g().title} loading="lazy" decoding="async" />
																		</button>
																	)}
																</For>
															</div>
															<div class="marathon-info">
																<strong>{marathon().franchise}</strong>
																<span>
																	{marathon().games.length} games · {marathon().formattedTime}
																	{marathon().spanDays > 0 ? ` · ${marathon().spanDays}d span` : ''}
																</span>
															</div>
														</div>
													)}
												</For>
											</div>
										</div>
									</Show>
								</section>
							</Match>

							{/* SLIDE 6: GAMING PERSONA */}
							<Match when={slideIndex() === 6}>
								<section class="wrapped-slide slide-persona" aria-label={SLIDE_LABELS[6]}>
									<div class="slide-eyebrow">Your {WRAPPED_YEAR} Gaming Archetype</div>

									<div class="persona-emblem" aria-hidden="true">
										<Zap size={34} />
									</div>

									<h2 class="persona-title">{summary().persona.title}</h2>
									<p class="persona-tagline">{summary().persona.tagline}</p>

									<div class="persona-showcase-grid" aria-label="Defining 2026 games">
										<For each={summary().persona.highlights} keyed={(h) => h.game.id}>
											{(item, idx) => (
												<button
													type="button"
													class={[
														'persona-showcase-card wrapped-reveal',
														{ 'is-revealed': isRevealed(650 + idx() * 1000) },
													]}
													style={{
														'--role-color': PERSONA_ROLE_COLORS[idx() % PERSONA_ROLE_COLORS.length],
													}}
													onClick={() => openGameDetail(item().game)}
													aria-label={`${item().role}: ${item().game.title} (${item().detail})`}
												>
													<div class="persona-showcase-cover-wrap">
														<img src={coverSrc(item().game)} alt={item().game.title} loading="lazy" decoding="async" />
														<span class="persona-role-badge">{item().role}</span>
													</div>
													<strong class="persona-showcase-title">{item().game.title}</strong>
													<span class="persona-showcase-detail">
														<Show when={item().detail.includes('Tier') && item().game.tier} fallback={item().detail}>
															{(tier) => (
																<>
																	<span>{item().game.score}/20</span>
																	<span class={['wrapped-tier-badge', getTierClass(tier())]}>
																		{tier().charAt(0)} Tier
																	</span>
																</>
															)}
														</Show>
													</span>
												</button>
											)}
										</For>
									</div>

									<ul class="persona-traits">
										<For each={summary().persona.traits} keyed={(t) => t}>
											{(trait, idx) => (
												<li
													class={[
														'persona-trait-pill wrapped-reveal',
														{ 'is-revealed': isRevealed(5800 + idx() * 500) },
													]}
												>
													{trait()}
												</li>
											)}
										</For>
									</ul>
								</section>
							</Match>

							{/* SLIDE 7: SHAREABLE COLLECTOR'S EDITION FINALE POSTER */}
							<Match when={slideIndex() === 7}>
								<section class="wrapped-slide slide-poster" aria-label={SLIDE_LABELS[7]}>
									<div class="poster-card">
										<div class="poster-layout">
											<div class="poster-left">
												<div class="poster-header">
													<div>
														<span class="poster-kicker">GAMING TRACKER · EDITION {WRAPPED_YEAR}</span>
														<h2 class="poster-title">{WRAPPED_YEAR} WRAPPED</h2>
													</div>
													<span class="poster-persona-tag">
														<Sparkles size={13} aria-hidden="true" />
														<span>{summary().persona.title}</span>
													</span>
												</div>

												<div class="poster-kpis">
													<div class={['poster-kpi kpi-1 wrapped-reveal', { 'is-revealed': isRevealed(200) }]}>
														<strong>{summary().totalGames}</strong>
														<span>Games Finished</span>
													</div>
													<div class={['poster-kpi kpi-2 wrapped-reveal', { 'is-revealed': isRevealed(380) }]}>
														<strong>{summary().totalHours}h</strong>
														<span>Hours Played</span>
													</div>
													<div class={['poster-kpi kpi-3 wrapped-reveal', { 'is-revealed': isRevealed(560) }]}>
														<strong>{summary().averages.score}/20</strong>
														<span>Avg Score</span>
													</div>
													<div class={['poster-kpi kpi-4 wrapped-reveal', { 'is-revealed': isRevealed(740) }]}>
														<strong>{summary().genres[0]?.name ?? '—'}</strong>
														<span>#1 Genre</span>
													</div>
												</div>

												<div class="poster-podium-section">
													<div class="poster-section-label">Top Podium of {WRAPPED_YEAR}</div>
													<div class="poster-podium">
														<Show when={summary().topGames[1]}>
															{(second) => (
																<button
																	type="button"
																	class={['podium-card podium-2 wrapped-reveal', { 'is-revealed': isRevealed(1160) }]}
																	onClick={() => openGameDetail(second())}
																>
																	<span class="podium-rank">#2</span>
																	<img src={coverSrc(second())} alt={second().title} class="podium-cover" />
																	<strong class="podium-name">{second().title}</strong>
																	<span class="podium-score">{second().score}/20</span>
																</button>
															)}
														</Show>

														<Show when={summary().topGames[0]}>
															{(first) => (
																<button
																	type="button"
																	class={['podium-card podium-1 wrapped-reveal', { 'is-revealed': isRevealed(920) }]}
																	onClick={() => openGameDetail(first())}
																>
																	<span class="podium-rank gold">
																		<Crown size={12} aria-hidden="true" /> #1
																	</span>
																	<img src={coverSrc(first())} alt={first().title} class="podium-cover" />
																	<strong class="podium-name">{first().title}</strong>
																	<span class="podium-score">{first().score}/20</span>
																</button>
															)}
														</Show>

														<Show when={summary().topGames[2]}>
															{(third) => (
																<button
																	type="button"
																	class={['podium-card podium-3 wrapped-reveal', { 'is-revealed': isRevealed(1400) }]}
																	onClick={() => openGameDetail(third())}
																>
																	<span class="podium-rank">#3</span>
																	<img src={coverSrc(third())} alt={third().title} class="podium-cover" />
																	<strong class="podium-name">{third().title}</strong>
																	<span class="podium-score">{third().score}/20</span>
																</button>
															)}
														</Show>
													</div>

													<Show when={summary().topGames.length > 3}>
														<div class="poster-runners-up">
															<For each={summary().topGames.slice(3, 5)} keyed={(g) => g.id}>
																{(game, idx) => (
																	<button
																		type="button"
																		class={[
																			'poster-runner-row wrapped-reveal',
																			{ 'is-revealed': isRevealed(1680 + idx() * 200) },
																		]}
																		onClick={() => openGameDetail(game())}
																	>
																		<span class="poster-rank">#{idx() + 4}</span>
																		<img src={coverSrc(game())} alt={game().title} class="poster-runner-thumb" />
																		<span class="poster-game-name">{game().title}</span>
																		<span class="poster-game-score">{game().score}/20</span>
																	</button>
																)}
															</For>
														</div>
													</Show>
												</div>
											</div>

											<div class="poster-right">
												<div class="poster-wall-head">
													<span class="poster-section-label">All {summary().totalGames} Worlds Conquered</span>
													<span class="poster-wall-sub">Click any cover to inspect</span>
												</div>

												<div class="poster-all-covers">
													<For each={summary().games} keyed={(g) => g.id}>
														{(g, idx) => (
															<button
																type="button"
																class={[
																	'poster-wall-tile wrapped-reveal',
																	{ 'is-revealed': isRevealed(300 + Math.min(idx(), 25) * 70) },
																]}
																onClick={() => openGameDetail(g())}
																title={`${g().title} (${formatShortDate(g().finishedDate)} · ${g().playtime})`}
																aria-label={`View ${g().title}`}
															>
																<img src={coverSrc(g())} alt={g().title} loading="lazy" decoding="async" />
															</button>
														)}
													</For>
												</div>

												<div class="poster-highlights-strip">
													<Show when={summary().superlatives.longest}>
														{(longest) => (
															<div class="poster-highlight-chip">
																<span>Longest</span>
																<strong>
																	{longest().game.title} ({longest().formattedTime})
																</strong>
															</div>
														)}
													</Show>
													<Show when={summary().marathons[0]}>
														{(marathon) => (
															<div class="poster-highlight-chip">
																<span>Top Marathon</span>
																<strong>
																	{marathon().franchise} ({marathon().games.length} games)
																</strong>
															</div>
														)}
													</Show>
													<Show when={summary().releaseYearSpan.oldestYear && summary().releaseYearSpan.newestYear}>
														<div class="poster-highlight-chip">
															<span>Era Span</span>
															<strong>
																{summary().releaseYearSpan.oldestYear}–{summary().releaseYearSpan.newestYear}
															</strong>
														</div>
													</Show>
												</div>
											</div>
										</div>

										<div class="poster-footer">
											<span>
												Peak months:{' '}
												{summary()
													.peakMonths.map((m) => m.shortLabel)
													.join(' / ') || '—'}
											</span>
											<span>gaming-tracker.pages.dev/wrapped/{WRAPPED_YEAR}</span>
										</div>
									</div>

									<div class="poster-actions">
										<button
											type="button"
											class={['wrapped-cta-primary', { copied: shareStatus() === 'copied' }]}
											onClick={() => void handleShare()}
										>
											<Show when={shareStatus() === 'copied'} fallback={<Share2 size={17} aria-hidden="true" />}>
												<Check size={17} aria-hidden="true" />
											</Show>
											<span>{shareStatus() === 'copied' ? 'Share link copied!' : 'Copy shareable link'}</span>
										</button>

										<button type="button" class="wrapped-cta-secondary" onClick={replayFromStart}>
											<RotateCcw size={16} aria-hidden="true" />
											<span>Replay</span>
										</button>

										<button type="button" class="wrapped-cta-secondary" onClick={() => void goto('/completed')}>
											<Clock size={16} aria-hidden="true" />
											<span>Latest played games</span>
										</button>

										<button type="button" class="wrapped-cta-secondary" onClick={() => void goto('/')}>
											<Home size={16} aria-hidden="true" />
											<span>Main website</span>
										</button>
									</div>
								</section>
							</Match>
						</Switch>
					</div>
				</Show>
			</main>

			<nav class="wrapped-nav-footer" aria-label="Slide navigation">
				<button
					type="button"
					class="wrapped-nav-btn"
					onClick={prevSlide}
					disabled={slideIndex() === 0}
					aria-label="Previous slide"
				>
					<ChevronLeft size={20} aria-hidden="true" />
					<span>Prev</span>
				</button>

				<button
					type="button"
					class="wrapped-nav-btn wrapped-nav-next"
					onClick={nextSlide}
					disabled={slideIndex() === TOTAL_SLIDES - 1}
					aria-label="Next slide"
				>
					<span>{slideIndex() === TOTAL_SLIDES - 2 ? 'Summary' : 'Next'}</span>
					<ChevronRight size={20} aria-hidden="true" />
				</button>
			</nav>
		</div>
	);
}
