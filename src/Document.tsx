import type { JSX } from '@solidjs/web';
import { HydrationScript } from '@solidjs/web';

interface DocumentProps {
	children?: JSX.Element;
}

const THEME_INIT_SCRIPT = `if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
	const savedTheme = localStorage.getItem("gaming-tracker-theme");
	const theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
	document.documentElement.classList.add(theme);
	const validDark = ["obsidian", "emerald-noir", "crimson-velvet", "amber-hearth", "midnight-amethyst"];
	const validLight = ["warm-paper", "nordic-mist", "botanical-linen", "terracotta-clay", "lavender-frost"];
	const list = theme === "dark" ? validDark : validLight;
	const lastKey = theme === "dark" ? "gaming-tracker-dark-palette" : "gaming-tracker-light-palette";
	const lastPalette = localStorage.getItem(lastKey);
	const pool = list.filter(function(id) { return id !== lastPalette; });
	const choices = pool.length > 0 ? pool : list;
	const palette = choices[Math.floor(Math.random() * choices.length)];
	document.documentElement.dataset.palette = palette;
	localStorage.setItem(lastKey, palette);
	if (localStorage.getItem("gaming-tracker-db-seeded") !== "1") {
		window.__INITIAL_GAMES_PROMISE__ = fetch("/games.json", { headers: { accept: "application/json" } })
			.then(function(r) { return r.ok ? r.json() : null; })
			.catch(function() { return null; });
	}
}`;

export default function Document(props: DocumentProps): JSX.Element {
	return (
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
				<meta name="text-scale" content="scale" />
				<meta name="color-scheme" content="dark light" />
				<title>Gaming Tracker</title>
				<meta name="mobile-web-app-capable" content="yes" />
				<meta name="apple-mobile-web-app-title" content="Gaming Tracker" />
				<meta
					name="description"
					content="My personal video game collection with ratings, tier lists, and progress tracking."
				/>
				<link rel="preload" href="/fonts/space-grotesk-var.woff2" as="font" type="font/woff2" crossorigin="" />
				<link rel="preload" href="/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin="" />
				<link rel="preload" href="/fonts/inter-700.woff2" as="font" type="font/woff2" crossorigin="" />

				<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
				<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
				<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
				<link rel="manifest" href="/site.webmanifest" />

				<script innerHTML={THEME_INIT_SCRIPT} />
				<HydrationScript />
			</head>
			<body class="bg-background min-h-screen">
				<noscript>
					<div style={{ padding: '2rem', 'text-align': 'center', 'font-family': 'system-ui, sans-serif' }}>
						<h1>Gaming Tracker</h1>
						<p>This application requires JavaScript to run. Please enable JavaScript in your browser settings.</p>
					</div>
				</noscript>
				<div class="contents">{props.children}</div>
			</body>
		</html>
	);
}
