import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

// Chat unfurlers (Google Chat, Slack, iMessage) need a landscape raster image;
// a 2:3 webp cover is routinely rejected, so Wrapped gets its own 1200x630 JPEG.
const YEAR = 2026;
const WIDTH = 1200;
const HEIGHT = 630;
const OUT_PATH = 'static/og/wrapped-2026.jpg';

interface RawGame {
	title: string;
	status: string;
	finishedDate?: string;
	playtime?: string;
	score?: number | null;
	coverImage?: string;
}

function isFinishedInYear(game: RawGame): boolean {
	const d = game.finishedDate ?? '';
	return game.status === 'Completed' && (d.endsWith(`/${YEAR}`) || d.startsWith(`${YEAR}-`));
}

function minutesOf(playtime: string | undefined): number {
	const m = playtime?.match(/^(\d+)h\s*(\d+)m$/);
	return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

async function coverBuffer(game: RawGame, w: number, h: number): Promise<Buffer | null> {
	if (!game.coverImage) return null;
	const file = path.join('static', game.coverImage);
	if (!fs.existsSync(file)) return null;
	return sharp(file).resize(w, h, { fit: 'cover' }).toBuffer();
}

async function main(): Promise<void> {
	const { games } = JSON.parse(fs.readFileSync('static/games.json', 'utf8')) as { games: RawGame[] };
	const year = games.filter(isFinishedInYear);
	const hours = Math.round(year.reduce((sum, g) => sum + minutesOf(g.playtime), 0) / 60);
	const top = [...year].sort((a, b) => Number(b.score ?? -1) - Number(a.score ?? -1)).slice(0, 3);

	const tileW = 120;
	const tileH = 180;
	const cols = Math.ceil(WIDTH / tileW);
	const rows = Math.ceil(HEIGHT / tileH);
	const wall: sharp.OverlayOptions[] = [];
	for (let i = 0; i < cols * rows; i++) {
		const buf = await coverBuffer(year[i % year.length], tileW, tileH);
		if (buf) wall.push({ input: buf, left: (i % cols) * tileW, top: Math.floor(i / cols) * tileH });
	}

	const poster: sharp.OverlayOptions[] = [];
	const posterW = 180;
	const posterH = 270;
	// Draw #1 last so it sits on top of the runners-up.
	const order = [top[1], top[2], top[0]];
	const lefts = [730, 990, 860];
	const tops = [290, 290, 220];
	for (let i = 0; i < order.length; i++) {
		if (!order[i]) continue;
		const buf = await coverBuffer(order[i], posterW, posterH);
		if (!buf) continue;
		const framed = await sharp(buf).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#f0c95c' }).toBuffer();
		poster.push({ input: framed, left: lefts[i], top: tops[i] });
	}

	const overlay = Buffer.from(`
<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#090b12" stop-opacity="0.97"/>
      <stop offset="0.55" stop-color="#090b12" stop-opacity="0.86"/>
      <stop offset="1" stop-color="#090b12" stop-opacity="0.55"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>
  <text x="70" y="150" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="6" fill="#f0c95c">GAMING TRACKER</text>
  <text x="62" y="320" font-family="Segoe UI, Arial, sans-serif" font-size="190" font-weight="900" fill="#d9ff42">${YEAR}</text>
  <text x="70" y="400" font-family="Segoe UI, Arial, sans-serif" font-size="78" font-weight="800" letter-spacing="8" fill="#ffffff">WRAPPED</text>
  <text x="70" y="480" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="600" fill="#f7f8fa">${year.length} games finished · ${hours}h played</text>
  <text x="70" y="540" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="#b6b0a6">My year in games. Tap to relive it.</text>
</svg>`);

	fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
	await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: '#090b12' } })
		.composite([...wall, { input: overlay, left: 0, top: 0 }, ...poster])
		.jpeg({ quality: 86, mozjpeg: true })
		.toFile(OUT_PATH);
}

main().catch((err: unknown) => {
	process.stderr.write(`${String(err)}\n`);
	process.exit(1);
});
