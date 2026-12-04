import { Users } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { filtersStore } from '#lib/stores/filters.js';
import './FilterToggle.css';

export interface FilterToggleProps {
	label: string;
	value: string;
	isSelected: boolean;
}

export default function FilterToggle(props: FilterToggleProps): JSX.Element {
	function toggle(): void {
		filtersStore.toggleCoOp(props.value);
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			toggle();
		}
	}

	return (
		<button
			type="button"
			class={['filter-toggle', { selected: props.isSelected }]}
			onClick={toggle}
			onKeyDown={handleKeydown}
			aria-pressed={props.isSelected ? 'true' : 'false'}
			aria-label={`Toggle ${props.label} filter`}
		>
			<Users size={15} class="filter-toggle-icon" />
			<span class="filter-label">{props.label}</span>
		</button>
	);
}
