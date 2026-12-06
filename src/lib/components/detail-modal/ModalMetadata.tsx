import { Calendar, Clock, Flag, Users } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import type { Game } from '#lib/types/game.js';
import { getGenreClasses, getPlatformClasses } from '#lib/utils/colorConstants.js';
import { formatDate } from '#lib/utils/dateUtils.js';
import './ModalMetadata.css';

export interface ModalMetadataProps {
	game: Game;
}

export default function ModalMetadata(props: ModalMetadataProps): JSX.Element {
	return (
		<>
			<div class="metadata-badge-row mb-6 flex items-center justify-start md:mb-4">
				<div class="flex flex-wrap gap-2">
					<span
						class={[
							'badge rounded-md px-3 py-1.5 text-sm font-medium md:text-sm',
							getPlatformClasses(props.game.platform),
						]}
					>
						{props.game.platform}
					</span>
					<span
						class={['badge rounded-md px-3 py-1.5 text-sm font-medium md:text-sm', getGenreClasses(props.game.genre)]}
					>
						{props.game.genre}
					</span>
					<Show when={props.game.coOp === 'Yes'}>
						<div
							class="flex items-center justify-center rounded-md bg-blue-500/10 px-2 text-blue-500 dark:text-blue-400"
							title="Co-op Available"
						>
							<Users size={18} />
						</div>
					</Show>
				</div>
			</div>

			<div class="metadata-grid mb-4 grid grid-cols-[1.35fr_0.75fr_1fr] gap-3 md:mb-6 md:grid-cols-3 md:gap-5">
				<div class="metadata-item min-w-0">
					<div
						class="metadata-label mb-1.5 w-fit text-[0.7rem] font-bold tracking-[0.08em] uppercase opacity-75 md:text-xs"
						style={{ color: 'var(--color-text-tertiary)' }}
					>
						Finished Date
					</div>
					<div
						class="metadata-value flex w-fit items-center gap-1.5 text-[0.88rem] font-semibold md:text-[1.05rem]"
						style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
					>
						<Flag size={14} class="metadata-icon shrink-0 opacity-65" aria-hidden="true" />
						<span class="truncate">{props.game.finishedDate ? formatDate(props.game.finishedDate) : '-'}</span>
					</div>
				</div>

				<div class="metadata-item flex min-w-0 flex-col items-start">
					<div
						class="metadata-label mb-1.5 w-fit text-[0.7rem] font-bold tracking-[0.08em] uppercase opacity-75 md:text-xs"
						style={{ color: 'var(--color-text-tertiary)' }}
					>
						Year
					</div>
					<div
						class="metadata-value flex w-fit items-center gap-1.5 text-[0.88rem] font-semibold md:text-[1.05rem]"
						style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
					>
						<Calendar size={14} class="metadata-icon shrink-0 opacity-65" aria-hidden="true" />
						{props.game.year}
					</div>
				</div>

				<Show
					when={props.game.status === 'Completed'}
					fallback={
						<div class="metadata-item min-w-0">
							<div
								class="metadata-label mb-1.5 w-fit text-[0.7rem] font-bold tracking-[0.08em] uppercase opacity-75 md:text-xs"
								style={{ color: 'var(--color-text-tertiary)' }}
							>
								Time to Beat
							</div>
							<div
								class="metadata-value flex w-fit items-center gap-1.5 text-[0.88rem] font-semibold md:text-[1.05rem]"
								style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
							>
								<Clock size={14} class="metadata-icon shrink-0 opacity-65" aria-hidden="true" />
								{props.game.playtime || '-'}
							</div>
						</div>
					}
				>
					<div class="metadata-item min-w-0">
						<div
							class="metadata-label mb-1.5 w-fit text-[0.7rem] font-bold tracking-[0.08em] uppercase opacity-75 md:text-xs"
							style={{ color: 'var(--color-text-tertiary)' }}
						>
							Hours Played
						</div>
						<div
							class="metadata-value flex w-fit items-center gap-1.5 text-[0.88rem] font-semibold md:text-[1.05rem]"
							style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
						>
							<Clock size={14} class="metadata-icon shrink-0 opacity-65" aria-hidden="true" />
							{props.game.playtime}
						</div>
					</div>
				</Show>
			</div>
		</>
	);
}
