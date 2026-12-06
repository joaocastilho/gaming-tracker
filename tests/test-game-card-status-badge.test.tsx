import { render, screen } from '@solidjs/testing-library';
import { describe, expect, it } from 'vitest';
import GameCardInfo from '#lib/components/game-card/GameCardInfo.js';
import { createCompletedGame, createTestGame } from './helpers/factories';

describe('GameCardInfo status badge', () => {
	it('shows PLAYING badge for Playing games', () => {
		const game = createTestGame({ status: 'Playing' });
		render(() => <GameCardInfo game={game} />);

		expect(screen.getByText('PLAYING')).toBeTruthy();
		expect(screen.queryByText('PLANNED')).toBeNull();
	});

	it('shows PLANNED badge for Planned games', () => {
		const game = createTestGame({ status: 'Planned' });
		render(() => <GameCardInfo game={game} />);

		expect(screen.getByText('PLANNED')).toBeTruthy();
		expect(screen.queryByText('PLAYING')).toBeNull();
	});

	it('shows score badge for Completed games', () => {
		const game = createCompletedGame();
		const { container } = render(() => <GameCardInfo game={game} />);

		expect(container.querySelector('.score-badge')).toBeTruthy();
		expect(screen.queryByText('PLANNED')).toBeNull();
		expect(screen.queryByText('PLAYING')).toBeNull();
	});

	it('renders mini progress-bar chips matching each rating percentage for Completed games and 0% for Planned', () => {
		const completed = createCompletedGame({
			ratingPresentation: 10,
			ratingStory: 8,
			ratingGameplay: 6,
		});
		const { container } = render(() => <GameCardInfo game={completed} />);

		const presentation = container.querySelector<HTMLElement>('.rating-item[data-tone="presentation"]');
		const story = container.querySelector<HTMLElement>('.rating-item[data-tone="story"]');
		const gameplay = container.querySelector<HTMLElement>('.rating-item[data-tone="gameplay"]');

		expect(presentation?.style.getPropertyValue('--rating-fill')).toBe('100%');
		expect(story?.style.getPropertyValue('--rating-fill')).toBe('80%');
		expect(gameplay?.style.getPropertyValue('--rating-fill')).toBe('60%');
		expect(container.querySelectorAll('.rating-chip-meter-fill')).toHaveLength(3);

		const planned = createTestGame({ status: 'Planned' });
		const plannedRender = render(() => <GameCardInfo game={planned} />);
		const plannedChips = plannedRender.container.querySelectorAll<HTMLElement>('.rating-item');
		expect(plannedChips).toHaveLength(3);
		for (const chip of plannedChips) {
			expect(chip.style.getPropertyValue('--rating-fill')).toBe('0%');
		}
	});

	it('uses distinct semantic icons for Completed (Clock + CalendarCheck2) vs Planned (Hourglass + Calendar)', () => {
		const completedRender = render(() => <GameCardInfo game={createCompletedGame()} />);
		expect(completedRender.container.querySelector('.time-icon-logged')).toBeTruthy();
		expect(completedRender.container.querySelector('.date-icon-completed')).toBeTruthy();

		const plannedRender = render(() => <GameCardInfo game={createTestGame({ status: 'Planned' })} />);
		expect(plannedRender.container.querySelector('.time-icon-estimate')).toBeTruthy();
		expect(plannedRender.container.querySelector('.date-icon-planned')).toBeTruthy();
	});
});
