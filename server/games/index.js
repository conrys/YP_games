import { QuizGame } from './QuizGame.js';

/**
 * registerGames — точка реєстрації всіх ігор.
 * Кожна нова гра додається сюди.
 */
export function registerGames(gameRegistry, io, roomManager, playerManager) {
  // Реєструємо Quiz Game
  gameRegistry.register('quiz', QuizGame);
  
  console.log('[Registry] Зареєстровано ігри: quiz (Вікторина)');
  
  // Повертаємо екземпляр quiz game для використання в server/index.js
  return {
    quiz: new QuizGame('quiz', io),
  };
}
