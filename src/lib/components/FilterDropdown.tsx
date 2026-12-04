import { ChevronDown, Monitor, RotateCcw, Tag, Trophy, Users } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import { filtersStore } from '#lib/stores/filters.js';
import { getCoOpColor, getGenreColor, getPlatformColor, getTierColor } from '#lib/utils/filterOptions.js';
import { getTierDisplayName } from '#lib/utils/tierUtils.js';
import './FilterDropdown.css';

export interface FilterDropdownProps {
	type: 'platforms' | 'genres' | 'tiers' | 'coOp';
	label: string;
	options: string[];
	selectedOptions?: string[];
}

export default function FilterDropdown(props: FilterDropdownProps): JSX.Element {
	const [isOpen, setIsOpen] = createSignal(false);
	const [dropdownEl, setDropdownEl] = createSignal<HTMLDivElement | null>(null);
	const [triggerEl, setTriggerEl] = createSignal<HTMLButtonElement | null>(null);
	const selected = createMemo(() => props.selectedOptions ?? []);

	function getOptionButtons(): HTMLButtonElement[] {
		const el = dropdownEl();
		if (!el) return [];
		return Array.from(el.querySelectorAll<HTMLButtonElement>('[role="option"]'));
	}

	function focusOptionAt(index: number): void {
		const options = getOptionButtons();
		if (options.length === 0) return;
		const wrapped = ((index % options.length) + options.length) % options.length;
		options[wrapped]?.focus();
	}

	createEffect(
		() => ({ open: isOpen(), el: dropdownEl() }),
		({ open, el }) => {
			if (!open) return;
			const handleClickOutside = (event: MouseEvent) => {
				if (!(event.target instanceof Node)) return;
				if (el && !el.contains(event.target)) {
					setIsOpen(false);
				}
			};
			document.addEventListener('click', handleClickOutside);
			return () => document.removeEventListener('click', handleClickOutside);
		}
	);

	function toggleOption(option: string): void {
		if (props.type === 'platforms') filtersStore.togglePlatform(option);
		else if (props.type === 'genres') filtersStore.toggleGenre(option);
		else if (props.type === 'tiers') filtersStore.toggleTier(option);
		else if (props.type === 'coOp') filtersStore.toggleCoOp(option);
	}

	function selectAll(): void {
		selected().forEach((option) => {
			if (props.type === 'platforms') filtersStore.removePlatform(option);
			else if (props.type === 'genres') filtersStore.removeGenre(option);
			else if (props.type === 'tiers') filtersStore.removeTier(option);
			else if (props.type === 'coOp') filtersStore.removeCoOp(option);
		});
	}

	function getOptionColor(option: string): string {
		if (props.type === 'platforms') return getPlatformColor(option);
		if (props.type === 'genres') return getGenreColor(option);
		if (props.type === 'tiers') return getTierColor(option);
		if (props.type === 'coOp') return getCoOpColor(option);
		return 'platform-pc-badge';
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			setIsOpen(false);
			event.preventDefault();
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			setIsOpen((o) => !o);
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const targetIndex = event.key === 'ArrowDown' ? 0 : -1;
			if (!isOpen()) {
				setIsOpen(true);
				queueMicrotask(() => focusOptionAt(targetIndex));
			} else {
				focusOptionAt(targetIndex);
			}
		}
	}

	function handleListboxKeydown(event: KeyboardEvent): void {
		const options = getOptionButtons();
		if (event.key === 'Escape') {
			event.preventDefault();
			setIsOpen(false);
			triggerEl()?.focus();
			return;
		}
		if (options.length === 0) return;
		const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
		if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
			event.preventDefault();
			focusOptionAt(currentIndex + 1);
		} else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
			event.preventDefault();
			focusOptionAt(currentIndex <= 0 ? options.length - 1 : currentIndex - 1);
		} else if (event.key === 'Home') {
			event.preventDefault();
			focusOptionAt(0);
		} else if (event.key === 'End') {
			event.preventDefault();
			focusOptionAt(options.length - 1);
		}
	}

	return (
		<div class="filter-dropdown" ref={setDropdownEl}>
			<button
				ref={setTriggerEl}
				type="button"
				class={['filter-button', { selected: selected().length > 0, open: isOpen() }]}
				onClick={() => setIsOpen((o) => !o)}
				onKeyDown={handleKeydown}
				aria-expanded={isOpen() ? 'true' : 'false'}
				aria-haspopup="listbox"
				aria-label={`Filter by ${props.label.toLowerCase()}`}
			>
				<Switch>
					<Match when={props.type === 'platforms'}>
						<Monitor size={15} class="filter-trigger-icon" />
					</Match>
					<Match when={props.type === 'genres'}>
						<Tag size={15} class="filter-trigger-icon" />
					</Match>
					<Match when={props.type === 'tiers'}>
						<Trophy size={15} class="filter-trigger-icon" />
					</Match>
					<Match when={props.type === 'coOp'}>
						<Users size={15} class="filter-trigger-icon" />
					</Match>
				</Switch>
				<span class="filter-label">{props.label}</span>
				<Show when={selected().length > 0}>
					<span class="selected-count">{selected().length}</span>
				</Show>
				<ChevronDown size={14} class={isOpen() ? 'dropdown-arrow rotated' : 'dropdown-arrow'} />
			</button>

			<Show when={isOpen()}>
				<div
					class="filter-options-dropdown"
					role="listbox"
					aria-label={props.label.toLowerCase()}
					onKeyDown={handleListboxKeydown}
				>
					<div class="filter-options-section">
						<div class="filter-options-grid">
							<For each={props.options}>
								{(option) => (
									<button
										type="button"
										role="option"
										aria-selected={selected().includes(option) ? 'true' : 'false'}
										class={[
											'badge filter-option-item',
											getOptionColor(option),
											{ selected: selected().includes(option) },
										]}
										onClick={() => toggleOption(option)}
									>
										{props.type === 'tiers' ? getTierDisplayName(option) : option}
									</button>
								)}
							</For>
						</div>

						<Show when={selected().length > 0}>
							<div class="filter-actions">
								<button
									type="button"
									class="clear-dropdown-btn"
									onClick={(event) => {
										event.stopPropagation();
										selectAll();
									}}
									aria-label="Clear all filters"
									title="Clear all"
								>
									<RotateCcw size={13} />
									<span>Clear selection</span>
								</button>
							</div>
						</Show>

						<Show when={props.options.length === 0}>
							<div class="empty-state py-2 text-center">
								<span class="text-sm">No {props.label.toLowerCase()} available</span>
							</div>
						</Show>
					</div>
				</div>
			</Show>
		</div>
	);
}
