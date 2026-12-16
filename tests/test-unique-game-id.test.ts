import { describe, expect, it } from 'vitest';
import { generateUniqueGameId } from '#lib/utils/slugUtils.js';

describe('generateUniqueGameId', () => {
	it('returns empty string for blank titles', () => {
		expect(generateUniqueGameId('', [])).toBe('');
		expect(generateUniqueGameId('   ', [])).toBe('');
	});

	it('generates a normalized slug preserving accented base letters', () => {
		expect(generateUniqueGameId('Pokémon Emerald', [])).toBe('pokemon-emerald');
		expect(generateUniqueGameId('Hollow Knight: Silksong', [])).toBe('hollow-knight-silksong');
	});

	it('falls back to "game" when title has no ASCII alphanumeric characters', () => {
		expect(generateUniqueGameId('!!!', [])).toBe('game');
		expect(generateUniqueGameId('!!!', ['game'], 2024)).toBe('game-2024');
		expect(generateUniqueGameId('!!!', ['game', 'game-2024'], 2024)).toBe('game-2');
	});

	it('appends release year on slug collision (case-insensitive)', () => {
		expect(generateUniqueGameId('God of War', ['God-Of-War'], 2018)).toBe('god-of-war-2018');
	});

	it('falls back to numeric suffixes when base and year slugs are both taken', () => {
		const existing = ['god-of-war', 'god-of-war-2018', 'god-of-war-2'];
		expect(generateUniqueGameId('God of War', existing, 2018)).toBe('god-of-war-3');
	});

	it('does not duplicate year suffix if title already ends with that year', () => {
		expect(generateUniqueGameId('Metro 2033', ['metro-2033'], 2033)).toBe('metro-2033-2');
	});

	it('falls back to numeric suffix when year is omitted on collision', () => {
		expect(generateUniqueGameId('DOOM', ['doom'])).toBe('doom-2');
	});
});
