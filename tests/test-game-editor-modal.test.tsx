import { fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GameEditorModal from '#lib/components/GameEditorModal.js';
import type { Game } from '#lib/types/game.js';

const mocks = vi.hoisted(() => ({
	isEditorMode: true,
	addPendingGame: vi.fn(),
	editPendingGame: vi.fn(),
	saveLocally: vi.fn().mockResolvedValue(true),
	games: [] as Game[],
}));

vi.mock('#lib/stores/editor.js', () => ({
	editorStore: {
		get editorMode() {
			return mocks.isEditorMode;
		},
		addPendingGame: mocks.addPendingGame,
		editPendingGame: mocks.editPendingGame,
		saveLocally: mocks.saveLocally,
		saveError: null,
	},
}));

vi.mock('#lib/stores/games.js', () => ({
	gamesStore: {
		get games() {
			return mocks.games;
		},
		addGame: vi.fn(),
		updateGame: vi.fn(),
	},
}));

vi.mock('#lib/utils/env.js', () => ({
	dev: true,
	browser: true,
}));

describe('GameEditorModal Component', () => {
	const mockGame: Game = {
		id: 'test-game',
		title: 'Test Game',
		mainTitle: 'Test Game',
		subtitle: null,
		platform: 'PC',
		genre: 'RPG',
		year: 2023,
		coOp: 'No',
		status: 'Completed',
		coverImage: 'covers/test.webp',
		playtime: '50h 0m',
		finishedDate: '2023-06-15',
		ratingPresentation: 9,
		ratingStory: 8,
		ratingGameplay: 9,
		score: 9,
		tier: 'A - Amazing',
	};

	const mockAllGames: Game[] = [mockGame];
	const mockOnClose = vi.fn();

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.isEditorMode = true;
		mocks.saveLocally.mockResolvedValue(true);
		mocks.games = [mockGame];
	});

	describe('Modal Rendering', () => {
		it('renders Add Game title in create mode', () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			expect(screen.getByText('Add Game')).toBeInTheDocument();
		});

		it('renders Edit Game title in edit mode', () => {
			render(() => (
				<GameEditorModal mode="edit" initialGame={mockGame} allGames={mockAllGames} onClose={mockOnClose} />
			));

			expect(screen.getByText('Edit Game')).toBeInTheDocument();
		});
	});

	describe('Form Fields', () => {
		it('populates form with initial game data in edit mode', () => {
			render(() => (
				<GameEditorModal mode="edit" initialGame={mockGame} allGames={mockAllGames} onClose={mockOnClose} />
			));

			const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement;
			expect(titleInput.value).toBe('Test Game');
		});

		it('starts with empty form in create mode', () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement;
			expect(titleInput.value).toBe('');
		});
	});

	describe('Game Status Handling', () => {
		it('has Playing option in status dropdown', () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			const statusSelect = screen.getByLabelText(/status/i) as HTMLSelectElement;
			const playingOption = [...statusSelect.options].find((o) => o.value === 'Playing');
			expect(playingOption).toBeTruthy();
		});

		it('hides rating fields when Playing status is selected', async () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			const statusSelect = screen.getByLabelText(/status/i) as HTMLSelectElement;

			await fireEvent.change(statusSelect, { target: { value: 'Completed' } });
			flush();
			expect(screen.queryByText(/presentation/i)).toBeTruthy();
			expect(screen.getByText('10')).toBeInTheDocument();

			await fireEvent.change(statusSelect, { target: { value: 'Playing' } });
			flush();
			expect(screen.queryByText(/presentation/i)).toBeNull();
		});

		it('keeps playtime label as Time to Beat for Playing status', () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			const statusSelect = screen.getByLabelText(/status/i) as HTMLSelectElement;

			fireEvent.change(statusSelect, { target: { value: 'Playing' } });
			flush();
			expect(screen.getByText(/time to beat/i)).toBeTruthy();
		});
	});

	describe('Close Behavior', () => {
		it('calls onClose when Escape key is pressed', async () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));

			await fireEvent.keyDown(window, { key: 'Escape' });
			flush();
			expect(mockOnClose).toHaveBeenCalled();
		});
	});

	describe('Unique Game ID Generation', () => {
		it('appends release year when a new game title collides with an existing game ID', async () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));
			flush();

			const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement;
			const yearInput = screen.getByLabelText(/year/i) as HTMLInputElement;

			await fireEvent.input(yearInput, { target: { value: '2018' } });
			await fireEvent.input(titleInput, { target: { value: 'Test Game' } });
			flush();

			expect(screen.getByText('test-game-2018')).toBeInTheDocument();
		});

		it('falls back to numeric suffix when both base and year IDs already exist', async () => {
			const existingWithYear: Game = { ...mockGame, id: 'test-game-2018' };
			render(() => (
				<GameEditorModal
					mode="create"
					initialGame={undefined}
					allGames={[mockGame, existingWithYear]}
					onClose={mockOnClose}
				/>
			));
			flush();

			const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement;
			const yearInput = screen.getByLabelText(/year/i) as HTMLInputElement;

			await fireEvent.input(yearInput, { target: { value: '2018' } });
			await fireEvent.input(titleInput, { target: { value: 'Test Game' } });
			flush();

			expect(screen.getByText('test-game-2')).toBeInTheDocument();
		});
	});

	describe('Saving Date, Playtime, and Order Edits', () => {
		it('saves the latest finishedDate when editing from 30 Dec to 31 Dec across intermediate input', async () => {
			const gameOnDec30: Game = {
				...mockGame,
				id: 'bioshock-infinite-burial-at-sea',
				finishedDate: '2026-12-30T00:00:00.000Z',
				score: 17,
			};
			mocks.games = [gameOnDec30];

			render(() => (
				<GameEditorModal mode="edit" initialGame={gameOnDec30} allGames={[gameOnDec30]} onClose={mockOnClose} />
			));
			flush();

			const dateInput = screen.getByLabelText(/finished date/i) as HTMLInputElement;
			await fireEvent.input(dateInput, { target: { value: '2026-12-03' } });
			flush();
			await fireEvent.input(dateInput, { target: { value: '2026-12-31' } });
			flush();

			await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
			flush();

			expect(mocks.editPendingGame).toHaveBeenCalledTimes(1);
			const savedGame = mocks.editPendingGame.mock.calls[0]?.[1] as Game;
			expect(savedGame.finishedDate).toBe('2026-12-31T00:00:00.000Z');
		});

		it('saves finishedDate on a single date input change without requiring a second event', async () => {
			const gameOnDec03: Game = {
				...mockGame,
				id: 'bioshock-infinite-burial-at-sea',
				finishedDate: '2026-12-03T00:00:00.000Z',
				score: 17,
			};
			mocks.games = [gameOnDec03];

			render(() => (
				<GameEditorModal mode="edit" initialGame={gameOnDec03} allGames={[gameOnDec03]} onClose={mockOnClose} />
			));
			flush();

			const dateInput = screen.getByLabelText(/finished date/i) as HTMLInputElement;
			await fireEvent.input(dateInput, { target: { value: '2026-12-31' } });
			flush();

			await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
			flush();

			expect(mocks.editPendingGame).toHaveBeenCalledTimes(1);
			const savedGame = mocks.editPendingGame.mock.calls[0]?.[1] as Game;
			expect(savedGame.finishedDate).toBe('2026-12-31T00:00:00.000Z');
		});

		it('saves updated hours, minutes, and completion order on single input events', async () => {
			const completedGame: Game = {
				...mockGame,
				finishedDate: '2026-12-30T00:00:00.000Z',
				playtime: '5h 3m',
				score: 17,
				completionOrder: null,
			};
			mocks.games = [completedGame];

			render(() => (
				<GameEditorModal mode="edit" initialGame={completedGame} allGames={[completedGame]} onClose={mockOnClose} />
			));
			flush();

			const hoursInput = screen.getByLabelText(/hours played \(hours\)/i) as HTMLInputElement;
			const minutesInput = screen.getByLabelText(/hours played \(minutes\)/i) as HTMLInputElement;
			const orderInput = screen.getByLabelText(/^order$/i) as HTMLInputElement;

			await fireEvent.input(hoursInput, { target: { value: '7' } });
			flush();
			await fireEvent.input(minutesInput, { target: { value: '50' } });
			flush();
			await fireEvent.input(orderInput, { target: { value: '2' } });
			flush();

			await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
			flush();

			expect(mocks.editPendingGame).toHaveBeenCalledTimes(1);
			const savedGame = mocks.editPendingGame.mock.calls[0]?.[1] as Game;
			expect(savedGame.playtime).toBe('7h 50m');
			expect(savedGame.completionOrder).toBe(2);
		});

		it('does not write input.value back to #finishedDate on user input (preserves Chromium segment typing buffer)', async () => {
			const gameOnDec30: Game = {
				...mockGame,
				id: 'bioshock-infinite-burial-at-sea',
				finishedDate: '2026-12-30T00:00:00.000Z',
				score: 17,
			};
			mocks.games = [gameOnDec30];

			render(() => (
				<GameEditorModal mode="edit" initialGame={gameOnDec30} allGames={[gameOnDec30]} onClose={mockOnClose} />
			));
			flush();

			const dateInput = screen.getByLabelText(/finished date/i) as HTMLInputElement;
			expect(dateInput.value).toBe('2026-12-30');

			const nativeDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
			expect(nativeDescriptor?.set).toBeDefined();

			// Simulate browser updating the DOM value before firing the input event,
			// then spy on any subsequent programmatic writes to `input.value`.
			nativeDescriptor?.set?.call(dateInput, '2026-12-03');
			const valueSetSpy = vi.fn();
			Object.defineProperty(dateInput, 'value', {
				configurable: true,
				get() {
					return nativeDescriptor?.get?.call(this) as string;
				},
				set(next: string) {
					valueSetSpy(next);
					nativeDescriptor?.set?.call(this, next);
				},
			});

			await fireEvent.input(dateInput);
			flush();

			expect(valueSetSpy).not.toHaveBeenCalled();
		});

		it('populates #finishedDate when switching status from Planned to Completed', async () => {
			render(() => (
				<GameEditorModal mode="create" initialGame={undefined} allGames={mockAllGames} onClose={mockOnClose} />
			));
			flush();

			const statusSelect = screen.getByLabelText(/status/i) as HTMLSelectElement;
			await fireEvent.change(statusSelect, { target: { value: 'Completed' } });
			flush();

			const dateInput = screen.getByLabelText(/finished date/i) as HTMLInputElement;
			expect(dateInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		});

		it('renders Co-op and DLC as accessible labeled checkboxes and toggles them on click', async () => {
			render(() => <GameEditorModal mode="edit" initialGame={mockGame} allGames={[mockGame]} onClose={mockOnClose} />);
			flush();

			const coopCheckbox = screen.getByRole('checkbox', { name: /co-op/i }) as HTMLInputElement;
			const dlcCheckbox = screen.getByRole('checkbox', { name: /dlc/i }) as HTMLInputElement;

			expect(coopCheckbox.checked).toBe(false);
			expect(dlcCheckbox.checked).toBe(false);

			await fireEvent.click(coopCheckbox);
			await fireEvent.click(dlcCheckbox);
			flush();

			expect(coopCheckbox.checked).toBe(true);
			expect(dlcCheckbox.checked).toBe(true);
		});

		it('fails validation when Year is cleared instead of saving the stale year', async () => {
			const completedGame: Game = {
				...mockGame,
				finishedDate: '2026-12-30T00:00:00.000Z',
				score: 17,
			};
			mocks.games = [completedGame];

			render(() => (
				<GameEditorModal mode="edit" initialGame={completedGame} allGames={[completedGame]} onClose={mockOnClose} />
			));
			flush();

			const yearInput = screen.getByLabelText(/year/i) as HTMLInputElement;
			await fireEvent.input(yearInput, { target: { value: '' } });
			flush();

			await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
			flush();

			expect(mocks.editPendingGame).not.toHaveBeenCalled();
			expect(screen.getByRole('alert')).toHaveTextContent(/year is required/i);
		});
	});
});
