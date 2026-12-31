import { Calendar, Clock, Flag, Users } from '@lucide/solid';
import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { filtersStore } from '#lib/stores/filters.js';
import { modalStore } from '#lib/stores/modal.js';
import type { Game } from '#lib/types/game.js';
import { getGenreClasses, getPlatformClasses } from '#lib/utils/colorConstants.js';
import { formatDate } from '#lib/utils/dateUtils.js';
import { navigateTo } from '#lib/utils/navigationUtils.js';
import { getCurrentPageState } from '#lib/utils/routerBridge.js';
import './ModalMetadata.css';

export interface ModalMetadataProps {
	game: Game;
}

export default function ModalMetadata(props: ModalMetadataProps): JSX.Element {
	function filterLibraryBy(
		patch: { platforms?: string[]; genres?: string[]; coOp?: string[]; dlc?: string[] },
		event: MouseEvent
	): void {
		event.stopPropagation();
		modalStore.closeModal();
		filtersStore.setFilters({
			searchTerm: '',
			platforms: patch.platforms ?? [],
			genres: patch.genres ?? [],
			statuses: [],
			tiers: [],
			coOp: patch.coOp ?? [],
			dlc: patch.dlc ?? [],
		});
		void navigateTo('library', { state: getCurrentPageState() });
	}

	return (
		<>
			<div class="metadata-badge-row mb-4 flex items-center md:mb-5 lg:mb-0">
				<div class="metadata-badges flex w-full items-center gap-2">
					<button
						type="button"
						class={['badge modal-filter-badge', getPlatformClasses(props.game.platform)]}
						onClick={(e) => filterLibraryBy({ platforms: [props.game.platform] }, e)}
						aria-label={`Filter library by platform: ${props.game.platform}`}
						title={`Filter library by ${props.game.platform}`}
					>
						{props.game.platform}
					</button>
					<button
						type="button"
						class={['badge modal-filter-badge', getGenreClasses(props.game.genre)]}
						onClick={(e) => filterLibraryBy({ genres: [props.game.genre] }, e)}
						aria-label={`Filter library by genre: ${props.game.genre}`}
						title={`Filter library by ${props.game.genre}`}
					>
						{props.game.genre}
					</button>
					<Show when={props.game.coOp === 'Yes'}>
						<button
							type="button"
							class="badge modal-filter-badge coop-pill"
							onClick={(e) => filterLibraryBy({ coOp: ['Yes'] }, e)}
							aria-label="Filter library by Co-op"
							title="Co-op Available — filter library"
						>
							<Users size={15} aria-hidden="true" />
							<span>Co-op</span>
						</button>
					</Show>
					<Show when={props.game.dlc === 'Yes'}>
						<button
							type="button"
							class="badge modal-filter-badge dlc-pill"
							onClick={(e) => filterLibraryBy({ dlc: ['Yes'] }, e)}
							aria-label="Filter library by DLC"
							title="DLC — filter library"
						>
							<span>DLC</span>
						</button>
					</Show>
					<span class="badge year-badge ml-auto shrink-0" title="Release Year">
						<Calendar size={15} class="year-badge-icon shrink-0" aria-hidden="true" />
						<span class="sr-only">Release year </span>
						<span>{props.game.year}</span>
					</span>
				</div>
			</div>

			<div class="playthrough-section lg:my-auto">
				<div class="playthrough-heading-row landscape-hidden-title mb-3 hidden items-center gap-3 lg:flex">
					<h3 class="text-xs font-bold tracking-[0.2em] uppercase" style={{ color: 'var(--color-text-tertiary)' }}>
						Playthrough
					</h3>
					<div class="h-[1px] flex-1 opacity-50" style={{ 'background-color': 'var(--color-border)' }} />
				</div>

				<div class="metadata-grid mb-4 grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3 md:mb-5 md:grid-cols-2 md:gap-6 lg:mb-0 lg:gap-3.5">
					<div class="metadata-item min-w-0">
						<div
							class="metadata-label mb-1.5 w-fit text-[0.7rem] font-bold tracking-[0.08em] uppercase opacity-75 md:text-xs"
							style={{ color: 'var(--color-text-tertiary)' }}
						>
							Finished Date
						</div>
						<div
							class="metadata-value flex min-w-0 max-w-full items-center gap-1.5 text-[0.85rem] font-semibold sm:text-[0.92rem] md:text-[1.05rem] lg:text-[1.12rem]"
							style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
						>
							<Flag size={15} class="metadata-icon shrink-0 opacity-75" aria-hidden="true" />
							<span class="truncate">{props.game.finishedDate ? formatDate(props.game.finishedDate) : '-'}</span>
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
									class="metadata-value flex min-w-0 max-w-full items-center gap-1.5 text-[0.85rem] font-semibold sm:text-[0.92rem] md:text-[1.05rem] lg:text-[1.12rem]"
									style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
								>
									<Clock size={15} class="metadata-icon shrink-0 opacity-75" aria-hidden="true" />
									<span class="truncate">{props.game.playtime || '-'}</span>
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
								class="metadata-value flex min-w-0 max-w-full items-center gap-1.5 text-[0.85rem] font-semibold sm:text-[0.92rem] md:text-[1.05rem] lg:text-[1.12rem]"
								style={{ color: 'var(--color-text-primary)', 'font-variant-numeric': 'tabular-nums' }}
							>
								<Clock size={15} class="metadata-icon shrink-0 opacity-75" aria-hidden="true" />
								<span class="truncate">{props.game.playtime}</span>
							</div>
						</div>
					</Show>
				</div>
			</div>
		</>
	);
}
