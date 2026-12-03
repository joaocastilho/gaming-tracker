export {};

interface SwExtendableEvent extends Event {
	waitUntil(promise: Promise<unknown>): void;
}

interface SwFetchEvent extends SwExtendableEvent {
	readonly request: Request;
	respondWith(response: Response | Promise<Response>): void;
}

interface SwSyncEvent extends SwExtendableEvent {
	readonly tag: string;
}

interface SwClients {
	claim(): Promise<void>;
}

interface ServiceWorkerScope {
	readonly clients: SwClients;
	skipWaiting(): Promise<void>;
	addEventListener(type: 'install' | 'activate', listener: (event: SwExtendableEvent) => void): void;
	addEventListener(type: 'fetch', listener: (event: SwFetchEvent) => void): void;
	addEventListener(type: 'sync', listener: (event: SwSyncEvent) => void): void;
}

interface QueuedSyncBody {
	url: string;
	method: string;
	headers?: Record<string, string>;
	body?: unknown;
}

declare const self: ServiceWorkerScope;

const CACHE_VERSION = 'v9';
const CACHE_NAME = `gaming-tracker-${CACHE_VERSION}`;
const STATIC_CACHE_NAME = `gaming-tracker-static-${CACHE_VERSION}`;
const IMAGE_CACHE_NAME = `gaming-tracker-images-${CACHE_VERSION}`;
const OFFLINE_QUEUE_NAME = 'gaming-tracker-offline-queue';

const STATIC_ASSETS: readonly string[] = [
	'/',
	'/library',
	'/completed',
	'/planned',
	'/tierlist',
	'/stats',
	'/login',
	'/games.json',
	'/site.webmanifest',
	'/favicon.ico',
	'/covers/placeholder_cover.webp',
	'/covers/placeholder_cover-200w.webp',
	'/covers/placeholder_cover-detail.webp',
];

function isQueuedSyncBody(value: unknown): value is QueuedSyncBody {
	if (typeof value !== 'object' || value === null) return false;
	return 'url' in value && typeof value.url === 'string' && 'method' in value && typeof value.method === 'string';
}

// Install event - cache static assets with optimized strategy
self.addEventListener('install', (event: SwExtendableEvent) => {
	event.waitUntil(
		caches.open(STATIC_CACHE_NAME).then((cache) => {
			// Cache essential assets for immediate availability
			return Promise.allSettled(
				STATIC_ASSETS.map((url) => {
					return fetch(url)
						.then((response) => {
							// Only cache successful responses
							if (response && response.status === 200) {
								return cache.put(url, response);
							}
							console.warn(`Failed to cache ${url}: HTTP ${response.status}`);
							return null;
						})
						.catch((err: unknown) => {
							console.warn(`Failed to fetch ${url}:`, err);
							// Don't fail the entire install if one asset fails
							return null;
						});
				})
			).then((results) => {
				const failed = results.filter((r) => r.status === 'rejected').length;

				if (failed > 0) {
					console.warn(`Service Worker: Failed to cache ${failed} assets`);
				}
			});
		})
	);
	// Skip waiting for immediate activation on new deployments
	void self.skipWaiting();
});

// Activate event - clean up old caches and claim clients
self.addEventListener('activate', (event: SwExtendableEvent) => {
	event.waitUntil(
		caches
			.keys()
			.then((cacheNames) => {
				return Promise.all(
					cacheNames
						.filter((name) => {
							// Delete any cache that doesn't match current version,
							// including the retired app-shell cache from v6
							return (
								name.startsWith('gaming-tracker-') &&
								name !== CACHE_NAME &&
								name !== STATIC_CACHE_NAME &&
								name !== IMAGE_CACHE_NAME
							);
						})
						.map((name) => {
							console.log(`Service Worker: Deleting old cache ${name}`);
							return caches.delete(name);
						})
				);
			})
			.then(() => {
				// Claim all clients immediately
				return self.clients.claim();
			})
	);
});

// Helper: Check if request is a navigation request
function isNavigationRequest(request: Request): boolean {
	return request.mode === 'navigate' || request.destination === 'document';
}

// Helper: Check if request is for content-hashed build assets
function isHashedAsset(url: URL): boolean {
	return url.pathname.startsWith('/assets/');
}

