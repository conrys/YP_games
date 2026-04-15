import { fork } from 'child_process';
import path from 'path';

/**
 * GameHost — запуск/зупинка серверів ігор.
 * Кожна гра запускається як окремий child process на своєму порті.
 */
export class GameHost {
  constructor() {
    // Map<gameId, { process, port, status }>
    this.activeGames = new Map();
    this.nextPort = 3010; // Стартовий порт для ігор
  }

  /**
   * Запустити сервер гри.
   * @param {object} game — об'єкт гри з GameScanner
   * @returns {{ port, status: string }}
   */
  startGame(game) {
    // Якщо гра вже запущена
    if (this.activeGames.has(game.id)) {
      const existing = this.activeGames.get(game.id);
      return { port: existing.port, status: 'already_running' };
    }

    if (!game.serverScript) {
      return { port: null, status: 'no_server_script' };
    }

    const port = this.nextPort++;
    const serverPath = path.join(game.dir, game.serverScript);

    const childProcess = fork(serverPath, [], {
      env: {
        ...process.env,
        PORT: String(port),
        GAME_ID: game.id,
      },
      cwd: game.dir,
    });

    childProcess.on('error', (err) => {
      console.error(`[GameHost] Помилка гри "${game.id}":`, err.message);
      this.activeGames.delete(game.id);
    });

    childProcess.on('exit', (code) => {
      console.log(`[GameHost] Гра "${game.id}" зупинена (код: ${code})`);
      this.activeGames.delete(game.id);
    });

    this.activeGames.set(game.id, {
      process: childProcess,
      port,
      status: 'starting',
    });

    console.log(`[GameHost] Гра "${game.id}" запущена на порту ${port}`);

    return { port, status: 'started' };
  }

  /**
   * Зупинити сервер гри.
   * @param {string} gameId
   * @returns {boolean}
   */
  stopGame(gameId) {
    const game = this.activeGames.get(gameId);
    if (!game) return false;

    game.process.kill();
    this.activeGames.delete(gameId);
    console.log(`[GameHost] Гра "${gameId}" зупинена`);
    return true;
  }

  /**
   * Перезапустити гру.
   */
  restartGame(game) {
    this.stopGame(game.id);
    return this.startGame(game);
  }

  /**
   * Отримати статус гри.
   */
  getGameStatus(gameId) {
    const game = this.activeGames.get(gameId);
    if (!game) return { status: 'stopped', port: null };
    return { status: game.status, port: game.port };
  }

  /**
   * Отримати всі активні ігри.
   */
  getActiveGames() {
    const result = [];
    for (const [id, game] of this.activeGames) {
      result.push({ id, port: game.port, status: game.status });
    }
    return result;
  }

  /**
   * Зупинити всі ігри.
   */
  stopAll() {
    for (const [id] of this.activeGames) {
      this.stopGame(id);
    }
  }

  /**
   * Чи запущена гра.
   */
  isRunning(gameId) {
    return this.activeGames.has(gameId);
  }
}
