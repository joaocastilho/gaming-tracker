import { Award, Calendar, CalendarCheck2, Clock, Gamepad2, Hourglass, NotebookPen, Presentation } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { createMemo, Match, Show, Switch } from 'solid-js';
import type { Game } from '#lib/types/game.js';
import { formatMobileDate, formatShortDate } from '#lib/utils/dateUtils.js';
import './GameCardInfo.css';

export interface GameCardInfoProps {
	game: Game;
}

function formatSmartTime(timeStr: string | null): string {
	if (!timeStr) return 'N/A';
	return timeStr.endsWith(' 0m') ? timeStr.replace(' 0m', '') : timeStr;
}

function ratingFillPercent(hasRating: boolean, value: number | null): number {
	if (!hasRating || value === null) return 0;
	return Math.max(0, Math.min(100, value * 10));
}

export default function GameCardInfo(props: GameCardInfoProps): JSX.Element {
	const isCompleted = createMemo(() => props.game.status === 'Completed');
	const isPlanned = createMemo(() => props.game.status === 'Planned');
	const hasPresentation = createMemo(() => isCompleted() && props.game.ratingPresentation !== null);
	const hasStory = createMemo(() => isCompleted() && props.game.ratingStory !== null);
	const hasGameplay = createMemo(() => isCompleted() && props.game.ratingGameplay !== null);

	return (
		<>
			<div class="time-date-row">
				<div class="time-item" title={isCompleted() ? 'Hours Played' : 'Time to Beat'}>
					<Show when={isPlanned()} fallback={<Clock size={15} class="time-icon-logged" aria-hidden="true" />}>
						<Hourglass size={15} class="time-icon-estimate" aria-hidden="true" />
					</Show>
					<span>{formatSmartTime(props.game.playtime)}</span>
				</div>
				<div class="date-item" title={isCompleted() ? 'Completed On' : 'Expected Completion'}>
					<Show
						when={isCompleted() && props.game.finishedDate}
						fallback={<Calendar size={15} class="date-icon-planned" aria-hidden="true" />}
					>
						<CalendarCheck2 size={15} class="date-icon-completed" aria-hidden="true" />
					</Show>
					<span class="desktop-text">
						{isCompleted() && props.game.finishedDate ? formatShortDate(props.game.finishedDate) : 'Soon'}
					</span>
					<span class="mobile-text">
						{isCompleted() && props.game.finishedDate ? formatMobileDate(props.game.finishedDate) : 'Soon'}
					</span>
				</div>
			</div>

			<div class="ratings-and-score-wrapper">
				<div class="ratings-compact">
					<div
						class={['rating-item', { placeholder: !hasPresentation() }]}
						data-tone="presentation"
						style={{ '--rating-fill': `${ratingFillPercent(hasPresentation(), props.game.ratingPresentation)}%` }}
						title={hasPresentation() ? `Presentation: ${props.game.ratingPresentation}/10` : 'Presentation'}
					>
						<div class="rating-chip-top">
							<Presentation
								size={16}
								class={hasPresentation() ? 'rating-chip-icon' : 'text-muted'}
								aria-hidden="true"
							/>
							<span class="rating-value">{hasPresentation() ? props.game.ratingPresentation : '-'}</span>
						</div>
						<div class="rating-chip-meter" aria-hidden="true">
							<span class="rating-chip-meter-fill" />
						</div>
					</div>

					<div
						class={['rating-item', { placeholder: !hasStory() }]}
						data-tone="story"
						style={{ '--rating-fill': `${ratingFillPercent(hasStory(), props.game.ratingStory)}%` }}
						title={hasStory() ? `Story: ${props.game.ratingStory}/10` : 'Story'}
					>
						<div class="rating-chip-top">
							<NotebookPen size={16} class={hasStory() ? 'rating-chip-icon' : 'text-muted'} aria-hidden="true" />
							<span class="rating-value">{hasStory() ? props.game.ratingStory : '-'}</span>
						</div>
						<div class="rating-chip-meter" aria-hidden="true">
							<span class="rating-chip-meter-fill" />
						</div>
					</div>

					<div
						class={['rating-item', { placeholder: !hasGameplay() }]}
						data-tone="gameplay"
						style={{ '--rating-fill': `${ratingFillPercent(hasGameplay(), props.game.ratingGameplay)}%` }}
						title={hasGameplay() ? `Gameplay: ${props.game.ratingGameplay}/10` : 'Gameplay'}
					>
						<div class="rating-chip-top">
							<Gamepad2 size={16} class={hasGameplay() ? 'rating-chip-icon' : 'text-muted'} aria-hidden="true" />
							<span class="rating-value">{hasGameplay() ? props.game.ratingGameplay : '-'}</span>
						</div>
						<div class="rating-chip-meter" aria-hidden="true">
							<span class="rating-chip-meter-fill" />
						</div>
					</div>
				</div>

				<Switch
					fallback={
						<div class="status-indicator planned-badge">
							<span>PLANNED</span>
						</div>
					}
				>
					<Match when={isCompleted() && props.game.score !== null}>
						<div class="status-indicator score-badge">
							<Award aria-hidden="true" />
							<span class="score-value">{props.game.score}</span>
						</div>
					</Match>
					<Match when={props.game.status === 'Playing'}>
						<div class="status-indicator playing-badge">
							<span>PLAYING</span>
						</div>
					</Match>
				</Switch>
			</div>
		</>
	);
}
