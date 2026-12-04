import type { JSX } from '@solidjs/web';
import { createMemo, Show } from 'solid-js';
import type { Game } from '#lib/types/game.js';
import './GameCardHeader.css';

export interface GameCardHeaderProps {
	game: Game;
}

export default function GameCardHeader(props: GameCardHeaderProps): JSX.Element {
	const derivedSubtitle = createMemo(() => props.game.subtitle ?? props.game.title.match(/\((.+?)\)/)?.[1] ?? null);
	const derivedMainTitle = createMemo(
		() =>
			props.game.mainTitle ?? (derivedSubtitle() ? props.game.title.replace(/\(.+?\)/, '').trim() : props.game.title)
	);

	return (
		<div class={['title-section', { 'has-subtitle': Boolean(derivedSubtitle()) }]}>
			<h3 class="game-title">{derivedMainTitle()}</h3>
			<Show when={derivedSubtitle()}>
				<span class="game-subtitle">{derivedSubtitle()}</span>
			</Show>
		</div>
	);
}
