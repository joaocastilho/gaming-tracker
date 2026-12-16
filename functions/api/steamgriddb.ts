import { handleSteamGridDBRequest } from '../../src/lib/utils/steamgriddb';

type Env = {
	SESSION_SECRET?: string;
	STEAMGRIDDB_API_KEY?: string;
};

async function verifySession(cookieHeader: string | null, secret: string): Promise<boolean> {
	if (!cookieHeader) return false;
	const cookies = cookieHeader.split(';').map((c) => c.trim());
	const token = cookies.find((c) => c.startsWith('gt_session='))?.split('=')[1];
	if (!token) return false;

	const [expiresRaw, sig] = token.split('.');
	if (!expiresRaw || !sig) return false;

	const expiresAt = Number(expiresRaw);
	if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
		'sign',
	]);
	const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(expiresRaw));
	const bytes = new Uint8Array(signature);

	let base64 = '';
	for (let i = 0; i < bytes.length; i++) {
		base64 += String.fromCharCode(bytes[i]);
	}

	const expected = btoa(base64).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

	if (sig.length !== expected.length) return false;
	const sigBytes = encoder.encode(sig);
	const expectedBytes = encoder.encode(expected);
	let diff = 0;
	for (let i = 0; i < sigBytes.length; i++) {
		diff |= sigBytes[i] ^ expectedBytes[i];
	}
	return diff === 0;
}

// GET /api/steamgriddb - Authenticated proxy to SteamGridDB API v2
export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
	const secret = env.SESSION_SECRET;
	if (!secret) {
		return new Response(JSON.stringify({ error: 'Session not configured', code: 'UNAUTHORIZED' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' },
		});
	}

	const cookieHeader = request.headers.get('cookie');
	if (!(await verifySession(cookieHeader, secret))) {
		return new Response(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }), {
			status: 401,
			headers: { 'Content-Type': 'application/json' },
		});
	}

	const url = new URL(request.url);
	const result = await handleSteamGridDBRequest({
		searchParams: url.searchParams,
		apiKey: env.STEAMGRIDDB_API_KEY,
	});

	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
	};
	if (result.status === 200) {
		headers['Cache-Control'] = 'private, max-age=300';
	}

	return new Response(JSON.stringify(result.body), {
		status: result.status,
		headers,
	});
};
