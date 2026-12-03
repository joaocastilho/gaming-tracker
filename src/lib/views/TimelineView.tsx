import { Calendar, Clock, Expand, Maximize2, Minimize2, Minus, Plus, Sparkles } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createMemo, createSignal, For, onSettled, Show, untrack } from 'solid-js';
import { imageErrorStore } from '#lib/stores/imageErrors.js';
import { modalStore } from '#lib/stores/modal.js';
import { windowSize } from '#lib/stores/window.js';
import type { Game, TierValue } from '#lib/types/game.js';
import { formatShortDate } from '#lib/utils/dateUtils.js';
import { browser } from '#lib/utils/env.js';
import { preloadImage } from '#lib/utils/imagePreload.js';
import { prefersReducedMotion } from '#lib/utils/motion.js';
import { getTierClass, getTierDisplayName } from '#lib/utils/tierUtils.js';
import {
	buildTimelineEntries,
	clampViewportCenter,
	clientToStagePoint,
	computeActivityBuckets,
	computePosterLanes,
	computeTimelineDomain,
	computeTimeTicks,
	computeZoomAtAnchor,
	cullPostersByWorldOffset,
	DAY_MS,
	formatZoomRangeSummary,
	type TimelineEntry,
} from '#lib/utils/timelineUtils.js';
import './TimelineView.css';

export interface TimelineViewProps {
	games: Game[];
	onOpenModal?: (game: Game, displayedGames: Game[]) => void;
}

const PLACEHOLDER_SRC = '/covers/placeholder_cover.webp';
const MAX_PX_PER_DAY = 56;
const MIN_ABSOLUTE_PX_PER_DAY = 0.25;
const DRAG_CLICK_THRESHOLD = 6;
const MINIMAP_BUCKETS = 84;

const TIER_FILTERS: readonly { value: TierValue; short: string }[] = [
	{ value: 'S - Masterpiece', short: 'S' },
	{ value: 'A - Amazing', short: 'A' },
	{ value: 'B - Great', short: 'B' },
	{ value: 'C - Good', short: 'C' },
	{ value: 'D - Decent', short: 'D' },
	{ value: 'E - Bad', short: 'E' },
];

type ZoomPresetId = 'all' | 'year' | 'quarter' | 'month';
type MinimapDragMode = 'scrub' | 'resize-left' | 'resize-right';

function toSmallCoverPath(coverImage: string): string {
	if (!coverImage) return PLACEHOLDER_SRC;
	const base = coverImage.startsWith('/') ? coverImage : `/${coverImage}`;
	if (base.endsWith('.webp') && !base.includes('placeholder_cover') && !base.endsWith('-200w.webp')) {
		return base.replace(/\.webp$/, '-200w.webp');
	}
	return base;
}

