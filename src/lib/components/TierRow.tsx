import type { JSX } from '@solidjs/web';
import { createMemo, For } from 'solid-js';
import GameCard from '#lib/components/GameCard.js';
import type { Game } from '#lib/types/game.js';
import { getTierClass, getTierDisplayName } from '#lib/utils/tierUtils.js';
import './TierRow.css';

export interface TierRowProps {
	tierName: string;
	games: Game[];
	allGames: Game[];
	onOpenModal?: (game: Game, displayedGames: Game[]) => void;
	onEditGame?: (game: Game) => void;
	onDeleteGame?: (game: Game) => void;
}

export default function TierRow(props: TierRowProps): JSX.Element {
	const sectionId = createMemo(() => `tier-${props.tierName.charAt(0).toLowerCase()}`);

	return (
		<div id={sectionId()} class="tier-section">
			<h2 class={['tier-header', getTierClass(props.tierName)]}>
				{getTierDisplayName(props.tierName)}{' '}
				<span class="tier-count">
					{props.games.length} {props.games.length === 1 ? 'game' : 'games'}
				</span>
			</h2>
			<div class="tier-games-grid">
				<For each={props.games}>
					{(game) => (
						<div class="tier-card-wrapper">
							<GameCard
								game={game}
								size="tierlist"
								showTierBadge={false}
								onOpenModal={props.onOpenModal}
								onEditGame={props.onEditGame}
								onDeleteGame={props.onDeleteGame}
								displayedGames={props.allGames}
							/>
						</div>
					)}
				</For>
			</div>
		</div>
	);
}
