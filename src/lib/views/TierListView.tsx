import type { JSX } from '@solidjs/web';
import { createMemo, For, Show } from 'solid-js';
import TierRow from '#lib/components/TierRow.js';
import type { Game, TierValue } from '#lib/types/game.js';
import { getTierClass } from '#lib/utils/tierUtils.js';
import './TierListView.css';

export interface TierListViewProps {
	filteredGames: Game[];
	onOpenModal?: (game: Game, displayedGames: Game[]) => void;
	onEditGame?: (game: Game) => void;
	onDeleteGame?: (game: Game) => void;
}

function buildTierList(games: Game[]): Record<string, Game[]> {
	const gamesByTier: Record<string, Game[]> = {
		'S - Masterpiece': [],
		'A - Amazing': [],
		'B - Great': [],
		'C - Good': [],
		'D - Decent': [],
		'E - Bad': [],
	};

	games
		.filter((game): game is Game & { tier: TierValue } => game.tier !== null)
		.forEach((game) => {
			if (gamesByTier[game.tier]) {
				gamesByTier[game.tier].push(game);
			}
		});

	return gamesByTier;
}

export default function TierListView(props: TierListViewProps): JSX.Element {
	const tierList = createMemo(() => buildTierList(props.filteredGames ?? []));
	const allGames = createMemo(() => Object.values(tierList()).flat());
	const rows = createMemo(() =>
		Object.entries(tierList())
			.filter(([, games]) => games.length > 0)
			.map(([tierName, games]) => ({
				tierName,
				letter: tierName.charAt(0),
				targetId: `tier-${tierName.charAt(0).toLowerCase()}`,
				games,
				allGames: allGames(),
			}))
	);

	function jumpToTier(targetId: string): void {
		const el = document.getElementById(targetId);
		el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	return (
		<Show
			when={rows().length > 0}
			fallback={
				<div class="empty-state tier-list-empty-state">
					<h2>No tiered games found</h2>
				</div>
			}
		>
			<div class="tier-list-container max-w-none">
				<Show when={rows().length > 1}>
					<nav class="tier-jump-bar" aria-label="Jump to tier">
						<For each={rows()} keyed={(row) => row.tierName}>
							{(row) => (
								<button
									type="button"
									class={['tier-jump-btn', getTierClass(row().tierName)]}
									onClick={() => jumpToTier(row().targetId)}
									title={row().tierName}
								>
									<span class="tier-jump-letter">{row().letter}</span>
									<span class="tier-jump-count">{row().games.length}</span>
								</button>
							)}
						</For>
					</nav>
				</Show>

				<For each={rows()} keyed={(row) => row.tierName}>
					{(row) => (
						<TierRow
							tierName={row().tierName}
							games={row().games}
							allGames={row().allGames}
							onOpenModal={props.onOpenModal}
							onEditGame={props.onEditGame}
							onDeleteGame={props.onDeleteGame}
						/>
					)}
				</For>
			</div>
		</Show>
	);
}
