import {
	AArrowDown,
	ArrowDown,
	ArrowUp,
	Award,
	Calendar,
	Clock,
	Gamepad2,
	NotebookPen,
	Presentation,
	Timer,
} from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createMemo, Show } from 'solid-js';
import { appStore } from '#lib/stores/app.js';
import { filtersStore, type SortKey } from '#lib/stores/filters.js';
import './RatingsSort.css';

export default function RatingsSort(): JSX.Element {
	const sortOption = createMemo(() => filtersStore.state?.sortOption ?? null);
	const currentTab = createMemo(() => appStore.activeTab);
	const activeKey = createMemo(
		() => sortOption()?.key ?? (currentTab() === 'completed' ? 'finishedDate' : 'alphabetical')
	);
	const activeDirection = createMemo(() => sortOption()?.direction ?? (currentTab() === 'completed' ? 'desc' : 'asc'));

	function handleSort(key: SortKey): void {
		if (activeKey() === key) {
			const newDirection = activeDirection() === 'asc' ? 'desc' : 'asc';
			filtersStore.setSort({ key, direction: newDirection });
		} else {
			const direction = key === 'alphabetical' ? 'asc' : 'desc';
			filtersStore.setSort({ key, direction });
		}
	}

	return (
		<fieldset class="ratings-sort" aria-label="Sort games">
			<button
				type="button"
				class={['sort-button', { active: activeKey() === 'alphabetical' }]}
				onClick={() => handleSort('alphabetical')}
				aria-pressed={activeKey() === 'alphabetical' ? 'true' : 'false'}
				aria-label="Sort Alphabetically"
			>
				<AArrowDown size={14} class="sort-icon" aria-hidden="true" />
				<span class="sort-field-label">Alphabetical</span>
				<Show when={activeKey() === 'alphabetical'}>
					<Show when={activeDirection() === 'asc'} fallback={<ArrowUp size={13} class="sort-direction-icon" />}>
						<ArrowDown size={13} class="sort-direction-icon" />
					</Show>
				</Show>
			</button>

			<Show when={currentTab() !== 'planned'}>
				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'presentation' }]}
					onClick={() => handleSort('presentation')}
					aria-pressed={activeKey() === 'presentation' ? 'true' : 'false'}
					aria-label="Sort by Presentation"
				>
					<Presentation size={14} class="sort-icon" aria-hidden="true" />
					<span class="sort-field-label">Presentation</span>
					<Show when={activeKey() === 'presentation'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>

				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'story' }]}
					onClick={() => handleSort('story')}
					aria-pressed={activeKey() === 'story' ? 'true' : 'false'}
					aria-label="Sort by Story"
				>
					<NotebookPen size={14} class="sort-icon" aria-hidden="true" />
					<span class="sort-field-label">Story</span>
					<Show when={activeKey() === 'story'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>

				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'gameplay' }]}
					onClick={() => handleSort('gameplay')}
					aria-pressed={activeKey() === 'gameplay' ? 'true' : 'false'}
					aria-label="Sort by Gameplay"
				>
					<Gamepad2 size={14} class="sort-icon" aria-hidden="true" />
					<span class="sort-field-label">Gameplay</span>
					<Show when={activeKey() === 'gameplay'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>

				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'score' }]}
					onClick={() => handleSort('score')}
					aria-pressed={activeKey() === 'score' ? 'true' : 'false'}
					aria-label="Sort by Score"
				>
					<Award size={14} class="sort-icon" aria-hidden="true" />
					<span class="sort-field-label">Score</span>
					<Show when={activeKey() === 'score'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>

				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'finishedDate' }]}
					onClick={() => handleSort('finishedDate')}
					aria-pressed={activeKey() === 'finishedDate' ? 'true' : 'false'}
					aria-label="Sort by Finishing Date"
				>
					<Calendar size={14} class="sort-icon" aria-hidden="true" />
					<span class="sort-field-label">Finished date</span>
					<Show when={activeKey() === 'finishedDate'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>
			</Show>

			<Show when={currentTab() === 'completed' || currentTab() === 'planned'}>
				<button
					type="button"
					class={['sort-button', { active: activeKey() === 'playtime' }]}
					onClick={() => handleSort('playtime')}
					aria-pressed={activeKey() === 'playtime' ? 'true' : 'false'}
					aria-label={`Sort by ${currentTab() === 'completed' ? 'Hours Played' : 'Time to Beat'}`}
				>
					<Show
						when={currentTab() === 'completed'}
						fallback={
							<>
								<Timer size={14} class="sort-icon" aria-hidden="true" />
								<span class="sort-field-label">Time to beat</span>
							</>
						}
					>
						<Clock size={14} class="sort-icon" aria-hidden="true" />
						<span class="sort-field-label">Hours played</span>
					</Show>
					<Show when={activeKey() === 'playtime'}>
						<Show when={activeDirection() === 'asc'} fallback={<ArrowDown size={13} class="sort-direction-icon" />}>
							<ArrowUp size={13} class="sort-direction-icon" />
						</Show>
					</Show>
				</button>
			</Show>
		</fieldset>
	);
}
