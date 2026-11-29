import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { windowSize } from '#lib/stores/window.js';
import TimelineView from '#lib/views/TimelineView.js';
import { createCompletedGame, createTestGame } from './helpers/factories.js';

describe('TimelineView', () => {
	const sampleGames = [
		createCompletedGame({
			id: 'elden-ring',
			title: 'Elden Ring',
			finishedDate: '12/03/2023',
			tier: 'S - Masterpiece',
			score: 20,
		}),
		createCompletedGame({
			id: 'hades',
			title: 'Hades',
			finishedDate: '20/08/2024',
			tier: 'A - Amazing',
			score: 18,
		}),
		createCompletedGame({
			id: 'balatro',
			title: 'Balatro',
			finishedDate: '10/01/2025',
			tier: 'S - Masterpiece',
			score: 19,
		}),
		createTestGame({
			id: 'planned-game',
			title: 'Planned Title',
			status: 'Planned',
			finishedDate: null,
		}),
	];

	beforeEach(() => {
		vi.restoreAllMocks();
		windowSize.width = 1280;
		windowSize.height = 800;
		document.body.classList.remove('no-scroll');
	});

	afterEach(() => {
		cleanup();
		document.body.classList.remove('no-scroll');
		windowSize.width = 1024;
		windowSize.height = 768;
	});

	it('renders current zoomed year range, game count, zoom controls, minimap handles, and fullscreen button', () => {
		render(() => <TimelineView games={sampleGames} />);
		flush();

		expect(screen.getByText('2024 to 2025')).toBeInTheDocument();
		expect(screen.getByText('2 games')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Drag to adjust start date' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Drag to adjust end date' })).toBeInTheDocument();
	});

	it('filters posters by tier pill and updates the count', async () => {
		render(() => <TimelineView games={sampleGames} />);
		flush();

		expect(screen.getByText('2 games')).toBeInTheDocument();

		const sTierBtn = screen.getByRole('button', { name: 'S' });
		await fireEvent.click(sTierBtn);
		flush();

		expect(sTierBtn.getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByText('1 game')).toBeInTheDocument();

		await fireEvent.click(sTierBtn);
		flush();
		expect(screen.getByText('2 games')).toBeInTheDocument();
	});

	it('opens modal with chronological game context when a poster is clicked', async () => {
		const onOpenModal = vi.fn();

		render(() => <TimelineView games={sampleGames} onOpenModal={onOpenModal} />);
		flush();

		await fireEvent.click(screen.getByRole('button', { name: 'Fit entire timeline' }));
		flush();

		const balatroPoster = screen.getByRole('button', { name: /Balatro/i });
		await fireEvent.click(balatroPoster);
		flush();

		expect(onOpenModal).toHaveBeenCalledTimes(1);
		expect(onOpenModal.mock.calls[0]?.[0]?.id).toBe('balatro');
		const passedGames = onOpenModal.mock.calls[0]?.[1];
		expect(Array.isArray(passedGames) ? passedGames.map((g) => g.id) : []).toEqual(['elden-ring', 'hades', 'balatro']);
	});

	it('on mobile, first tap highlights the poster and shows info; second tap opens the detail modal', async () => {
		windowSize.width = 390;
		windowSize.height = 844;
		const onOpenModal = vi.fn();

		render(() => <TimelineView games={sampleGames} onOpenModal={onOpenModal} />);
		flush();

		const balatroPoster = screen.getByRole('button', { name: /Balatro/i });

		// First tap: highlight and show info in inspector, do NOT open modal yet
		await fireEvent.click(balatroPoster);
		flush();

		expect(balatroPoster.classList.contains('active')).toBe(true);
		expect(screen.getByText('Balatro')).toBeInTheDocument();
		expect(onOpenModal).not.toHaveBeenCalled();

		// Second tap on same highlighted poster: open detail modal
		await fireEvent.click(balatroPoster);
		flush();

		expect(onOpenModal).toHaveBeenCalledTimes(1);
		expect(onOpenModal.mock.calls[0]?.[0]?.id).toBe('balatro');
	});

	it('toggles fullscreen mode, locks body scroll, and exits on Escape', async () => {
		const { container } = render(() => <TimelineView games={sampleGames} />);
		flush();

		const root = container.querySelector('.timeline-view');
		expect(root?.classList.contains('is-fullscreen')).toBe(false);

		await fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
		flush();

		expect(root?.classList.contains('is-fullscreen')).toBe(true);
		expect(root?.classList.contains('is-rotated')).toBe(false);
		expect(document.body.classList.contains('no-scroll')).toBe(true);
		expect(screen.getByRole('button', { name: 'Exit fullscreen' })).toBeInTheDocument();

		fireEvent.keyDown(window, { key: 'Escape' });
		flush();

		expect(root?.classList.contains('is-fullscreen')).toBe(false);
		expect(document.body.classList.contains('no-scroll')).toBe(false);
	});

	it('rotates fullscreen horizontally on portrait mobile viewports', async () => {
		windowSize.width = 390;
		windowSize.height = 844;

		const { container } = render(() => <TimelineView games={sampleGames} />);
		flush();

		const root = container.querySelector('.timeline-view');
		await fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
		flush();

		expect(root?.classList.contains('is-fullscreen')).toBe(true);
		expect(root?.classList.contains('is-rotated')).toBe(true);

		// Rotating phone physically to landscape disables CSS rotation
		windowSize.width = 844;
		windowSize.height = 390;
		flush();
		expect(root?.classList.contains('is-rotated')).toBe(false);
	});

	it('supports two-finger pinch-to-zoom on the timeline stage', () => {
		const { container } = render(() => <TimelineView games={sampleGames} />);
		flush();

		const stage = container.querySelector('.timeline-stage') as HTMLElement;
		const lensBefore = container.querySelector('.minimap-lens') as HTMLElement;
		const widthBefore = Number.parseFloat(lensBefore.style.width);

		fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 250 });
		fireEvent.pointerDown(stage, { pointerId: 2, pointerType: 'touch', clientX: 400, clientY: 250 });
		// Pinch outward (spread fingers apart to zoom in)
		fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 250 });
		fireEvent.pointerMove(stage, { pointerId: 2, pointerType: 'touch', clientX: 500, clientY: 250 });
		fireEvent.pointerUp(stage, { pointerId: 2, pointerType: 'touch', clientX: 500, clientY: 250 });
		fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 250 });
		flush();

		const widthAfter = Number.parseFloat(lensBefore.style.width);
		// Zooming in narrows the visible viewport lens on the minimap
		expect(widthAfter).toBeLessThan(widthBefore);
	});

	it('shows an empty state when no completed games have dates', () => {
		render(() => (
			<TimelineView
				games={[createTestGame({ id: 'p1', title: 'Only Planned', status: 'Planned', finishedDate: null })]}
			/>
		));
		flush();

		expect(screen.getByText('No completed games with dates yet')).toBeInTheDocument();
	});

	it('does not jump on the first pointer move after the stage resizes wider than the default width', () => {
		const resizeCallbacks: ResizeObserverCallback[] = [];
		const originalRO = globalThis.ResizeObserver;
		class MockResizeObserver {
			constructor(cb: ResizeObserverCallback) {
				resizeCallbacks.push(cb);
			}
			observe(): void {}
			unobserve(): void {}
			disconnect(): void {}
		}
		globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

		try {
			const { container } = render(() => <TimelineView games={sampleGames} />);
			flush();

			const stage = container.querySelector('.timeline-stage') as HTMLElement;
			const world = container.querySelector('.timeline-world') as HTMLElement;

			// Simulate ResizeObserver reporting real wider stage width (1222px vs 1024px default)
			for (const cb of resizeCallbacks) {
				cb([{ contentRect: { width: 1222, height: 512 } } as ResizeObserverEntry], {} as ResizeObserver);
			}
			flush();

			const parseTranslateX = (transform: string): number => {
				const match = transform.match(/translate3d\(([-\d.]+)px/);
				return match ? Number.parseFloat(match[1]) : Number.NaN;
			};

			const beforeX = parseTranslateX(world.style.transform);

			fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 400, clientY: 250 });
			fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 410, clientY: 250 });
			flush();

			const afterX = parseTranslateX(world.style.transform);
			expect(afterX - beforeX).toBeCloseTo(10, 1);

			fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 410, clientY: 250 });
		} finally {
			globalThis.ResizeObserver = originalRO;
		}
	});

	it('clears and suppresses poster hover state while actively dragging the stage', () => {
		const { container } = render(() => <TimelineView games={sampleGames} />);
		flush();

		const stage = container.querySelector('.timeline-stage') as HTMLElement;
		const balatroPoster = screen.getByRole('button', { name: /Balatro/i });

		fireEvent.mouseEnter(balatroPoster);
		flush();
		expect(balatroPoster.classList.contains('active')).toBe(true);

		fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 400, clientY: 250 });
		fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 430, clientY: 250 });
		flush();

		expect(stage.classList.contains('panning')).toBe(true);
		expect(balatroPoster.classList.contains('active')).toBe(false);

		// Hovering another poster mid-drag should not activate it
		const hadesPoster = screen.getByRole('button', { name: /Hades/i });
		fireEvent.mouseEnter(hadesPoster);
		flush();
		expect(hadesPoster.classList.contains('active')).toBe(false);

		fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 430, clientY: 250 });
		flush();
		expect(stage.classList.contains('panning')).toBe(false);
	});
});
