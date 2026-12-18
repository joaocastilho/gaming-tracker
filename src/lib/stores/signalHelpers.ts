import { type Accessor, createSignal, flush } from 'solid-js';

export interface SyncSignal<T> {
	get: Accessor<T>;
	set: (value: T) => void;
}

let flushDepth = 0;

export function isFlushSuppressed(): boolean {
	return flushDepth > 0;
}

/**
 * Suppresses redundant synchronous `flush()` calls when writing to sync signals
 * from inside a Solid 2.0 effect callback (which is already executing inside a flush).
 */
export function runWithoutFlush<T>(fn: () => T): T {
	flushDepth++;
	try {
		return fn();
	} finally {
		flushDepth--;
	}
}

/**
 * Solid 2.0 signal wrapper that flushes writes synchronously so imperative
 * store callers and unit tests observe updated values immediately while
 * preserving fine-grained reactivity for memos, effects, and JSX.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- matches Solid 2.0's createSignal Exclude<T, Function> overload
export function createSyncSignal<T>(initial: Exclude<T, Function>): SyncSignal<T> {
	const [get, rawSet] = createSignal<T>(initial, { ownedWrite: true });
	return {
		get,
		set(value: T): void {
			rawSet(() => value);
			if (flushDepth === 0) {
				flush();
			}
		},
	};
}
