import { randomUUID } from 'crypto';

/**
 * PlayerManager — реєстрація, відключення, reconnect гравців.
 * Гравці ідентифікуються за deviceId (localStorage UUID на телефоні).
 */
export class PlayerManager {
  constructor() {
    // Map<socketId, Player>
    this.playersBySocket = new Map();
    // Map<deviceId, Player>
    this.playersByDevice = new Map();
  }

  /**
   * Зареєструвати гравця.
   * @param {string} socketId
   * @param {string} deviceId
   * @param {string} name
   * @returns {{ player: Player, reconnected: boolean }}
   */
  registerPlayer(socketId, deviceId, name) {
    const existing = this.playersByDevice.get(deviceId);
    if (existing) {
      // Reconnect: оновити socketId
      this.playersBySocket.delete(existing.socketId);
      existing.socketId = socketId;
      existing.name = name || existing.name;
      this.playersBySocket.set(socketId, existing);
      return { player: existing, reconnected: true };
    }

    const player = {
      socketId,
      deviceId,
      name: name || 'Гравець',
      score: 0,
    };
    this.playersBySocket.set(socketId, player);
    this.playersByDevice.set(deviceId, player);
    return { player, reconnected: false };
  }

  /**
   * Отримати гравця за socket ID.
   */
  getBySocket(socketId) {
    return this.playersBySocket.get(socketId) || null;
  }

  /**
   * Отримати гравця за device ID.
   */
  getByDevice(deviceId) {
    return this.playersByDevice.get(deviceId) || null;
  }

  /**
   * Видалити гравця при відключенні.
   */
  removePlayer(socketId) {
    const player = this.playersBySocket.get(socketId);
    if (player) {
      this.playersBySocket.delete(socketId);
      this.playersByDevice.delete(player.deviceId);
      return player;
    }
    return null;
  }

  /**
   * Усі гравці в кімнаті.
   */
  getAll() {
    return Array.from(this.playersBySocket.values());
  }

  /**
   * Оновити ім'я гравця.
   */
  rename(socketId, newName) {
    const player = this.playersBySocket.get(socketId);
    if (player) {
      player.name = newName;
      return true;
    }
    return false;
  }

  /**
   * Скинути рахунок гравця.
   */
  resetScore(socketId) {
    const player = this.playersBySocket.get(socketId);
    if (player) {
      player.score = 0;
    }
  }

  /**
   * Повний скид усіх гравців.
   */
  clearAll() {
    this.playersBySocket.clear();
    this.playersByDevice.clear();
  }

  get count() {
    return this.playersBySocket.size;
  }
}
