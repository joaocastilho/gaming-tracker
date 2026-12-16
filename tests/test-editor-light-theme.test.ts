import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readSource(relativePath: string): string {
	return readFileSync(resolve(process.cwd(), relativePath), 'utf8');
}

describe('Game editor light & dark theme token compliance', () => {
	const editorCssFiles = [
		'src/lib/components/GameEditorModal.css',
		'src/lib/components/game-editor/GameFormBasicInfo.css',
		'src/lib/components/game-editor/GameFormCover.css',
		'src/lib/components/game-editor/GameFormIdDisplay.css',
		'src/lib/components/game-editor/GameFormRatings.css',
		'src/lib/components/game-editor/SteamGridDBPickerModal.css',
	];

	const forbiddenDarkHexes = [
		'#0f172a',
		'#1e293b',
		'#020817',
		'#e5e7eb',
		'#e2e8f0',
		'#cbd5e1',
		'#94a3b8',
		'#64748b',
		'#6366f1',
		'#818cf8',
	];

	it('uses theme CSS variables instead of hard-coded dark hex colors across all game-editor stylesheets', () => {
		for (const filePath of editorCssFiles) {
			const css = readSource(filePath).toLowerCase();
			for (const hex of forbiddenDarkHexes) {
				expect(css, `${filePath} should not contain hard-coded ${hex}`).not.toContain(hex);
			}
			expect(css, `${filePath} should use CSS theme variables`).toContain('var(--color-');
		}
	});

	it('avoids pure white text (#fff) on ratings values so light themes stay legible', () => {
		const ratingsCss = readSource('src/lib/components/game-editor/GameFormRatings.css').toLowerCase();
		expect(ratingsCss).not.toMatch(/color:\s*#fff(?:fff)?\b/);
	});

	it('uses a theme token instead of hard-coded #4ade80 in GameFormIdDisplay copied state', () => {
		const idTsx = readSource('src/lib/components/game-editor/GameFormIdDisplay.tsx').toLowerCase();
		expect(idTsx).not.toContain('#4ade80');
	});
});