// Fetch event - optimized caching strategies for different resource types
self.addEventListener('fetch', (event: SwFetchEvent) => {
	const { request } = event;
	const url = new URL(request.url);

	// Skip non-GET requests
	if (request.method !== 'GET') return;

	// Skip cross-origin requests
	if (url.origin !== location.origin) return;

	// Skip dev module paths - let Vite handle them
	if (url.pathname.startsWith('/@vite/') || url.pathname.startsWith('/@fs/')) {
		return;
	}

	// Skip API routes - always go to network
	if (url.pathname.startsWith('/api/')) {
		return;
	}

	// STRATEGY 1: Network-first for navigation requests (HTML pages)
	//
	// The HTML must never be served stale from cache: it references hashed
	// /assets/ chunks that are replaced on every deployment. Cache-first
	// here produces old-HTML/new-cache mismatches after deploys — broken CSS and
	// hydration failures until a hard refresh. Network keeps HTML fresh while
	// the cache only covers offline fallback.
	if (isNavigationRequest(request)) {
		event.respondWith(
			fetch(request)
				.then((networkResponse) => {
					if (networkResponse && networkResponse.status === 200) {
						const responseClone = networkResponse.clone();
						caches
							.open(CACHE_NAME)
							.then((cache) => cache.put(request, responseClone))
							.catch(() => {});
					}
					return networkResponse;
				})
				.catch(() =>
					caches.open(CACHE_NAME).then((cache) =>
						cache.match(request).then(
							(cachedResponse) =>
								cachedResponse ||
								cache.match('/').then(
									(rootResponse) =>
										rootResponse ||
										new Response('Offline - Please check your connection', {
											status: 503,
											statusText: 'Service Unavailable',
											headers: { 'Content-Type': 'text/html' },
										})
								)
						)
					)
				)
		);
		return;
	}

	// STRATEGY 2: Cache-first for Vite content-hashed assets (JS/CSS bundles)
	// These have hashed filenames so they're safe to cache indefinitely
	if (isHashedAsset(url)) {
		event.respondWith(
			caches.open(CACHE_NAME).then((cache) => {
				return cache.match(request).then((cachedResponse) => {
					if (cachedResponse) {
						return cachedResponse;
					}

					return fetch(request).then((response) => {
						if (response && response.status === 200) {
							void cache.put(request, response.clone());
						}
						return response;
					});
				});
			})
		);
		return;
	}

	// Skip app.css - bundled by Vite, handled by browser
	if (url.pathname.endsWith('/app.css')) {
		return;
	}

	// STRATEGY 3: Cache-first for game cover images
	if (
		url.pathname.startsWith('/covers/') ||
		(request.destination === 'image' && url.pathname.match(/\.(webp|png|jpg|jpeg|gif|svg)$/i))
	) {
		event.respondWith(
			caches.open(IMAGE_CACHE_NAME).then((cache) => {
				return cache.match(request).then((cachedResponse) => {
					// Covers are immutable (max-age=1y), so a cached response never
					// needs revalidation — skip the network entirely.
					if (cachedResponse) {
						return cachedResponse;
					}

					return fetch(request)
						.then((response) => {
							if (response && response.status === 200) {
								void cache.put(request, response.clone());
							}
							return response;
						})
						.catch(() => {
							// Return a fallback response for missing images
							return new Response('Image not available', {
								status: 404,
								statusText: 'Not Found',
							});
						});
				});
			})
		);
		return;
	}

	// STRATEGY 4a: Network-first for JSON data (games.json) so edits are never
	// served stale from cache while online; fall back to cache when offline.
	if (url.pathname === '/games.json' || url.pathname.endsWith('.json')) {
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response && response.status === 200 && url.pathname === '/games.json') {
						const cacheKey = new Request(url.origin + '/games.json');
						caches
							.open(STATIC_CACHE_NAME)
							.then((cache) => cache.put(cacheKey, response.clone()))
							.catch(() => {});
					}
					return response;
				})
				.catch(() =>
					caches.open(STATIC_CACHE_NAME).then((cache) =>
						cache.match(new Request(url.origin + url.pathname)).then(
							(cached) =>
								cached ||
								cache.match(request).then(
									(exact) =>
										exact ||
										new Response('Offline - Data unavailable', {
											status: 503,
											statusText: 'Service Unavailable',
										})
								)
						)
					)
				)
		);
		return;
	}

	// STRATEGY 4b: Cache-first for static assets (manifest, icons, etc.)
	if (STATIC_ASSETS.includes(url.pathname)) {
		event.respondWith(
			caches.open(STATIC_CACHE_NAME).then((cache) => {
				return cache.match(request).then((cachedResponse) => {
					if (cachedResponse) {
						// Update cache in background for fresh data
						fetch(request)
							.then((response) => {
								if (response && response.status === 200) {
									void cache.put(request, response.clone());
								}
							})
							.catch(() => {
								// Silent fail for background updates
							});
						return cachedResponse;
					}

					// Fallback to network if not in cache
					return fetch(request)
						.then((response) => {
							if (response && response.status === 200) {
								void cache.put(request, response.clone());
							}
							return response;
						})
						.catch(async () => {
							const fallback = await caches.match(request);
							return (
								fallback ||
								new Response('Offline - Asset unavailable', {
									status: 503,
									statusText: 'Service Unavailable',
								})
							);
						});
				});
			})
		);
		return;
	}

	// STRATEGY 5: Network-first for other resources (with cache fallback)
	event.respondWith(
		fetch(request)
			.then((response) => {
				// Cache successful responses for non-static resources
				if (response && response.status === 200) {
					const responseClone = response.clone();
					void caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
				}
				return response;
			})
			.catch(() => {
				// Fallback to cache if network fails
				return caches.match(request).then((cachedResponse) => {
					return (
						cachedResponse ||
						new Response('Offline - Resource not available', {
							status: 503,
							statusText: 'Service Unavailable',
						})
					);
				});
			})
	);
});

// Background Sync for offline mutations
self.addEventListener('sync', (event: SwSyncEvent) => {
	if (event.tag === 'sync-games') {
		event.waitUntil(syncOfflineQueue());
	}
});

async function syncOfflineQueue(): Promise<void> {
	try {
		const cache = await caches.open(OFFLINE_QUEUE_NAME);
		const requests = await cache.keys();

		for (const request of requests) {
			const data = await cache.match(request);
			if (data) {
				const rawBody: unknown = await data.json();
				if (!isQueuedSyncBody(rawBody)) continue;

				try {
					const response = await fetch(rawBody.url, {
						method: rawBody.method,
						headers: rawBody.headers,
						body: rawBody.method !== 'GET' ? JSON.stringify(rawBody.body) : undefined,
					});

					if (response.ok) {
						await cache.delete(request);
					}
				} catch {
					console.log('Failed to sync request:', request.url);
				}
			}
		}
	} catch (e: unknown) {
		console.error('Background sync failed:', e);
	}
}
