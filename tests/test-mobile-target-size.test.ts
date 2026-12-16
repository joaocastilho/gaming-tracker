import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Mobile GameCardBadges WCAG touch target size', () => {
	it('preserves >= 24x24px minimum target sizes for interactive badges inside narrow cards', () => {
		const css = readFileSync(resolve(process.cwd(), 'src/lib/components/game-card/GameCardBadges.css'), 'utf8');
		const containerBlock = css.match(/@container game-card \(max-width: 240px\)\s*\{([\s\S]*)\}/)?.[1] ?? '';

		expect(containerBlock).not.toBe('');
		expect(containerBlock).not.toMatch(/\.metadata-row\s+\.badge\s*\{[^}]*min-block-size:\s*auto/);
		expect(containerBlock).not.toMatch(/\.metadata-row\s+\.badge\s*\{[^}]*min-inline-size:\s*auto/);
		expect(containerBlock).not.toMatch(/\.coop-badge\s*\{[^}]*min-block-size:\s*auto/);
		expect(containerBlock).not.toMatch(/\.coop-badge\s*\{[^}]*min-inline-size:\s*auto/);
	});
});
