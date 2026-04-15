import { randomUUID } from 'crypto';

/**
 * RoomManager — керування ігровими кімнатами.
 * Кожна кімната = окрема гра з власним станом.
 */
export class RoomManager {
  constructor() {
    // Map<roomId, Room>
    this.rooms = new Map();
  }

  /**
   * Створити нову кімнату для гри.
   * @param {string} gameId — ідентифікатор гри (напр. 'quiz', 'noble-night')
   * @param {object} gameInstance — екземпляр гри (GameEngine subclass)
   * @returns {string} roomId
   */
  createRoom(gameId, gameInstance) {
    const roomId = randomUUID().slice(0, 8);
    const room = {
      id: roomId,
      gameId,
      game: gameInstance,
      createdAt: Date.now(),
    };
    this.rooms.set(roomId, room);
    return roomId;
  }

  /**
   * Отримати кімнату за ID.
   */
  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  /**
   * Отримати всі кімнати.
   */
  getAllRooms() {
    return Array.from(this.rooms.values());
  }

  /**
   * Видалити кімнату.
   */
  removeRoom(roomId) {
    this.rooms.delete(roomId);
  }

  /**
   * Знайти всі кімнати певної гри.
   */
  getRoomsByGame(gameId) {
    return Array.from(this.rooms.values()).filter(r => r.gameId === gameId);
  }

  /**
   * Кількість активних кімнат.
   */
  get count() {
    return this.rooms.size;
  }
}
