/**
 * GameRegistry — реєстр доступних ігор.
 * Кожна гра реєструється тут при запуску сервера.
 */
export class GameRegistry {
  constructor() {
    // Map<gameId, GameClass>
    this.games = new Map();
  }

  /**
   * Зареєструвати гру.
   * @param {string} gameId
   * @param {typeof GameEngine} GameClass
   */
  register(gameId, GameClass) {
    this.games.set(gameId, GameClass);
  }

  /**
   * Отримати клас гри за ID.
   */
  getGameClass(gameId) {
    return this.games.get(gameId) || null;
  }

  /**
   * Отримати список всіх зареєстрованих ігор (для меню).
   */
  getGameList() {
    const list = [];
    for (const [id, GameClass] of this.games) {
      const instance = new GameClass(id, null);
      list.push({
        id,
        name: instance.name,
        description: instance.description,
        minPlayers: instance.minPlayers,
        maxPlayers: instance.maxPlayers,
        playerViewPath: instance.playerViewPath,
      });
    }
    return list;
  }

  /**
   * Створити екземпляр гри.
   */
  createInstance(gameId, io) {
    const GameClass = this.games.get(gameId);
    if (!GameClass) return null;
    return new GameClass(gameId, io);
  }

  /**
   * Чи зареєстрована гра.
   */
  hasGame(gameId) {
    return this.games.has(gameId);
  }
}
