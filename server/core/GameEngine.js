/**
 * GameEngine — базовий клас для всіх ігор.
 * Кожна гра наслідує цей клас і реалізує свої методи.
 *
 * Життєвий цикл гри:
 *   init() → lobby (гравці реєструються) → start() → gameplay → end() → reset()
 */
export class GameEngine {
  /**
   * @param {string} id — унікальний ID гри (напр. 'quiz', 'reaction-battle')
   * @param {object} io — Socket.IO Server instance
   */
  constructor(id, io) {
    this.id = id;
    this.io = io;
    this.state = 'idle'; // idle | lobby | playing | ended
  }

  /**
   * Назва гри для відображення в меню.
   */
  get name() {
    return 'Unknown Game';
  }

  /**
   * Опис гри для меню.
   */
  get description() {
    return '';
  }

  /**
   * Мінімальна кількість гравців.
   */
  get minPlayers() {
    return 2;
  }

  /**
   * Максимальна кількість гравців.
   */
  get maxPlayers() {
    return 8;
  }

  /**
   * Повертає шлях до сторінки гри (projection view).
   */
  get gameViewPath() {
    return `/games/${this.id}/game.html`;
  }

  /**
   * Повертає шлях до сторінки гравця.
   */
  get playerViewPath() {
    return `/games/${this.id}/player.html`;
  }

  /**
   * Ініціалізація гри (викликається при створенні кімнати).
   */
  init(options = {}) {
    this.state = 'lobby';
  }

  /**
   * Гравець приєднується до гри.
   * @param {object} player
   * @returns {boolean} — чи успішно приєднався
   */
  onPlayerJoin(player) {
    return true;
  }

  /**
   * Гравець залишає гру.
   * @param {object} player
   */
  onPlayerLeave(player) {
    // override
  }

  /**
   * Старт гри (викликається з lobby).
   */
  start() {
    this.state = 'playing';
  }

  /**
   * Обробка події від гравця.
   * @param {string} event
   * @param {object} data
   * @param {object} player
   */
  handlePlayerEvent(event, data, player) {
    // override
  }

  /**
   * Завершення гри.
   */
  end() {
    this.state = 'ended';
  }

  /**
   * Скид гри до початкового стану.
   */
  reset() {
    this.state = 'idle';
  }

  /**
   * Поточний стан гри для серіалізації.
   */
  getState() {
    return {
      gameId: this.id,
      state: this.state,
    };
  }

  /**
   * Список Socket.IO events, які ця гра обробляє.
   * Повертає Map<eventName, handler(data, player, room)>.
   */
  getSocketEvents() {
    return new Map();
  }
}
