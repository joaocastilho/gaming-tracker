export type GameStatus = 'Planned' | 'Completed' | 'Playing';

export type TierValue = 'S - Masterpiece' | 'A - Amazing' | 'B - Great' | 'C - Good' | 'D - Decent' | 'E - Bad';

export type CoOpStatus = 'Yes' | 'No';

export type DlcStatus = 'Yes' | 'No';

export interface Game {
	id: string;
	title: string;
	mainTitle: string;
	subtitle: string | null;
	platform: string;
	year: number;
	genre: string;
	coOp: CoOpStatus;
	dlc?: DlcStatus;
	status: GameStatus;
	coverImage: string;
	playtime: string;
	finishedDate: string | null;
	ratingPresentation: number | null;
	ratingStory: number | null;
	ratingGameplay: number | null;
	score: number | null;
	tier: TierValue | null;
	completionOrder?: number | null;
	sortPriority?: number | null;
	/** Lowercased title precomputed by the data transformer for fast search. */
	searchKey?: string;
}