export default function TimelineView(props: TimelineViewProps): JSX.Element {
	const [stageEl, setStageEl] = createSignal<HTMLDivElement | null>(null);
	const [minimapEl, setMinimapEl] = createSignal<HTMLDivElement | null>(null);
	const [viewportWidth, setViewportWidth] = createSignal(1024);
	const [stageHeight, setStageHeight] = createSignal(560);
	const [selectedTier, setSelectedTier] = createSignal<TierValue | null>(null);
	const [hoveredEntry, setHoveredEntry] = createSignal<TimelineEntry | null>(null);
	const [selectedEntry, setSelectedEntry] = createSignal<TimelineEntry | null>(null);
	const [isDragging, setIsDragging] = createSignal(false);
	const [isPanning, setIsPanning] = createSignal(false);
	const [hasInteracted, setHasInteracted] = createSignal(false);
	const [isFullscreen, setIsFullscreen] = createSignal(false);

	const activeEntry = createMemo(() => hoveredEntry() ?? selectedEntry());
	const isMobileViewport = createMemo(() => windowSize.width < 768);

	const isRotatedFullscreen = createMemo(
		() => isFullscreen() && windowSize.width < 768 && windowSize.height > windowSize.width
	);

	const allEntries = createMemo(() => buildTimelineEntries(props.games));
	const filteredEntries = createMemo(() => {
		const tier = selectedTier();
		const list = allEntries();
		if (!tier) return list;
		return list.filter((e) => e.game.tier === tier);
	});
	const chronologicalGames = createMemo<Game[]>(() => filteredEntries().map((e) => e.game));
	const domain = createMemo(() => computeTimelineDomain(allEntries()));

	const minPxPerDay = createMemo(() => {
		const d = domain();
		const spanDays = Math.max(30, (d.maxTime - d.minTime) / DAY_MS);
		const fitAll = viewportWidth() / spanDays;
		return Math.max(MIN_ABSOLUTE_PX_PER_DAY, Math.min(2, fitAll));
	});

	const [pxPerDay, setPxPerDay] = createSignal(2.2);
	const [centerTimeMs, setCenterTimeMs] = createSignal(Date.now());
	let initializedView = false;

	let inertiaRafId: number | null = null;
	let animateRafId: number | null = null;
	let dragPointerId: number | null = null;
	let dragStartX = 0;
	let dragLastX = 0;
	let dragSamples: { x: number; t: number }[] = [];
	let dragMoved = false;
	let pointerCaptured = false;
	let cachedStageRect: DOMRect | null = null;
	const activePointers = new Map<number, { x: number; y: number }>();
	let pinchLastDistance = 0;
	let pinchLastMidX = 0;
	let minimapPointerId: number | null = null;
	let minimapDragMode: MinimapDragMode = 'scrub';
	let minimapAnchorStartMs = 0;
	let minimapAnchorEndMs = 0;

	function stopAnimations(): void {
		if (inertiaRafId !== null) {
			cancelAnimationFrame(inertiaRafId);
			inertiaRafId = null;
		}
		if (animateRafId !== null) {
			cancelAnimationFrame(animateRafId);
			animateRafId = null;
		}
	}

	onSettled(() => () => {
		stopAnimations();
	});

	// Body scroll lock & Escape handler while in fullscreen
	createEffect(
		() => isFullscreen(),
		(fullscreen) => {
			if (!browser || !fullscreen) return;
			document.body.classList.add('no-scroll');
			const onKeyDown = (event: KeyboardEvent) => {
				if (event.key === 'Escape' && !modalStore.isOpen) {
					event.preventDefault();
					setIsFullscreen(false);
				}
			};
			window.addEventListener('keydown', onKeyDown);
			return () => {
				document.body.classList.remove('no-scroll');
				window.removeEventListener('keydown', onKeyDown);
			};
		}
	);

	createEffect(
		() => ({ el: stageEl(), fs: isFullscreen(), rotated: isRotatedFullscreen() }),
		({ el }) => {
			if (!el) return;
			const updateSize = () => {
				if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
				if (el.clientHeight > 0) setStageHeight(el.clientHeight);
			};
			updateSize();
			const rafId = requestAnimationFrame(updateSize);
			if (typeof ResizeObserver === 'undefined') {
				return () => cancelAnimationFrame(rafId);
			}
			const observer = new ResizeObserver((entries) => {
				const rect = entries[0]?.contentRect;
				if (!rect) return;
				if (rect.width > 0) setViewportWidth(rect.width);
				if (rect.height > 0) setStageHeight(rect.height);
			});
			observer.observe(el);
			return () => {
				cancelAnimationFrame(rafId);
				observer.disconnect();
			};
		}
	);

	// Preload compact -200w.webp covers in background batches so dragging back in time is instant
	createEffect(
		() => filteredEntries(),
		(entries) => {
			if (!browser || entries.length === 0) return;
			let index = entries.length - 1;
			let timerId: ReturnType<typeof setTimeout> | null = null;
			const preloadBatch = () => {
				const end = Math.max(-1, index - 16);
				for (let i = index; i > end; i--) {
					const cover = entries[i]?.game.coverImage;
					if (cover) preloadImage(toSmallCoverPath(cover));
				}
				index = end;
				if (index >= 0) {
					timerId = setTimeout(preloadBatch, 40);
				}
			};
			timerId = setTimeout(preloadBatch, 60);
			return () => {
				if (timerId !== null) clearTimeout(timerId);
			};
		}
	);

	// Initialize viewport to frame the most recent ~12 months, and keep bounds clamped on stage resize
	createEffect(
		() => ({ entries: allEntries(), width: viewportWidth() }),
		({ entries, width }) => {
			if (entries.length === 0 || width <= 0) return;
			untrack(() => {
				const d = domain();
				if (!initializedView || !hasInteracted()) {
					initializedView = true;
					const spanDays = Math.max(30, (d.maxTime - d.minTime) / DAY_MS);
					const targetDays = Math.min(spanDays, 365);
					const initialZoom = Math.min(MAX_PX_PER_DAY, Math.max(minPxPerDay(), width / targetDays));
					const initialCenter = clampViewportCenter(d.maxTime, d.minTime, d.maxTime, width, initialZoom);
					setPxPerDay(initialZoom);
					setCenterTimeMs(initialCenter);
					return;
				}
				const clampedZoom = Math.min(MAX_PX_PER_DAY, Math.max(minPxPerDay(), pxPerDay()));
				const clampedCenter = clampViewportCenter(centerTimeMs(), d.minTime, d.maxTime, width, clampedZoom);
				if (clampedZoom !== pxPerDay()) setPxPerDay(clampedZoom);
				if (clampedCenter !== centerTimeMs()) setCenterTimeMs(clampedCenter);
			});
		}
	);

	function animateTo(targetCenterMs: number, targetPxPerDay: number): void {
		stopAnimations();
		const d = domain();
		const width = viewportWidth();
		const clampedZoom = Math.min(MAX_PX_PER_DAY, Math.max(minPxPerDay(), targetPxPerDay));
		const clampedCenter = clampViewportCenter(targetCenterMs, d.minTime, d.maxTime, width, clampedZoom);

		if (prefersReducedMotion()) {
			setCenterTimeMs(clampedCenter);
			setPxPerDay(clampedZoom);
			return;
		}

		const startCenter = centerTimeMs();
		const startZoom = pxPerDay();
		const startLogZoom = Math.log(startZoom);
		const targetLogZoom = Math.log(clampedZoom);
		const startTime = performance.now();
		const duration = 380;

		const step = (now: number) => {
			const progress = Math.min(1, (now - startTime) / duration);
			const eased = 1 - (1 - progress) ** 3;
			const nextZoom = Math.exp(startLogZoom + (targetLogZoom - startLogZoom) * eased);
			const nextCenter = clampViewportCenter(
				startCenter + (clampedCenter - startCenter) * eased,
				d.minTime,
				d.maxTime,
				width,
				nextZoom
			);
			setCenterTimeMs(nextCenter);
			setPxPerDay(nextZoom);
			if (progress < 1) {
				animateRafId = requestAnimationFrame(step);
			} else {
				animateRafId = null;
			}
		};

		animateRafId = requestAnimationFrame(step);
	}

	function zoomByFactor(factor: number, anchorX = viewportWidth() / 2): void {
		stopAnimations();
		setHasInteracted(true);
		const d = domain();
		const next = computeZoomAtAnchor({
			centerTimeMs: centerTimeMs(),
			pxPerDay: pxPerDay(),
			nextPxPerDay: pxPerDay() * factor,
			anchorX,
			viewportWidth: viewportWidth(),
			minPxPerDay: minPxPerDay(),
			maxPxPerDay: MAX_PX_PER_DAY,
			minTime: d.minTime,
			maxTime: d.maxTime,
		});
		setPxPerDay(next.pxPerDay);
		setCenterTimeMs(next.centerTimeMs);
	}

	function applyZoomPreset(preset: ZoomPresetId): void {
		setHasInteracted(true);
		const d = domain();
		const width = viewportWidth();
		if (preset === 'all') {
			const spanDays = Math.max(30, (d.maxTime - d.minTime) / DAY_MS);
			animateTo((d.minTime + d.maxTime) / 2, width / spanDays);
			return;
		}
		const presetDays = preset === 'year' ? 365 : preset === 'quarter' ? 95 : 32;
		animateTo(centerTimeMs(), width / presetDays);
	}

	const viewHalfSpanMs = createMemo(() => (viewportWidth() / 2 / Math.max(0.05, pxPerDay())) * DAY_MS);
	const viewStartMs = createMemo(() => centerTimeMs() - viewHalfSpanMs());
	const viewEndMs = createMemo(() => centerTimeMs() + viewHalfSpanMs());

	// Single GPU-composited world offset — dragging updates ONE transform instead of every poster/tick.
	const worldOffsetX = createMemo(() => {
		const d = domain();
		return viewportWidth() / 2 - ((centerTimeMs() - d.minTime) / DAY_MS) * pxPerDay();
	});

	// Coarse 480px culling bucket so panning smoothly doesn't re-evaluate <For> frequently.
	const cullAnchorX = createMemo(() => Math.round(worldOffsetX() / 480) * 480);

	const ticks = createMemo(() => {
		const d = domain();
		const width = viewportWidth();
		const zoom = pxPerDay();
		const anchorX = cullAnchorX();
		const marginPx = Math.max(720, width * 0.9);
		const tickStart = Math.max(d.minTime, d.minTime + ((-marginPx - anchorX) / zoom) * DAY_MS);
		const tickEnd = Math.min(d.maxTime, d.minTime + ((width + marginPx - anchorX) / zoom) * DAY_MS);
		return computeTimeTicks(tickStart, tickEnd, zoom);
	});

	// Lane layout depends ONLY on zoom & stage dimensions — never on pan position,
	// so posters stay locked to their vertical lane while dragging smoothly.
	const laneAssignedPosters = createMemo(() =>
		computePosterLanes({
			entries: filteredEntries(),
			minTime: domain().minTime,
			pxPerDay: pxPerDay(),
			viewportWidth: viewportWidth(),
			stageHeight: stageHeight(),
		})
	);

	const visiblePosters = createMemo(() => {
		const width = viewportWidth();
		const marginPx = Math.max(720, width * 0.9);
		return cullPostersByWorldOffset(laneAssignedPosters(), cullAnchorX(), width, marginPx);
	});

	const visibleCount = createMemo(() => {
		const entries = filteredEntries();
		const len = entries.length;
		if (len === 0) return 0;
		const start = viewStartMs();
		const end = viewEndMs();

		let lo = 0;
		let hi = len;
		while (lo < hi) {
			const mid = (lo + hi) >>> 1;
			if (entries[mid].timestamp < start) lo = mid + 1;
			else hi = mid;
		}
		const firstIdx = lo;

		lo = firstIdx;
		hi = len;
		while (lo < hi) {
			const mid = (lo + hi) >>> 1;
			if (entries[mid].timestamp <= end) lo = mid + 1;
			else hi = mid;
		}
		return lo - firstIdx;
	});

	const rangeSummary = createMemo(() => {
		const d = domain();
		return formatZoomRangeSummary(viewStartMs(), viewEndMs(), d.minTime, d.maxTime, visibleCount());
	});

	const activityBuckets = createMemo(() => {
		const d = domain();
		return computeActivityBuckets(filteredEntries(), d.minTime, d.maxTime, MINIMAP_BUCKETS);
	});

	const minimapLens = createMemo(() => {
		const d = domain();
		const span = Math.max(DAY_MS, d.maxTime - d.minTime);
		const leftPct = Math.max(0, Math.min(100, ((viewStartMs() - d.minTime) / span) * 100));
		const rightPct = Math.max(0, Math.min(100, ((viewEndMs() - d.minTime) / span) * 100));
		const widthPct = Math.max(3, rightPct - leftPct);
		return {
			left: `${Math.min(100 - widthPct, leftPct)}%`,
			width: `${widthPct}%`,
		};
	});

	const activePreset = createMemo<ZoomPresetId | null>(() => {
		const visibleDays = (viewEndMs() - viewStartMs()) / DAY_MS;
		const totalDays = (domain().maxTime - domain().minTime) / DAY_MS;
		if (visibleDays >= totalDays * 0.88) return 'all';
		if (visibleDays >= 260 && visibleDays <= 460) return 'year';
		if (visibleDays >= 65 && visibleDays <= 135) return 'quarter';
		if (visibleDays <= 48) return 'month';
		return null;
	});

	function getStagePoint(clientX: number, clientY: number, rectOverride?: DOMRect | null): { x: number; y: number } {
		const rect = rectOverride ?? stageEl()?.getBoundingClientRect();
		if (!rect) return { x: clientX, y: clientY };
		return clientToStagePoint(clientX, clientY, rect, isRotatedFullscreen());
	}

	function computeReleaseVelocity(now: number): number {
		if (dragSamples.length < 2) return 0;
		const newest = dragSamples[dragSamples.length - 1];
		if (now - newest.t > 80) return 0;
		let oldest = dragSamples[0];
		for (let i = dragSamples.length - 2; i >= 0; i--) {
			if (newest.t - dragSamples[i].t <= 100) {
				oldest = dragSamples[i];
			} else {
				break;
			}
		}
		const dt = newest.t - oldest.t;
		if (dt < 8) return 0;
		return (newest.x - oldest.x) / dt;
	}

	function startInertia(initialVelocityPxPerMs: number): void {
		if (prefersReducedMotion() || Math.abs(initialVelocityPxPerMs) < 0.08) return;
		stopAnimations();
		let velocity = Math.max(-3.5, Math.min(3.5, initialVelocityPxPerMs));
		let lastFrame = performance.now();

		const step = (now: number) => {
			const dt = Math.max(0, Math.min(32, now - lastFrame));
			lastFrame = now;
			if (dt === 0) {
				inertiaRafId = requestAnimationFrame(step);
				return;
			}
			const dx = velocity * dt;
			const d = domain();
			const width = viewportWidth();
			const zoom = pxPerDay();
			const prevCenter = centerTimeMs();
			const nextCenter = clampViewportCenter(prevCenter - (dx / zoom) * DAY_MS, d.minTime, d.maxTime, width, zoom);
			setCenterTimeMs(nextCenter);
			velocity *= 0.92 ** (dt / 16);

			if (Math.abs(velocity) > 0.025 && nextCenter !== prevCenter) {
				inertiaRafId = requestAnimationFrame(step);
			} else {
				inertiaRafId = null;
			}
		};

		inertiaRafId = requestAnimationFrame(step);
	}

	function handleStagePointerDown(event: PointerEvent): void {
		if (event.button !== 0 && event.pointerType === 'mouse') return;
		stopAnimations();
		setHasInteracted(true);
		cachedStageRect = stageEl()?.getBoundingClientRect() ?? null;
		const pt = getStagePoint(event.clientX, event.clientY, cachedStageRect);
		activePointers.set(event.pointerId, pt);

		if (activePointers.size === 2) {
			const pts = Array.from(activePointers.values());
			pinchLastDistance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
			pinchLastMidX = (pts[0].x + pts[1].x) / 2;
			dragPointerId = null;
			dragMoved = true;
			dragSamples = [];
			setIsDragging(false);
			setIsPanning(false);
			setHoveredEntry(null);
			stageEl()?.setPointerCapture?.(event.pointerId);
			return;
		}

		dragPointerId = event.pointerId;
		dragStartX = pt.x;
		dragLastX = pt.x;
		dragSamples = [{ x: pt.x, t: performance.now() }];
		dragMoved = false;
		pointerCaptured = false;
		setIsDragging(true);
		setIsPanning(false);
	}

	function handleStagePointerMove(event: PointerEvent): void {
		if (!activePointers.has(event.pointerId) && dragPointerId !== event.pointerId) return;
		const pt = getStagePoint(event.clientX, event.clientY, cachedStageRect);
		if (activePointers.has(event.pointerId)) {
			activePointers.set(event.pointerId, pt);
		}

		if (activePointers.size === 2) {
			const pts = Array.from(activePointers.values());
			const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
			const midX = (pts[0].x + pts[1].x) / 2;
			if (pinchLastDistance > 10 && dist > 10) {
				const d = domain();
				// Pan by midpoint delta, then zoom around current midpoint
				const midDx = midX - pinchLastMidX;
				const pannedCenter = clampViewportCenter(
					centerTimeMs() - (midDx / pxPerDay()) * DAY_MS,
					d.minTime,
					d.maxTime,
					viewportWidth(),
					pxPerDay()
				);
				const scaleFactor = dist / pinchLastDistance;
				const next = computeZoomAtAnchor({
					centerTimeMs: pannedCenter,
					pxPerDay: pxPerDay(),
					nextPxPerDay: pxPerDay() * scaleFactor,
					anchorX: midX,
					viewportWidth: viewportWidth(),
					minPxPerDay: minPxPerDay(),
					maxPxPerDay: MAX_PX_PER_DAY,
					minTime: d.minTime,
					maxTime: d.maxTime,
				});
				setPxPerDay(next.pxPerDay);
				setCenterTimeMs(next.centerTimeMs);
			}
			pinchLastDistance = dist;
			pinchLastMidX = midX;
			return;
		}

		if (dragPointerId !== event.pointerId) return;
		const dx = pt.x - dragLastX;
		if (dx === 0) return;

		if (!dragMoved && Math.abs(pt.x - dragStartX) > DRAG_CLICK_THRESHOLD) {
			dragMoved = true;
			setIsPanning(true);
			setHoveredEntry(null);
			if (!pointerCaptured) {
				pointerCaptured = true;
				stageEl()?.setPointerCapture?.(event.pointerId);
			}
		}

		const now = performance.now();
		dragSamples.push({ x: pt.x, t: now });
		while (dragSamples.length > 2 && now - dragSamples[0].t > 120) {
			dragSamples.shift();
		}
		dragLastX = pt.x;

		const d = domain();
		const nextCenter = clampViewportCenter(
			centerTimeMs() - (dx / pxPerDay()) * DAY_MS,
			d.minTime,
			d.maxTime,
			viewportWidth(),
			pxPerDay()
		);
		setCenterTimeMs(nextCenter);
	}

	function handleStagePointerUp(event: PointerEvent): void {
		activePointers.delete(event.pointerId);
		if (activePointers.size === 1) {
			// Seamless handoff from 2-finger pinch back to 1-finger drag
			const remaining = activePointers.entries().next().value;
			if (remaining) {
				dragPointerId = remaining[0];
				dragLastX = remaining[1].x;
				dragStartX = remaining[1].x;
				dragSamples = [{ x: remaining[1].x, t: performance.now() }];
			}
			pinchLastDistance = 0;
			return;
		}
		if (dragPointerId !== event.pointerId) return;
		dragPointerId = null;
		cachedStageRect = null;
		setIsDragging(false);
		setIsPanning(false);
		if (pointerCaptured) {
			pointerCaptured = false;
			stageEl()?.releasePointerCapture?.(event.pointerId);
		}
		if (dragMoved) {
			startInertia(computeReleaseVelocity(performance.now()));
		}
		dragSamples = [];
	}

	function handleStageWheel(event: WheelEvent): void {
		event.preventDefault();
		stopAnimations();
		setHasInteracted(true);
		const d = domain();

		if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) {
			const panDelta = event.shiftKey && Math.abs(event.deltaX) < 1 ? event.deltaY : event.deltaX;
			const nextCenter = clampViewportCenter(
				centerTimeMs() + (panDelta / pxPerDay()) * DAY_MS,
				d.minTime,
				d.maxTime,
				viewportWidth(),
				pxPerDay()
			);
			setCenterTimeMs(nextCenter);
			return;
		}

		const pt = getStagePoint(event.clientX, event.clientY);
		const zoomIntensity = event.ctrlKey ? 0.008 : 0.0022;
		const factor = Math.exp(-event.deltaY * zoomIntensity);
		zoomByFactor(factor, pt.x);
	}

	function handleStageKeyDown(event: KeyboardEvent): void {
		const d = domain();
		const panStepMs = ((viewportWidth() * 0.25) / pxPerDay()) * DAY_MS;

		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			animateTo(centerTimeMs() - panStepMs, pxPerDay());
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			animateTo(centerTimeMs() + panStepMs, pxPerDay());
		} else if (event.key === '+' || event.key === '=') {
			event.preventDefault();
			zoomByFactor(1.35);
		} else if (event.key === '-' || event.key === '_') {
			event.preventDefault();
			zoomByFactor(1 / 1.35);
		} else if (event.key === '0') {
			event.preventDefault();
			applyZoomPreset('all');
		} else if (event.key === 'Home') {
			event.preventDefault();
			animateTo(d.minTime, pxPerDay());
		} else if (event.key === 'End') {
			event.preventDefault();
			animateTo(d.maxTime, pxPerDay());
		}
	}

	function minimapClientToTime(clientX: number, clientY: number): number | null {
		const el = minimapEl();
		if (!el) return null;
		const rect = el.getBoundingClientRect();
		const rotated = isRotatedFullscreen();
		const trackLength = rotated ? rect.height : rect.width;
		if (trackLength <= 0) return null;
		const pos = clientToStagePoint(clientX, clientY, rect, rotated).x;
		const ratio = Math.max(0, Math.min(1, pos / trackLength));
		const d = domain();
		return d.minTime + ratio * (d.maxTime - d.minTime);
	}

	function applyMinimapInteraction(clientX: number, clientY: number): void {
		const targetTime = minimapClientToTime(clientX, clientY);
		if (targetTime === null) return;
		const d = domain();
		const width = viewportWidth();
		const minWindowMs = (width / MAX_PX_PER_DAY) * DAY_MS;

		if (minimapDragMode === 'resize-left') {
			const nextStart = Math.max(d.minTime, Math.min(minimapAnchorEndMs - minWindowMs, targetTime));
			const spanDays = Math.max(1, (minimapAnchorEndMs - nextStart) / DAY_MS);
			const nextZoom = Math.min(MAX_PX_PER_DAY, Math.max(minPxPerDay(), width / spanDays));
			setPxPerDay(nextZoom);
			setCenterTimeMs(clampViewportCenter((nextStart + minimapAnchorEndMs) / 2, d.minTime, d.maxTime, width, nextZoom));
			return;
		}

		if (minimapDragMode === 'resize-right') {
			const nextEnd = Math.min(d.maxTime, Math.max(minimapAnchorStartMs + minWindowMs, targetTime));
			const spanDays = Math.max(1, (nextEnd - minimapAnchorStartMs) / DAY_MS);
			const nextZoom = Math.min(MAX_PX_PER_DAY, Math.max(minPxPerDay(), width / spanDays));
			setPxPerDay(nextZoom);
			setCenterTimeMs(clampViewportCenter((minimapAnchorStartMs + nextEnd) / 2, d.minTime, d.maxTime, width, nextZoom));
			return;
		}

		setCenterTimeMs(clampViewportCenter(targetTime, d.minTime, d.maxTime, width, pxPerDay()));
	}

	function startMinimapDrag(event: PointerEvent, mode: MinimapDragMode): void {
		event.stopPropagation();
		stopAnimations();
		setHasInteracted(true);
		minimapPointerId = event.pointerId;
		minimapDragMode = mode;
		const d = domain();
		minimapAnchorStartMs = Math.max(d.minTime, viewStartMs());
		minimapAnchorEndMs = Math.min(d.maxTime, viewEndMs());
		minimapEl()?.setPointerCapture?.(event.pointerId);
		if (mode === 'scrub') {
			applyMinimapInteraction(event.clientX, event.clientY);
		}
	}

	function handleMinimapPointerDown(event: PointerEvent): void {
		startMinimapDrag(event, 'scrub');
	}

	function handleMinimapPointerMove(event: PointerEvent): void {
		if (minimapPointerId !== event.pointerId) return;
		applyMinimapInteraction(event.clientX, event.clientY);
	}

	function handleMinimapPointerUp(event: PointerEvent): void {
		if (minimapPointerId !== event.pointerId) return;
		minimapPointerId = null;
		minimapDragMode = 'scrub';
		minimapEl()?.releasePointerCapture?.(event.pointerId);
	}

	function coverSource(coverImage: string): string {
		if (!coverImage) return PLACEHOLDER_SRC;
		const small = toSmallCoverPath(coverImage);
		if (!imageErrorStore.hasFailed(small)) return small;
		const full = coverImage.startsWith('/') ? coverImage : `/${coverImage}`;
		if (!imageErrorStore.hasFailed(full)) return full;
		return PLACEHOLDER_SRC;
	}

	function handleCoverError(event: Event, coverImage: string): void {
		const target = event.currentTarget;
		if (!(target instanceof HTMLImageElement)) return;
		const currentSrc = target.getAttribute('src') ?? '';
		if (currentSrc.includes('placeholder_cover')) return;
		const failedSrc = target.currentSrc || target.src;
		if (failedSrc && !failedSrc.includes('placeholder_cover')) {
			imageErrorStore.markFailed(failedSrc);
		}
		const small = toSmallCoverPath(coverImage);
		if (currentSrc === small) {
			imageErrorStore.markFailed(small);
			const full = coverImage.startsWith('/') ? coverImage : `/${coverImage}`;
			if (full !== small && !imageErrorStore.hasFailed(full)) {
				target.src = full;
				return;
			}
		}
		target.src = PLACEHOLDER_SRC;
	}

	function openGameDetail(entry: TimelineEntry): void {
		if (props.onOpenModal) {
			props.onOpenModal(entry.game, chronologicalGames());
		} else {
			modalStore.openViewModal(entry.game, chronologicalGames());
		}
	}

	function handlePosterClick(event: MouseEvent, entry: TimelineEntry): void {
		event.stopPropagation();
		if (dragMoved) return;
		if (isMobileViewport()) {
			if (selectedEntry()?.id === entry.id) {
				openGameDetail(entry);
			} else {
				setSelectedEntry(entry);
			}
			return;
		}
		openGameDetail(entry);
	}

	function handleStageClick(): void {
		if (dragMoved) return;
		if (selectedEntry()) {
			setSelectedEntry(null);
		}
	}

	return (
		<div
			class={[
				'timeline-view',
				{
					'is-fullscreen': isFullscreen(),
					'is-rotated': isRotatedFullscreen(),
				},
			]}
		>
			<div class="timeline-shell">
				<Show
					when={allEntries().length > 0}
					fallback={
						<section class="timeline-empty">
							<Sparkles size={32} />
							<h3>No completed games with dates yet</h3>
							<p>Finish a game and record a completion date to watch your timeline unfold.</p>
						</section>
					}
				>
					<section class="timeline-card">
						<div class="timeline-topbar">
							<div class="timeline-inspector" aria-live="polite">
								<Show
									when={activeEntry()}
									fallback={
										<div class="inspector-range">
											<span class="inspector-range-dates">{rangeSummary().label}</span>
											<span class="inspector-dot" aria-hidden="true" />
											<span class="inspector-range-count">{rangeSummary().countLabel}</span>
										</div>
									}
								>
									{(active) => (
										<div class="inspector-game">
											<span class="inspector-title">{active().game.title}</span>
											<span class="inspector-meta">
												<Calendar size={13} />
												{formatShortDate(active().game.finishedDate)}
											</span>
											<Show when={active().game.playtime}>
												<span class="inspector-meta">
													<Clock size={13} />
													{active().game.playtime}
												</span>
											</Show>
											<Show when={active().game.tier}>
												<span class={['inspector-tier', getTierClass(active().game.tier ?? '')]}>
													{getTierDisplayName(active().game.tier ?? '')}
												</span>
											</Show>
											<Show when={active().game.score !== null}>
												<span class="inspector-score">{active().game.score}/20</span>
											</Show>
										</div>
									)}
								</Show>
							</div>

							<div class="timeline-controls-right">
								<fieldset class="timeline-tier-filters" aria-label="Filter timeline by tier">
									<button
										type="button"
										class={['tier-pill', { active: selectedTier() === null }]}
										aria-pressed={selectedTier() === null ? 'true' : 'false'}
										onClick={() => setSelectedTier(null)}
									>
										All
									</button>
									<For each={TIER_FILTERS} keyed={(t) => t.value}>
										{(tierItem) => (
											<button
												type="button"
												class={[
													'tier-pill',
													getTierClass(tierItem().value),
													{ active: selectedTier() === tierItem().value },
												]}
												aria-pressed={selectedTier() === tierItem().value ? 'true' : 'false'}
												onClick={() => setSelectedTier((prev) => (prev === tierItem().value ? null : tierItem().value))}
												title={tierItem().value}
											>
												{tierItem().short}
											</button>
										)}
									</For>
								</fieldset>

								<div class="timeline-zoom-controls">
									<fieldset class="zoom-presets" aria-label="Zoom scale">
										{(
											[
												{ id: 'all', label: 'All' },
												{ id: 'year', label: '1Y' },
												{ id: 'quarter', label: '3M' },
												{ id: 'month', label: '1M' },
											] as const
										).map((preset) => (
											<button
												type="button"
												class={['zoom-preset-btn', { active: activePreset() === preset.id }]}
												aria-pressed={activePreset() === preset.id ? 'true' : 'false'}
												onClick={() => applyZoomPreset(preset.id)}
											>
												{preset.label}
											</button>
										))}
									</fieldset>

									<div class="zoom-step-group">
										<button
											type="button"
											class="zoom-icon-btn"
											onClick={() => zoomByFactor(1 / 1.45)}
											aria-label="Zoom out"
											title="Zoom out (-)"
										>
											<Minus size={14} />
										</button>
										<button
											type="button"
											class="zoom-icon-btn"
											onClick={() => zoomByFactor(1.45)}
											aria-label="Zoom in"
											title="Zoom in (+)"
										>
											<Plus size={14} />
										</button>
										<button
											type="button"
											class="zoom-icon-btn"
											onClick={() => applyZoomPreset('all')}
											aria-label="Fit entire timeline"
											title="Fit all (0)"
										>
											<Maximize2 size={13} />
										</button>
									</div>

									<button
										type="button"
										class={['fullscreen-btn', { active: isFullscreen() }]}
										aria-pressed={isFullscreen() ? 'true' : 'false'}
										aria-label={isFullscreen() ? 'Exit fullscreen' : 'Enter fullscreen'}
										title={isFullscreen() ? 'Exit fullscreen (Esc)' : 'Fullscreen view'}
										onClick={() => setIsFullscreen((prev) => !prev)}
									>
										<Show when={isFullscreen()} fallback={<Expand size={14} />}>
											<Minimize2 size={14} />
										</Show>
										<span class="fullscreen-btn-label">{isFullscreen() ? 'Exit' : 'Fullscreen'}</span>
									</button>
								</div>
							</div>
						</div>

						{/* biome-ignore lint/a11y/useSemanticElements: interactive pan/zoom canvas uses role="region" with keyboard navigation */}
						<div
							ref={setStageEl}
							class={['timeline-stage', { dragging: isDragging(), panning: isPanning() }]}
							role="region"
							aria-label="Interactive game completion timeline. Drag to pan, scroll or pinch to zoom, or use arrow keys."
							// biome-ignore lint/a11y/noNoninteractiveTabindex: timeline pan/zoom canvas requires keyboard focus for arrow-key navigation
							tabindex="0"
							onClick={handleStageClick}
							onDragStart={(e) => e.preventDefault()}
							onPointerDown={handleStagePointerDown}
							onPointerMove={handleStagePointerMove}
							onPointerUp={handleStagePointerUp}
							onPointerCancel={handleStagePointerUp}
							onWheel={handleStageWheel}
							onKeyDown={handleStageKeyDown}
						>
							<div class="timeline-axis" aria-hidden="true" />

							<div class="timeline-world" style={{ transform: `translate3d(${worldOffsetX()}px, 0, 0)` }}>
								<div class="timeline-grid-layer" aria-hidden="true">
									<For each={ticks()} keyed={(t) => t.id}>
										{(tick) => {
											const domainX = createMemo(() => ((tick().timestamp - domain().minTime) / DAY_MS) * pxPerDay());
											return (
												<div
													class={['timeline-tick', { major: tick().major }]}
													style={{ transform: `translate3d(${domainX()}px, 0, 0)` }}
												>
													<div class="timeline-tick-line" />
													<div class="timeline-tick-label">
														<span>{tick().label}</span>
														<Show when={tick().sublabel}>
															<span class="timeline-tick-sub">{tick().sublabel}</span>
														</Show>
													</div>
												</div>
											);
										}}
									</For>
								</div>

								<div class="timeline-posters-layer">
									<For each={visiblePosters()} keyed={(p) => p.id}>
										{(poster) => {
											const isHighlighted = createMemo(() => activeEntry()?.id === poster().id);
											const tierClass = createMemo(() => getTierClass(poster().entry.game.tier ?? ''));

											return (
												<>
													<div
														class={['timeline-stem', tierClass(), { active: isHighlighted() }]}
														style={{
															left: `${poster().domainX}px`,
															top: `${poster().stemTop}px`,
															height: `${poster().stemHeight}px`,
														}}
														aria-hidden="true"
													/>
													<div
														class={['timeline-node', tierClass(), { active: isHighlighted() }]}
														style={{
															left: `${poster().domainX}px`,
															top: `${Math.round(stageHeight() / 2)}px`,
														}}
														aria-hidden="true"
													/>
													<button
														type="button"
														class={[
															'timeline-poster',
															tierClass(),
															{
																'has-caption': poster().showCaption,
																active: isHighlighted(),
															},
														]}
														style={{
															left: `${poster().domainX - poster().width / 2}px`,
															top: `${poster().y}px`,
															width: `${poster().width}px`,
															'z-index': isHighlighted() ? 200 : poster().zIndex,
														}}
														onClick={(e) => handlePosterClick(e, poster().entry)}
														onMouseEnter={() => {
															if (!isMobileViewport() && !isDragging()) setHoveredEntry(poster().entry);
														}}
														onMouseLeave={() => setHoveredEntry((cur) => (cur?.id === poster().id ? null : cur))}
														onFocus={() => {
															if (!isMobileViewport() && !isDragging()) setHoveredEntry(poster().entry);
														}}
														onBlur={() => setHoveredEntry((cur) => (cur?.id === poster().id ? null : cur))}
														aria-label={`${poster().entry.game.title}, completed ${formatShortDate(poster().entry.game.finishedDate)}`}
													>
														<div class="timeline-poster-frame" style={{ height: `${poster().height}px` }}>
															<img
																src={coverSource(poster().entry.game.coverImage)}
																alt=""
																class="timeline-poster-img"
																width={poster().width}
																height={poster().height}
																loading="eager"
																decoding="async"
																draggable={false}
																onError={(e) => handleCoverError(e, poster().entry.game.coverImage)}
															/>
															<Show when={poster().entry.game.tier}>
																<span class={['timeline-poster-tier', tierClass()]}>
																	{poster().width >= 108
																		? getTierDisplayName(poster().entry.game.tier ?? '')
																		: (poster().entry.game.tier ?? '').charAt(0)}
																</span>
															</Show>
														</div>
														<Show when={poster().showCaption}>
															<div class="timeline-poster-caption">
																<span class="timeline-poster-title">{poster().entry.game.title}</span>
																<span class="timeline-poster-date">
																	{formatShortDate(poster().entry.game.finishedDate)}
																</span>
															</div>
														</Show>
													</button>
												</>
											);
										}}
									</For>
								</div>
							</div>

							<Show when={!hasInteracted()}>
								<div class="timeline-hint" aria-hidden="true">
									Drag to pan · Scroll or pinch to zoom · Click a poster for details
								</div>
							</Show>
						</div>

						{/* biome-ignore lint/a11y/useFocusableInteractive: Solid 2.0 uses lowercase tabindex="0" */}
						<div
							ref={setMinimapEl}
							class="timeline-minimap"
							role="slider"
							aria-label="Timeline overview scrubber"
							aria-valuemin={Math.round(domain().minTime)}
							aria-valuemax={Math.round(domain().maxTime)}
							aria-valuenow={Math.round(centerTimeMs())}
							tabindex="0"
							onPointerDown={handleMinimapPointerDown}
							onPointerMove={handleMinimapPointerMove}
							onPointerUp={handleMinimapPointerUp}
							onPointerCancel={handleMinimapPointerUp}
							onKeyDown={handleStageKeyDown}
						>
							<div class="minimap-bars" aria-hidden="true">
								<For each={activityBuckets()}>
									{(value) => (
										<div class="minimap-bar-slot">
											<div
												class="minimap-bar"
												style={{
													height: `${Math.max(8, Math.round(value * 100))}%`,
													opacity: value > 0 ? 0.85 : 0.16,
												}}
											/>
										</div>
									)}
								</For>
							</div>
							<div class="minimap-lens" style={minimapLens()}>
								<button
									type="button"
									class="minimap-handle minimap-handle-left"
									aria-label="Drag to adjust start date"
									onPointerDown={(e) => startMinimapDrag(e, 'resize-left')}
								/>
								<button
									type="button"
									class="minimap-handle minimap-handle-right"
									aria-label="Drag to adjust end date"
									onPointerDown={(e) => startMinimapDrag(e, 'resize-right')}
								/>
							</div>
							<div class="minimap-years" aria-hidden="true">
								<For each={domain().years} keyed={(y) => y.year}>
									{(yearItem) => {
										const leftPct = createMemo(() => {
											const d = domain();
											const span = Math.max(DAY_MS, d.maxTime - d.minTime);
											return ((yearItem().startMs - d.minTime) / span) * 100;
										});
										return (
											<span class="minimap-year-label" style={{ left: `${Math.max(1, Math.min(94, leftPct()))}%` }}>
												{yearItem().year}
											</span>
										);
									}}
								</For>
							</div>
						</div>
					</section>
				</Show>
			</div>
		</div>
	);
}
