import type { JSX } from '@solidjs/web';
import { createMemo, Show } from 'solid-js';
import type { Game } from '#lib/types/game.js';
import './GameCardHeader.css';

export interface GameCardHeaderProps {
	game: Game;
}

export function computeTitleFontSize(length: number): string {
	const safeLen = Math.max(1, length);
	const clampedLen = Math.max(10, Math.min(36, safeLen));
	const progress = (clampedLen - 10) / 26;

	const minRem = 1.15 - progress * 0.33;
	const maxRem = 1.65 - progress * 0.63;
	const cqi = Math.min(9.2, Math.max(5.2, 164 / safeLen));

	return `clamp(${minRem.toFixed(2)}rem, ${cqi.toFixed(2)}cqi, ${maxRem.toFixed(2)}rem)`;
}

export function computeSubtitleFontSize(length: number): string {
	const clampedLen = Math.max(14, Math.min(36, Math.max(1, length)));
	const progress = (clampedLen - 14) / 22;

	const minRem = 0.86 - progress * 0.08;
	const cqi = 4.9 - progress * 0.7;
	const maxRem = 1.04 - progress * 0.14;

	return `clamp(${minRem.toFixed(2)}rem, ${cqi.toFixed(2)}cqi, ${maxRem.toFixed(2)}rem)`;
}

export default function GameCardHeader(props: GameCardHeaderProps): JSX.Element {
	const derivedSubtitle = createMemo(() => props.game.subtitle ?? props.game.title.match(/\((.+?)\)/)?.[1] ?? null);
	const derivedMainTitle = createMemo(
		() =>
			props.game.mainTitle ?? (derivedSubtitle() ? props.game.title.replace(/\(.+?\)/, '').trim() : props.game.title)
	);

	const titleFontSize = createMemo(() => computeTitleFontSize(derivedMainTitle().length));
	const subtitleFontSize = createMemo(() => computeSubtitleFontSize(derivedSubtitle()?.length ?? 0));

	return (
		<div class={['title-section', { 'has-subtitle': Boolean(derivedSubtitle()) }]}>
			<h3 class="game-title" aria-level={2} style={{ '--title-font-size': titleFontSize() }}>
				{derivedMainTitle()}
			</h3>
			<Show when={derivedSubtitle()}>
				<span class="game-subtitle" style={{ '--subtitle-font-size': subtitleFontSize() }}>
					{derivedSubtitle()}
				</span>
			</Show>
		</div>
	);
}
