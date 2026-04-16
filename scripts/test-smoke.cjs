const { spawn } = require('child_process');

const HUB_PORT = 3210;
const HUB_URL = `http://127.0.0.1:${HUB_PORT}`;

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForHub(timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${HUB_URL}/health`);
      if (response.ok) {
        return;
      }
    } catch {}
    await delay(500);
  }
  throw new Error(`Hub did not start within ${timeoutMs}ms`);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`Request failed ${response.status}: ${url}`);
  }
  return response.json();
}

async function fetchOk(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`Request failed ${response.status}: ${url}`);
  }
  return response;
}

async function main() {
  const hub = spawn(process.execPath, ['server/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(HUB_PORT),
      YP_ENABLE_LEGACY_SIMPLE_GAMES: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  hub.stdout.on('data', chunk => process.stdout.write(`[hub] ${chunk}`));
  hub.stderr.on('data', chunk => process.stderr.write(`[hub:error] ${chunk}`));

  let serverGameId = null;
  try {
    await waitForHub(15000);

    const meta = await fetchJson(`${HUB_URL}/meta`);
    if (!meta.gamesDir) {
      throw new Error('gamesDir is missing in /meta response');
    }

    const gamesPayload = await fetchJson(`${HUB_URL}/api/games`);
    const games = gamesPayload.games || [];
    if (games.length === 0) {
      throw new Error('No games discovered by the hub');
    }

    for (const game of games) {
      if (!game.id || !game.name || !game.type || !game.gameViewPath) {
        throw new Error(`Game metadata is incomplete: ${JSON.stringify(game)}`);
      }

      await fetchOk(`${HUB_URL}${game.gameViewPath}`);

      if (game.hasCover && game.cover) {
        await fetchOk(`${HUB_URL}/games/${game.id}/${game.cover}`);
      }
    }

    const htmlGame = games.find(game => game.type === 'html');
    if (htmlGame) {
      const htmlLaunch = await fetchJson(`${HUB_URL}/api/games/${htmlGame.id}/start`, { method: 'POST' });
      if (htmlLaunch.status !== 'simple_game') {
        throw new Error(`HTML game launch returned unexpected status: ${JSON.stringify(htmlLaunch)}`);
      }
    }

    const serverGame = games.find(game => game.type === 'server');
    if (serverGame) {
      serverGameId = serverGame.id;
      const start = await fetchJson(`${HUB_URL}/api/games/${serverGame.id}/start`, { method: 'POST' });
      if (!start.port) {
        throw new Error(`Server game did not return a port: ${JSON.stringify(start)}`);
      }

      await delay(1500);

      const status = await fetchJson(`${HUB_URL}/api/games/${serverGame.id}/status`);
      if (!status.running) {
        throw new Error(`Server game is not marked as running: ${JSON.stringify(status)}`);
      }

      await fetchOk(`http://127.0.0.1:${status.port}/`);
      if (status.playerViewPath) {
        await fetchOk(`http://127.0.0.1:${status.port}/player`);
      }
    }

    console.log(`Smoke test passed. Games discovered: ${games.map(game => game.id).join(', ')}`);
  } finally {
    if (serverGameId) {
      try {
        await fetch(`${HUB_URL}/api/games/${serverGameId}/stop`, { method: 'POST' });
      } catch {}
    }

    if (!hub.killed) {
      hub.kill();
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
