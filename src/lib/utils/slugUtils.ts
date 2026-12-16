export function toSlug(text: string): string {
	if (!text) return '';
	return text
		.normalize('NFD')
		.toLowerCase()
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

export function fromSlug(slug: string, options: string[]): string | undefined {
	if (!slug) return undefined;
	const normalizedSlug = slug.toLowerCase();
	return options.find((opt) => toSlug(opt) === normalizedSlug);
}

export function createGameSlug(title: string): string {
	return toSlug(title);
}

export function isValidSlug(slug: string): boolean {
	if (!slug || typeof slug !== 'string') return false;
	const validSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
	return validSlugPattern.test(slug);
}

export function generateUniqueGameId(title: string, existingIds: Iterable<string>, year?: number | null): string {
	if (!title.trim()) return '';

	const baseSlug = toSlug(title) || 'game';
	const taken = new Set<string>();
	for (const id of existingIds) {
		if (id) taken.add(id.toLowerCase());
	}

	if (!taken.has(baseSlug)) return baseSlug;

	if (typeof year === 'number' && Number.isInteger(year) && year >= 1970 && year <= 2099) {
		const yearSuffix = String(year);
		if (!baseSlug.endsWith(`-${yearSuffix}`)) {
			const withYear = `${baseSlug}-${yearSuffix}`;
			if (!taken.has(withYear)) return withYear;
		}
	}

	let suffix = 2;
	while (taken.has(`${baseSlug}-${suffix}`)) {
		suffix += 1;
	}
	return `${baseSlug}-${suffix}`;
}
