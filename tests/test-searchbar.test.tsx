import { fireEvent, render, screen } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MobileSearch from '#lib/components/layout/MobileSearch.js';
import SearchBar from '#lib/components/SearchBar.js';

const mocks = vi.hoisted(() => ({
	searchTerm: '',
	pathname: '/stats',
	goto: vi.fn(),
}));

vi.mock('#lib/utils/routerBridge.js', () => ({
	getCurrentPathname: () => mocks.pathname,
	getCurrentPageState: () => ({}),
	goto: (...args: unknown[]) => mocks.goto(...args),
}));

vi.mock('#lib/stores/filters.js', () => ({
	filtersStore: {
		get searchTerm() {
			return mocks.searchTerm;
		},
		get searchQuery() {
			return mocks.searchTerm;
		},
		set searchQuery(val: string) {
			mocks.searchTerm = val;
		},
		setSearchTerm: vi.fn((val: string) => {
			mocks.searchTerm = val;
		}),
		writeSearchToURL: vi.fn(),
		subscribe: vi.fn((cb: (value: unknown) => void) => {
			cb({ searchTerm: mocks.searchTerm });
			return () => {};
		}),
	},
}));

vi.mock('#lib/stores/searchClearCoordinator.js', () => ({
	markSearchCleared: vi.fn(),
	lastManualClearTime: 0,
}));

vi.mock('#lib/utils/env.js', () => ({
	browser: true,
	dev: false,
}));

describe('SearchBar Component', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.clearAllMocks();
		mocks.searchTerm = '';
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe('Rendering', () => {
		it('renders search input with placeholder', () => {
			render(() => <SearchBar />);
			const input = screen.getByPlaceholderText('Search games...');
			expect(input).toBeInTheDocument();
		});

		it('renders search icon', () => {
			const { container } = render(() => <SearchBar />);
			expect(container.querySelector('.search-icon svg')).toBeInTheDocument();
		});

		it('has correct aria-label for accessibility', () => {
			render(() => <SearchBar />);
			const input = screen.getByLabelText('Search games');
			expect(input).toBeInTheDocument();
		});
	});

	describe('Clear Button', () => {
		it('shows clear button when searchTerm is not empty', () => {
			mocks.searchTerm = 'test';
			render(() => <SearchBar />);
			const clearButton = screen.getByLabelText('Clear search');
			expect(clearButton).toBeInTheDocument();
		});

		it('hides clear button when searchTerm is empty', () => {
			mocks.searchTerm = '';
			render(() => <SearchBar />);
			const clearButton = screen.queryByLabelText('Clear search');
			expect(clearButton).not.toBeInTheDocument();
		});
	});

	describe('Input Behavior', () => {
		it('has autocomplete disabled', () => {
			render(() => <SearchBar />);
			const input = screen.getByLabelText('Search games') as HTMLInputElement;
			expect(input.autocomplete).toBe('off');
		});

		it('has spellcheck disabled', () => {
			render(() => <SearchBar />);
			const input = screen.getByLabelText('Search games') as HTMLInputElement;
			expect(input.getAttribute('spellcheck')).toBe('false');
		});

		it('does not navigate on Enter while IME composition is active in SearchBar', () => {
			mocks.searchTerm = 'ゼルダ';
			mocks.pathname = '/stats';
			render(() => <SearchBar />);
			flush();

			const input = screen.getByLabelText('Search games');
			fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
			fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
			expect(mocks.goto).not.toHaveBeenCalled();

			fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
			expect(mocks.goto).toHaveBeenCalledWith(`/library?s=${encodeURIComponent('ゼルダ')}`);
		});

		it('does not navigate on Enter while IME composition is active in MobileSearch', () => {
			mocks.searchTerm = 'ゼルダ';
			mocks.pathname = '/';
			render(() => <MobileSearch isOpen={true} onClose={vi.fn()} />);
			flush();

			const input = screen.getByLabelText('Search games');
			fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
			fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
			expect(mocks.goto).not.toHaveBeenCalled();

			fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
			expect(mocks.goto).toHaveBeenCalledWith(`/library?s=${encodeURIComponent('ゼルダ')}`);
		});
	});
});
