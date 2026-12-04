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
			<div class="metadata-badge-row mb-5 flex items-center justify-center md:mb-5 md:justify-start">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class={[
							'badge rounded-md border px-2.5 py-1 text-xs font-medium md:text-sm',
							getPlatformClasses(props.game.platform),
						]}
					>
						{props.game.platform}
					</span>
					<span
						class={[
							'badge rounded-md border px-2.5 py-1 text-xs font-medium md:text-sm',
							getGenreClasses(props.game.genre),
						]}
					>
						{props.game.genre}
					</span>
					<Show when={props.game.coOp === 'Yes'}>
						<span
							class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium md:text-sm"
							style={{
								'background-color': 'var(--color-surface-elevated)',
								'border-color': 'var(--color-border)',
								color: 'var(--color-text-secondary)',
							}}
							title="Co-op Available"
						>
							<Users size={14} />
							<span>Co-op</span>
						</span>
					</Show>
				</div>
			</div>

			<div
				class="metadata-grid mb-5 grid grid-cols-3 gap-3 border-y py-3.5 md:mb-6 md:gap-5"
				style={{ 'border-color': 'var(--color-border)' }}
			>
				<div class="metadata-item">
					<div class="metadata-label mb-1 text-xs font-medium" style={{ color: 'var(--color-text-tertiary)' }}>
						Finished date
					</div>
					<div
						class="metadata-value flex items-center gap-1.5 text-sm font-semibold md:text-base"
						style={{
							color: 'var(--color-text-primary)',
							'font-family': 'var(--font-display)',
							'font-variant-numeric': 'tabular-nums',
						}}
					>
						<Flag size={15} class="landscape-icon hidden" />
						{props.game.finishedDate ? formatDate(props.game.finishedDate) : '—'}
					</div>
				</div>

				<Show
					when={props.game.status === 'Completed'}
					fallback={
						<div class="metadata-item">
							<div class="metadata-label mb-1 text-xs font-medium" style={{ color: 'var(--color-text-tertiary)' }}>
								Time to beat
							</div>
							<div
								class="metadata-value flex items-center gap-1.5 text-sm font-semibold md:text-base"
								style={{
									color: 'var(--color-text-primary)',
									'font-family': 'var(--font-display)',
									'font-variant-numeric': 'tabular-nums',
								}}
							>
								<Clock size={15} class="landscape-icon hidden" />
								{props.game.playtime || '—'}
							</div>
						</div>
					}
				>
					<div class="metadata-item">
						<div class="metadata-label mb-1 text-xs font-medium" style={{ color: 'var(--color-text-tertiary)' }}>
							Hours played
						</div>
						<div
							class="metadata-value flex items-center gap-1.5 text-sm font-semibold md:text-base"
							style={{
								color: 'var(--color-text-primary)',
								'font-family': 'var(--font-display)',
								'font-variant-numeric': 'tabular-nums',
							}}
						>
							<Clock size={15} class="landscape-icon hidden" />
							{props.game.playtime}
						</div>
					</div>
				</Show>

				<div class="metadata-item flex flex-col items-end">
					<div class="metadata-label mb-1 text-xs font-medium" style={{ color: 'var(--color-text-tertiary)' }}>
						Release year
					</div>
					<div
						class="metadata-value flex items-center gap-1.5 text-sm font-semibold md:text-base"
						style={{
							color: 'var(--color-text-primary)',
							'font-family': 'var(--font-display)',
							'font-variant-numeric': 'tabular-nums',
						}}
					>
						<Calendar size={15} class="landscape-icon hidden" />
						{props.game.year}
					</div>
				</div>
			</div>
		</>
	);
}
