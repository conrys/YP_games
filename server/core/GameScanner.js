import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// server/core/GameScanner.js -> ../ = server/ -> ../games = games/
const GAMES_DIR = path.join(__dirname, '..', '..', 'games');

/**
 * GameScanner — сканує папку games/ і повертає список доступних ігор.
 * Читає manifest.json кожної гри для метаданих.
 */
export class GameScanner {
  constructor() {
    this.games = new Map();
  }

  /**
   * Сканувати папку games/ і оновити список ігор.
   * @returns {Array<{id, name, description, type, minPlayers, maxPlayers, path}>}
   */
  scan() {
    this.games.clear();

    if (!fs.existsSync(GAMES_DIR)) {
      console.log('[Scanner] Папка games/ не знайдена');
      return [];
    }

    const entries = fs.readdirSync(GAMES_DIR, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue; // Ігноруємо .git тощо

      const gameDir = path.join(GAMES_DIR, entry.name);
      const manifestPath = path.join(gameDir, 'manifest.json');

      if (!fs.existsSync(manifestPath)) {
        console.log(`[Scanner] Пропущено "${entry.name}" — немає manifest.json`);
        continue;
      }

      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const game = {
          id: manifest.id || entry.name,
          name: manifest.name || entry.name,
          description: manifest.description || '',
          type: manifest.type || 'server', // 'server' | 'simple'
          minPlayers: manifest.minPlayers || 2,
          maxPlayers: manifest.maxPlayers || 8,
          version: manifest.version || '1.0.0',
          serverScript: manifest.serverScript || null,
          gameViewPath: manifest.gameViewPath || null,
          playerViewPath: manifest.playerViewPath || null,
          cover: manifest.cover || null,
          dir: gameDir,
          // Чи є обкладинка
          hasCover: manifest.cover ? fs.existsSync(path.join(gameDir, manifest.cover)) : false,
        };
        this.games.set(game.id, game);
      } catch (err) {
        console.error(`[Scanner] Помилка читання manifest.json для "${entry.name}":`, err.message);
      }
    }

    console.log(`[Scanner] Знайдено ${this.games.size} ігор:`, [...this.games.keys()]);
    return this.getAll();
  }

  /**
   * Отримати всі ігри.
   */
  getAll() {
    return Array.from(this.games.values());
  }

  /**
   * Отримати гру за ID.
   */
  getGame(id) {
    return this.games.get(id) || null;
  }

  /**
   * Перевірити чи гра існує.
   */
  hasGame(id) {
    return this.games.has(id);
  }

  /**
   * Отримати тільки ігри з сервером.
   */
  getServerGames() {
    return this.getAll().filter(g => g.type === 'server');
  }

  /**
   * Отримати прості HTML-ігри.
   */
  getSimpleGames() {
    return this.getAll().filter(g => g.type === 'simple');
  }
}
