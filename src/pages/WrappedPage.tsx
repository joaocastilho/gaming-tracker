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
const SLIDE_DURATIONS_MS = [9000, 12000, 13000, 12000, 13000, 14000, 14000, 0] as const;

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
	'Monthly Rhythm',
	'Top Scores and Tiers',
	'2026 Awards',
	'Your 2026 Persona',
	'Shareable 2026 Poster',
] as const;

function coverSrc(game: Game): string {
	return game.coverImage ? `/${game.coverImage}` : PLACEHOLDER_SRC;
}

export default function WrappedPage(): JSX.Element {
	const [slideIndex, setSlideIndex] = createSignal(0);
	const [isPlaying, setIsPlaying] = createSignal(true);
	const [selectedMonth, setSelectedMonth] = createSignal<number | null>(null);
	const [shareStatus, setShareStatus] = createSignal<'idle' | 'copied'>('idle');

	let shareTimer: ReturnType<typeof setTimeout> | null = null;
	let touchStartX = 0;
	let touchStartY = 0;
	let trackedSlide = -1;
	let remainingMs: number = SLIDE_DURATIONS_MS[0];
	let timerStartedAt = 0;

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
	const maxMonthCount = createMemo(() => Math.max(1, ...summary().months.map((m) => m.count)));

	const activeMonthStat = createMemo(() => {
		const idx = selectedMonth();
		if (idx !== null) return summary().months[idx] ?? null;
		return summary().peakMonths[0] ?? summary().busiestHoursMonth ?? null;
	});

	const currentSlideDuration = createMemo(() => SLIDE_DURATIONS_MS[slideIndex()] ?? 12000);
	const isActivelyPlaying = createMemo(
		() => isPlaying() && !modalStore.isOpen && summary().totalGames > 0 && slideIndex() < TOTAL_SLIDES - 1
	);

	function goToSlide(index: number): void {
		const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, index));
		setSlideIndex(clamped);
	}

	function replayFromStart(): void {
		trackedSlide = -1;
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
			const slideChanged = slide !== trackedSlide;
			if (slideChanged) {
				trackedSlide = slide;
				remainingMs = SLIDE_DURATIONS_MS[slide] ?? 12000;
			}

			if (!browser || !playing || modalOpen || !hasGames) return;
			if (slide >= TOTAL_SLIDES - 1 || remainingMs <= 0) {
				setIsPlaying(false);
				return;
			}

			timerStartedAt = Date.now();
			const delay = remainingMs;
			const timer = setTimeout(() => {
				remainingMs = 0;
				setSlideIndex((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
			}, delay);

			return () => {
				clearTimeout(timer);
				const elapsed = Date.now() - timerStartedAt;
				remainingMs = Math.max(150, remainingMs - elapsed);
			};
		}
	);

	function nextSlide(): void {
		if (slideIndex() < TOTAL_SLIDES - 1) {
			setSlideIndex((prev) => prev + 1);
		}
	}

	function prevSlide(): void {
		if (slideIndex() > 0) {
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
							const isFinalActive = createMemo(() => isActive() && item().idx === TOTAL_SLIDES - 1);
							const isTimedActive = createMemo(() => isActive() && item().idx < TOTAL_SLIDES - 1);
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
										class={[
											'wrapped-progress-fill',
											{
												done: isDone(),
												running: isTimedActive(),
												final: isFinalActive(),
											},
										]}
										style={isTimedActive() ? { '--slide-duration': `${currentSlideDuration()}ms` } : undefined}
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
												class={['mosaic-card wrapped-pop', `mosaic-pos-${idx()}`]}
												style={{ '--pop-delay': `${450 + idx() * 220}ms` }}
											>
												<img src={coverSrc(game())} alt="" loading="eager" decoding="async" />
											</div>
										)}
									</For>
								</div>

								<div class="intro-actions wrapped-pop" style={{ '--pop-delay': '1800ms' }}>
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
									<div class="big-stat-card primary-stat wrapped-pop" style={{ '--pop-delay': '550ms' }}>
										<Clock size={24} class="stat-icon" aria-hidden="true" />
										<div class="big-stat-value">{summary().formattedTotalTime}</div>
										<div class="big-stat-label">Total playtime ({summary().fullDaysPlayed} full days)</div>
									</div>

									<div class="big-stat-card wrapped-pop" style={{ '--pop-delay': '1400ms' }}>
										<Hourglass size={24} class="stat-icon" aria-hidden="true" />
										<div class="big-stat-value">{summary().formattedAvgTime}</div>
										<div class="big-stat-label">Average length per game</div>
									</div>

									<div class="big-stat-card wrapped-pop" style={{ '--pop-delay': '2250ms' }}>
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
													class="bookend-card wrapped-pop"
													style={{ '--pop-delay': '3300ms' }}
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
													class="bookend-card wrapped-pop"
													style={{ '--pop-delay': '4400ms' }}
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
											<div class="genre-bar-row wrapped-pop" style={{ '--pop-delay': `${550 + idx() * 900}ms` }}>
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
															class={['genre-bar-fill', { top: idx() === 0 }]}
															style={{ width: `${Math.max(12, Math.round((genre().count / maxGenreCount()) * 100))}%` }}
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

								<div class="platforms-footer wrapped-pop" style={{ '--pop-delay': '5200ms' }}>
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

						{/* SLIDE 3: MONTHLY RHYTHM */}
						<Match when={slideIndex() === 3}>
							<section class="wrapped-slide slide-rhythm" aria-label={SLIDE_LABELS[3]}>
								<div class="slide-eyebrow">Monthly Rhythm</div>
								<h2 class="slide-headline">
									<Show
										when={summary().peakMonths.length > 0}
										fallback={<span>Your {WRAPPED_YEAR} completion pace</span>}
									>
										Peak month{summary().peakMonths.length > 1 ? 's' : ''}:{' '}
										<span class="accent-pop">
											{summary()
												.peakMonths.map((m) => m.shortLabel)
												.join(', ')}
										</span>
										.
									</Show>
								</h2>

								<div class="rhythm-chart" role="group" aria-label="Games finished by month">
									<For each={summary().months} keyed={(m) => m.month}>
										{(m) => {
											const isPeak = createMemo(() => summary().peakMonths.some((p) => p.month === m().month));
											const isSelected = createMemo(() => activeMonthStat()?.month === m().month);
											const heightPct = createMemo(() =>
												m().count === 0 ? 6 : Math.max(18, Math.round((m().count / maxMonthCount()) * 100))
											);
											return (
												<button
													type="button"
													class={['rhythm-bar-col', { peak: isPeak(), selected: isSelected(), empty: m().count === 0 }]}
													onClick={() => setSelectedMonth(m().month)}
													aria-pressed={isSelected() ? 'true' : 'false'}
													aria-label={`${m().fullLabel}: ${m().count} games, ${m().formattedTime}`}
												>
													<span class="rhythm-count">{m().count > 0 ? m().count : ''}</span>
													<span class="rhythm-bar-wrap">
														<span class="rhythm-bar" style={{ height: `${heightPct()}%` }} />
													</span>
													<span class="rhythm-label">{m().shortLabel}</span>
												</button>
											);
										}}
									</For>
								</div>

								<Show when={activeMonthStat()}>
									{(month) => (
										<div class="rhythm-spotlight">
											<div class="rhythm-spotlight-head">
												<Flame size={16} aria-hidden="true" />
												<strong>
													{month().fullLabel} {WRAPPED_YEAR}
												</strong>
												<span>
													{month().count} {month().count === 1 ? 'game' : 'games'} · {month().formattedTime}
												</span>
											</div>
											<Show
												when={month().games.length > 0}
												fallback={<p class="rhythm-empty-msg">A quiet recharge month.</p>}
											>
												<div class="rhythm-games-grid">
													<For each={month().games} keyed={(g) => g.id}>
														{(g) => (
															<button type="button" class="rhythm-game-card" onClick={() => openGameDetail(g())}>
																<img src={coverSrc(g())} alt={g().title} class="rhythm-game-cover" />
																<div class="rhythm-game-info">
																	<strong class="rhythm-game-title">{g().title}</strong>
																	<span class="rhythm-game-meta">
																		{g().playtime}
																		{g().score !== null ? ` · ${g().score}/20` : ''}
																	</span>
																</div>
															</button>
														)}
													</For>
												</div>
											</Show>
										</div>
									)}
								</Show>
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
												class="crown-card wrapped-pop"
												style={{ '--pop-delay': `${550 + idx() * 1050}ms` }}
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
													{game().tier?.charAt(0)} Tier · {game().playtime}
												</span>
											</button>
										)}
									</For>
								</div>

								<div class="tiers-and-avgs wrapped-pop" style={{ '--pop-delay': '4900ms' }}>
									<div class="tier-breakdown-box">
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

									<div class="avg-scores-box">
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
												class="award-card wrapped-pop"
												style={{ '--pop-delay': '600ms' }}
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
												class="award-card wrapped-pop"
												style={{ '--pop-delay': '1800ms' }}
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
												class="award-card wrapped-pop"
												style={{ '--pop-delay': '3000ms' }}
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
												class="award-card wrapped-pop"
												style={{ '--pop-delay': '4200ms' }}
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
												class="persona-showcase-card wrapped-pop"
												style={{ '--pop-delay': `${700 + idx() * 1150}ms` }}
												onClick={() => openGameDetail(item().game)}
												aria-label={`${item().role}: ${item().game.title} (${item().detail})`}
											>
												<div class="persona-showcase-cover-wrap">
													<img src={coverSrc(item().game)} alt={item().game.title} loading="lazy" decoding="async" />
													<span class="persona-role-badge">{item().role}</span>
												</div>
												<strong class="persona-showcase-title">{item().game.title}</strong>
												<span class="persona-showcase-detail">{item().detail}</span>
											</button>
										)}
									</For>
								</div>

								<ul class="persona-traits wrapped-pop" style={{ '--pop-delay': '6400ms' }}>
									<For each={summary().persona.traits} keyed={(t) => t}>
										{(trait) => <li class="persona-trait-pill">{trait()}</li>}
									</For>
								</ul>
							</section>
						</Match>

						{/* SLIDE 7: SHAREABLE SUMMARY POSTER */}
						<Match when={slideIndex() === 7}>
							<section class="wrapped-slide slide-poster" aria-label={SLIDE_LABELS[7]}>
								<div class="poster-card">
									<div class="poster-cover-strip" aria-hidden="true">
										<For each={summary().games.slice(0, 12)} keyed={(g) => g.id}>
											{(g) => <img src={coverSrc(g())} alt="" loading="lazy" decoding="async" />}
										</For>
									</div>

									<div class="poster-header">
										<div>
											<span class="poster-kicker">GAMING TRACKER</span>
											<h2 class="poster-title">{WRAPPED_YEAR} WRAPPED</h2>
										</div>
										<span class="poster-persona-tag">{summary().persona.title}</span>
									</div>

									<div class="poster-kpis">
										<div class="poster-kpi">
											<strong>{summary().totalGames}</strong>
											<span>Games Finished</span>
										</div>
										<div class="poster-kpi">
											<strong>{summary().totalHours}h</strong>
											<span>Hours Played</span>
										</div>
										<div class="poster-kpi">
											<strong>{summary().averages.score}/20</strong>
											<span>Avg Score</span>
										</div>
										<div class="poster-kpi">
											<strong>{summary().genres[0]?.name ?? '—'}</strong>
											<span>#1 Genre</span>
										</div>
									</div>

									<div class="poster-top-list">
										<div class="poster-section-label">Top Games of {WRAPPED_YEAR}</div>
										<ol class="poster-games-ol">
											<For each={summary().topGames} keyed={(g) => g.id}>
												{(game, idx) => (
													<li>
														<button type="button" class="poster-game-row" onClick={() => openGameDetail(game())}>
															<span class="poster-rank">0{idx() + 1}</span>
															<img src={coverSrc(game())} alt={game().title} class="poster-thumb" />
															<span class="poster-game-name">{game().title}</span>
															<span class="poster-game-score">{game().score}/20</span>
														</button>
													</li>
												)}
											</For>
										</ol>
									</div>

									<div class="poster-footer">
										<span>
											Peak:{' '}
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
