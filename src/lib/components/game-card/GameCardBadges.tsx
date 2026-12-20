import { Users } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { filtersStore } from '#lib/stores/filters.js';
import type { Game } from '#lib/types/game.js';
import { getGenreClasses, getPlatformClasses } from '#lib/utils/colorConstants.js';
import './GameCardBadges.css';

export interface GameCardBadgesProps {
	game: Game;
}

function isValidKeyboardAction(event: KeyboardEvent): boolean {
	return event.key === 'Enter' || event.key === ' ';
}

export default function GameCardBadges(props: GameCardBadgesProps): JSX.Element {
	function handlePlatformClick(event: MouseEvent | KeyboardEvent): void {
		event.stopPropagation();
		if (event instanceof KeyboardEvent) {
			if (!isValidKeyboardAction(event)) return;
			event.preventDefault();
		}
		filtersStore.togglePlatform(props.game.platform);
	}

	function handleGenreClick(event: MouseEvent | KeyboardEvent): void {
		event.stopPropagation();
		if (event instanceof KeyboardEvent) {
			if (!isValidKeyboardAction(event)) return;
			event.preventDefault();
		}
		filtersStore.toggleGenre(props.game.genre);
	}

	function handleCoOpClick(event: MouseEvent | KeyboardEvent): void {
		event.stopPropagation();
		if (event instanceof KeyboardEvent) {
			if (!isValidKeyboardAction(event)) return;
			event.preventDefault();
		}
		filtersStore.toggleCoOp('Yes');
	}

	function handleDlcClick(event: MouseEvent | KeyboardEvent): void {
		event.stopPropagation();
		if (event instanceof KeyboardEvent) {
			if (!isValidKeyboardAction(event)) return;
			event.preventDefault();
		}
		filtersStore.toggleDlc('Yes');
	}

	return (
		<div class="metadata-row">
			<div class="badges-left">
				<button
					type="button"
					class={['badge platform-badge', getPlatformClasses(props.game.platform)]}
					onClick={handlePlatformClick}
					onKeyDown={handlePlatformClick}
					aria-label={`Filter by ${props.game.platform}`}
					title={`Platform: ${props.game.platform}`}
				>
					{props.game.platform}
				</button>
				<button
					type="button"
					class={['badge genre-badge', getGenreClasses(props.game.genre)]}
					onClick={handleGenreClick}
					onKeyDown={handleGenreClick}
					aria-label={`Filter by ${props.game.genre}`}
					title={`Genre: ${props.game.genre}`}
				>
					{props.game.genre}
				</button>
			</div>
			<div class="badges-right">
				<Show when={props.game.dlc === 'Yes' || props.game.coOp === 'Yes'}>
					<div class="flag-badges">
						<Show when={props.game.dlc === 'Yes'}>
							<button
								type="button"
								class="dlc-badge"
								onClick={handleDlcClick}
								onKeyDown={handleDlcClick}
								aria-label="Filter by DLC"
								title="DLC"
							>
								DLC
							</button>
						</Show>
						<Show when={props.game.coOp === 'Yes'}>
							<button
								type="button"
								class="coop-badge"
								onClick={handleCoOpClick}
								onKeyDown={handleCoOpClick}
								aria-label="Filter by Co-op"
								title="Co-op Available"
							>
								<Users size={15} class="text-blue-500" />
							</button>
						</Show>
					</div>
				</Show>
				<Show when={props.game.year}>
					<span class="year-badge" title={`Release Year: ${props.game.year}`}>
						{props.game.year}
					</span>
				</Show>
			</div>
		</div>
	);
}
