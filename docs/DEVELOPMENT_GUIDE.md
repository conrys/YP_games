# YP Games — Повна інструкція з розробки

> **Проєкт:** Платформа локальних мультиплеєр-ігор (Jackbox-style)
> **Репозиторій:** https://github.com/conrys/YP_games
> **Головний проєкт:** `yp-games-launcher/`
> **Порт за замовчуванням:** 3002
> **Дата останнього оновлення:** 2026-04-15

---

## ЗМІСТ

1. [Архітектура платформи](#1-архітектура-платформи)
2. [Структура проєкту](#2-структура-проєкту)
3. [Шаблон гри з сервером (Node.js + WebSocket)](#3-шаблон-гри-з-сервером)
4. [Шаблон простої HTML-гри (без сервера)](#4-шаблон-простої-html-гри)
5. [Як додати нову гру](#5-як-додати-нову-гру)
6. [Electron Launcher](#6-electron-launcher)
7. [Рекомендації з розробки](#7-рекомендації-з-розробки)
8. [Промпти для ШІ](#8-промпти-для-ші)
9. [Команди для запуску](#9-команди-для-запуску)
10. [Чекліст для нової гри](#10-чекліст-для-нової-гри)

---

## 1. АРХІТЕКТУРА ПЛАТФОРМИ

### Концепція
Платформа для локальної мультиплеєр-гри (Jackbox.fun клон). Один комп'ютер хостить сервер, інші гравці підключаються з телефонів через локальну мережу WiFi.

```
┌─────────────────────────────────────────────────────┐
│                  Телевізор / Проєктор                │
│              (Game View — екран гри)                  │
│           http://192.168.x.x:3002/game               │
└────────────────────┬────────────────────────────────┘
                     │ WebSocket
         ┌───────────┼───────────┐
         │           │           │
    ┌────▼────┐ ┌───▼───┐ ┌───▼───┐
    │ Телефон  │ │Телефон │ │Телефон │
    │ Гравця 1 │ │Гравця 2│ │Гравця 3│
    │ /player  │ │/player│ │/player│
    └──────────┘ └───────┘ └───────┘
```

### Технічний стек
| Компонент | Технологія |
|-----------|-----------|
| Сервер | Node.js (ESM) |
| HTTP фреймворк | Express 5.x |
| WebSocket | Socket.IO 4.x |
| Фронтенд | Vanilla HTML/CSS/JS (без фреймворків) |
| QR-коди | qrcode (CDN) |
| Лаунчер | Electron (планується) |

---

## 2. СТРУКТУРА ПРОЄКТУ

```
yp-games-launcher/
├── server/                     # Бекенд
│   ├── index.js               # Головний сервер (Express + Socket.IO)
│   ├── core/                  # Спільні модулі платформи
│   │   ├── GameEngine.js      # Базовий клас для всіх ігор
│   │   ├── GameRegistry.js    # Реєстр доступних ігор
│   │   ├── PlayerManager.js   # Реєстрація/відключення гравців
│   │   └── RoomManager.js     # Управління кімнатами
│   └── games/                 # Модулі ігор
│       ├── index.js           # Точка реєстрації ігор
│       ├── QuizGame.js        # Модуль вікторини
│       └── questions.json     # Дані для вікторини
│
├── public/                     # Фронтенд
│   ├── lobby.html             # Головна сторінка (меню + QR)
│   ├── game-view.html         # Базовий шаблон екрану гри
│   ├── player.html            # Базовий шаблон телефону гравця
│   ├── css/
│   │   ├── base.css           # Спільні стилі (кнопки, інпути)
│   │   ├── lobby.css          # Стилі lobby
│   │   ├── game-view.css      # Стилі game view
│   │   └── player.css         # Стилі player view
│   ├── js/
│   │   ├── lobby.js           # Логіка lobby
│   │   ├── game-view.js       # Спільна логіка game view
│   │   └── player.js          # Спільна логіка player
│   └── games/
│       └── quiz/              # Файли гри "quiz"
│           ├── game.html      # Екран гри (ТВ)
│           ├── player.html    # Екран гравця (телефон)
│           ├── quiz.css       # Стилі гри
│           ├── quiz-game-view.js  # Логіка екрану гри
│           └── quiz-player.js     # Логіка екрану гравця
│
├── package.json
├── package-lock.json
├── .gitignore
└── docs/
    └── DEVELOPMENT_GUIDE.md   # Цей файл
```

---

## 3. ШАБЛОН ГРИ З СЕРВЕРОМ

### Структура папки гри

Кожна гра з сервером повинна мати таку структуру:

```
games/<game-id>/
├── server/
│   └── index.js              # Сервер гри (Express + Socket.IO)
├── public/
│   ├── game.html             # Екран гри (ТВ/проєктор)
│   ├── player.html           # Екран гравця (телефон)
│   ├── css/
│   │   └── <game-id>.css     # Стилі гри
│   ├── js/
│   │   ├── game-view.js      # Логіка екрану гри
│   │   └── player.js         # Логіка екрану гравця
│   └── img/                  # Зображення гри (опціонально)
├── data/                     # Дані гри (опціонально)
│   └── questions.json
├── package.json              # Залежності гри (опціонально)
├── cover.png                 # Обкладинка для лаунчера (300x400px)
└── README.md                 # Опис гри (опціонально)
```

### server/index.js — мінімальний шаблон

```javascript
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PORT = process.env.PORT || 3002;

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

// Static files
app.use(express.static(join(__dirname, '../public')));
app.use(express.json());

// Стан гри
const game = {
  state: 'lobby', // lobby | playing | ended
  players: [],
  // ... інший стан
};

// === ROUTES ===
app.get('/', (_req, res) => res.sendFile(join(__dirname, '../public/game.html')));
app.get('/player', (_req, res) => res.sendFile(join(__dirname, '../public/player.html')));

// === SOCKET.IO ===
io.on('connection', (socket) => {
  console.log(`[Game] Підключення: ${socket.id}`);

  // Реєстрація гравця
  socket.on('registerPlayer', ({ name, deviceId }) => {
    // Логіка реєстрації
  });

  socket.on('disconnect', () => {
    // Логіка відключення
  });

  // Ігрові події від гравців
  socket.on('playerAction', (data) => {
    // Обробка дії гравця
  });

  // Адмін/хост події
  socket.on('startGame', () => {
    game.state = 'playing';
    io.emit('gameStarted');
  });
});

httpServer.listen(PORT, () => {
  console.log(`[Game] Сервер на http://localhost:${PORT}`);
});
```

### public/game.html — мінімальний шаблон

```html
<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Назва гри — YP Games</title>
  <link rel="stylesheet" href="/css/<game-id>.css">
  <style>
    /* Базові стилі */
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; background: #0f0f23; color: #e0e0e0; }
  </style>
</head>
<body>
  <header class="header">
    <h1>Назва гри</h1>
    <div class="info">
      <span id="gameStatus">Очікування...</span>
    </div>
  </header>

  <main class="game-area">
    <!-- Ігрове поле -->
    <div id="gameBoard"></div>
  </main>

  <!-- Overlay для питань/подій -->
  <div class="overlay" id="overlay">
    <div class="overlay-content" id="overlayContent"></div>
  </div>

  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io();

    // === Події від сервера ===
    socket.on('gameStarted', () => {
      console.log('Гра почалась!');
    });

    socket.on('updatePlayers', (players) => {
      console.log('Гравці:', players);
    });

    socket.on('showQuestion', (question) => {
      // Показати питання
    });

    // === Кнопки керування (для хоста) ===
    function startGame() {
      socket.emit('startGame');
    }
  </script>
</body>
</html>
```

### public/player.html — мінімальний шаблон

```html
<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>Гравець — YP Games</title>
  <link rel="stylesheet" href="/css/<game-id>.css">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; background: #0f0f23; color: #e0e0e0; min-height: 100dvh; }
  </style>
</head>
<body>
  <!-- Екран реєстрації -->
  <div id="registerScreen" class="screen">
    <h1>Назва гри</h1>
    <input type="text" id="nameInput" placeholder="Твоє імʼя">
    <button id="joinBtn">Приєднатися</button>
  </div>

  <!-- Екран гри -->
  <div id="gameScreen" class="screen" style="display:none;">
    <div class="hud">
      <span id="myName">—</span>
      <span id="myScore">0</span>
    </div>
    <div class="content" id="gameContent">
      <!-- Контент гри -->
    </div>
  </div>

  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io();

    // Device ID для reconnect
    let deviceId = localStorage.getItem('yp:deviceId');
    if (!deviceId) {
      deviceId = crypto.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2));
      localStorage.setItem('yp:deviceId', deviceId);
    }

    let myName = '';

    // Реєстрація
    document.getElementById('joinBtn').onclick = () => {
      const name = document.getElementById('nameInput').value.trim();
      if (!name) return;
      socket.emit('registerPlayer', { name, deviceId });
    };

    socket.on('registerSuccess', ({ name }) => {
      myName = name;
      document.getElementById('registerScreen').style.display = 'none';
      document.getElementById('gameScreen').style.display = '';
      document.getElementById('myName').textContent = name;
    });

    // === Події від сервера ===
    socket.on('updatePlayers', (players) => {
      // Оновити список гравців
    });

    socket.on('showQuestion', (question) => {
      // Показати питання на телефоні
    });

    // Відправка відповіді
    function submitAnswer(index) {
      socket.emit('playerAnswer', { selectedIndex: index });
    }
  </script>
</body>
</html>
```

### Як інтегрувати гру в платформу

1. **Створи папку гри:** `server/games/<game-id>/`
2. **Створи файл сервера:** `server/games/<game-id>/index.js`
3. **Додай фронтенд:** `public/games/<game-id>/`
4. **Зареєструй гру** в `server/games/index.js`:

```javascript
import { QuizGame } from './QuizGame.js';
// import { MyNewGame } from './MyNewGame.js';

export function registerGames(gameRegistry, io, roomManager, playerManager) {
  gameRegistry.register('quiz', QuizGame);
  // gameRegistry.register('my-new-game', MyNewGame);
}
```

5. **Додай роут** в `server/index.js`:
```javascript
app.get('/games/<game-id>', (_req, res) => 
  res.sendFile(join(__dirname, `../public/games/<game-id>/game.html`))
);
app.get('/games/<game-id>/player', (_req, res) => 
  res.sendFile(join(__dirname, `../public/games/<game-id>/player.html`))
);
```

---

## 4. ШАБЛОН ПРОСТОЇ HTML-ГРИ

Для ігор без сервера (один HTML файл):

### Структура

```
simple-games/
├── alias.html
├── crocodile.html
├── twister.html
└── cover-<game-id>.png    # Обкладинка (300x400px)
```

### Шаблон файлу

```html
<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Назва гри</title>
  <style>
    /* Всі стилі inline — жодних зовнішніх файлів */
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; background: #0f0f23; color: #e0e0e0; }
  </style>
</head>
<body>
  <!-- Весь контент і логіка в одному файлі -->
  <script>
    // Вся логіка inline
  </script>
</body>
</html>
```

### Правила для простих ігор
- ✅ Один файл `.html` — все inline (CSS + JS)
- ✅ Без зовнішніх залежностей (окрім CDN якщо потрібно)
- ✅ Обкладинка в тій же папці: `cover-<назва>.png`
- ❌ Без сервера Node.js
- ❌ Без WebSocket

---

## 5. ЯК ДОДАТИ НОВУ ГРУ

### Тип 1: Гра з сервером (Node.js + WebSocket)

**Крок 1:** Створи структуру папок
```
mkdir server/games/<game-id>
mkdir public/games/<game-id>/css
mkdir public/games/<game-id>/js
mkdir public/games/<game-id>/img
```

**Крок 2:** Скопіюй шаблони з розділу 3

**Крок 3:** Реалізуй логіку гри:
- Сервер: стан гри, обробка подій, broadcast
- Game View: відображення для всіх
- Player View: індивідуальне управління

**Крок 4:** Зареєструй гру в `server/games/index.js`

**Крок 5:** Додай роути в `server/index.js`

**Крок 6:** Додай обкладинку `public/games/<game-id>/cover.png`

### Тип 2: Проста HTML-гра

**Крок 1:** Створи файл `simple-games/<game-id>.html`

**Крок 2:** Напиши всю логіку в одному файлі

**Крок 3:** Додай обкладинку `simple-games/cover-<game-id>.png`

---

## 6. ELECTRON LAUNCHER

### Запланована структура

```
yp-games-launcher/
├── electron/                    # Electron лаунчер
│   ├── main.js                 # Головний процес
│   ├── preload.js              # Preload скрипт
│   ├── launcher/               # UI лаунчера
│   │   ├── index.html
│   │   ├── styles.css
│   │   └── renderer.js
│   └── package.json
├── games/                      # Папка з іграми (для лаунчера)
│   ├── quiz/
│   │   ├── server/
│   │   │   └── index.js
│   │   ├── public/
│   │   ├── cover.png
│   │   └── package.json        # Залежності гри
│   ├── noble-night/
│   │   └── ...
│   └── reaction-battle/
│       └── ...
├── simple-games/               # Прості HTML-гри
│   ├── alias.html
│   └── cover-alias.png
└── package.json                # Залежності лаунчера
```

### Логіка роботи лаунчера

```
1. Користувач відкриває YPGames.exe
2. Лаунчер сканує папку games/ і simple-games/
3. Показує сітку обкладинок (як CEMU)
4. Користувач клікає на гру:
   ├─ Гра з сервером:
   │  1. Запускається server/index.js у фоні (child_process)
   │  2. Відкривається вкладка браузера з game.html
   │  3. Показується модалка "Гра активна" з кнопками:
   │     - "Перейти до гри" (відкрити game.html)
   │     - "Закрити гру" (kill child_process)
   └─ Проста HTML-гра:
      1. Відкривається вбудований BrowserWindow з HTML файлом
5. При закритті лаунчера — зупиняються всі активні сервери
```

### main.js — шаблон головного процесу

```javascript
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

let mainWindow;
let activeGames = new Map(); // gameId -> { process, port }

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'YP Games Launcher',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  mainWindow.loadFile(path.join(__dirname, 'launcher/index.html'));
}

// Сканування ігор
function scanGames() {
  const gamesDir = path.join(__dirname, '..', 'games');
  const games = [];
  
  if (fs.existsSync(gamesDir)) {
    for (const folder of fs.readdirSync(gamesDir)) {
      const gamePath = path.join(gamesDir, folder);
      const coverPath = path.join(gamePath, 'cover.png');
      const hasServer = fs.existsSync(path.join(gamePath, 'server', 'index.js'));
      
      games.push({
        id: folder,
        name: folder, // Можна читати з package.json
        cover: fs.existsSync(coverPath) ? coverPath : null,
        type: hasServer ? 'server' : 'simple',
        path: gamePath
      });
    }
  }
  
  return games;
}

// Запуск гри з сервером
ipcMain.on('launch-game', (event, gameId) => {
  const game = scanGames().find(g => g.id === gameId);
  if (!game) return;
  
  const port = 3002 + Object.keys(activeGames).length;
  const serverProcess = spawn('node', ['server/index.js'], {
    cwd: game.path,
    env: { ...process.env, PORT: String(port) }
  });
  
  activeGames.set(gameId, { process: serverProcess, port });
  
  // Відкрити гру в браузері
  shell.openExternal(`http://localhost:${port}/`);
  
  mainWindow.webContents.send('game-launched', { gameId, port });
});

// Зупинка гри
ipcMain.on('stop-game', (event, gameId) => {
  const game = activeGames.get(gameId);
  if (game) {
    game.process.kill();
    activeGames.delete(gameId);
    mainWindow.webContents.send('game-stopped', { gameId });
  }
});

// Отримати список ігор
ipcMain.handle('get-games', () => scanGames());

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  // Зупинити всі активні сервери
  for (const [id, game] of activeGames) {
    game.process.kill();
  }
  app.quit();
});
```

---

## 7. РЕКОМЕНДАЦІЇ З РОЗРОБКИ

### Стиль коду
- ✅ Використовуй **ESM** (`import/export`) — не CommonJS
- ✅ Імена файлів: `kebab-case.js`
- ✅ Імена змінних: `camelCase`
- ✅ Коментарі українською
- ✅ Один файл = одна відповідальність

### CSS
- ✅ Використовуй CSS-змінні (`--accent`, `--bg-primary`)
- ✅ Мобільний-first підхід для player.html
- ✅ Мінімальна кількість медіа-запитів

### Socket.IO
- ✅ Завжди перевіряй чи гравець зареєстрований перед обробкою подій
- ✅ Використовуй `deviceId` для reconnect
- ✅ Broadcast через `io.emit()`, приватні через `socket.to().emit()`

### UI/UX
- ✅ Темна тема за замовчуванням
- ✅ Великі кнопки для телефонів (мінімум 44px висота)
- ✅ Анімації не більше 300ms
- ✅ Toast-повідомлення для статусу

### Дані
- ✅ JSON файли для даних ігор
- ✅ UTF-8 без BOM
- ✅ Валідуй вхідні дані

---

## 8. ПРОМПТИ ДЛЯ ШІ

### Промпт 1: Створення нової гри з сервером

```
Створи гру "<назва>" для YP Games платформи.

Вимоги:
- Жанр: <жанр>
- Гравці: <мін>-<макс>
- Механіка: <опис>

Структура:
1. server/games/<game-id>/index.js — сервер на Express + Socket.IO
2. public/games/<game-id>/game.html — екран для ТВ
3. public/games/<game-id>/player.html — екран для телефону
4. public/games/<game-id>/css/<game-id>.css — стилі
5. public/games/<game-id>/js/game-view.js — логіка ТВ
6. public/games/<game-id>/js/player.js — логіка телефону

Правила:
- ESM (import/export)
- Темна тема, акцентний колір #e94560
- Великі кнопки для телефонів
- Socket.IO для комунікації
- Коментарі українською
- Простий і зрозумілий UI

Після створення додай:
1. Реєстрацію гри в server/games/index.js
2. Роути в server/index.js
```

### Промпт 2: Створення простої HTML-гри

```
Створи просту HTML-гру "<назва>" для YP Games.

Вимоги:
- Жанр: <жанр>
- Один файл HTML, все inline (CSS + JS)
- Без сервера, без WebSocket
- Темна тема, акцентний колір #e94560
- Адаптивний дизайн
- Коментарі українською

Файл: simple-games/<game-id>.html
```

### Промпт 3: Додавання Electron функціоналу

```
Додай в Electron лаунчер функцію: <опис функції>

Поточна структура:
- electron/main.js — головний процес
- electron/preload.js — preload
- electron/launcher/ — UI лаунчера

Вимоги:
- Використовуй ipcMain/ipcRenderer
- Коментарі українською
- Обробка помилок
```

### Промпт 4: Рефакторинг існуючої гри

```
Рефакторинг гри "<назва>" для YP Games платформи.

Поточний стан: <опис>
Потрібно: <що змінити>

Правила:
- Збережи існуючу логіку
- Спрости код де можливо
- Додай коментарі українською
- Переконайся що Socket.IO події працюють
```

---

## 9. КОМАНДИ ДЛЯ ЗАПУСКУ

### Розробка

```bash
# Перейти в проєкт
cd c:\Users\User\game-proj\yp-games-launcher

# Встановити залежності (перший раз)
npm install

# Запустити сервер
npm run dev
# або
node server/index.js

# Сервер буде доступний на:
# http://localhost:3002 (локально)
# http://<local-ip>:3002 (по мережі)
```

### Git

```bash
# Переглянути статус
git status

# Додати зміни
git add .

# Закомітити
git commit -m "опис змін"

# Пуш на GitHub
git push origin main
```

### Гілки

```bash
# Створити нову гілку
git checkout -b feature/<назва>

# Переключитись на main
git checkout main

# Змерджити гілку
git merge feature/<назва>
```

---

## 10. ЧЕКЛІСТ ДЛЯ НОВОЇ ГРИ

### Перед початком
- [ ] Визначено жанр і механіку гри
- [ ] Визначено кількість гравців (мін/макс)
- [ ] Визначено тип: з сервером чи без

### Розробка (гра з сервером)
- [ ] Створено папку `server/games/<game-id>/`
- [ ] Створено `server/games/<game-id>/index.js`
- [ ] Створено `public/games/<game-id>/game.html`
- [ ] Створено `public/games/<game-id>/player.html`
- [ ] Створено CSS та JS файли
- [ ] Зареєстровано гру в `server/games/index.js`
- [ ] Додано роути в `server/index.js`
- [ ] Додано обкладинку `cover.png`

### Розробка (проста HTML-гра)
- [ ] Створено `simple-games/<game-id>.html`
- [ ] Все inline (CSS + JS)
- [ ] Додано обкладинку `cover-<game-id>.png`

### Тестування
- [ ] Сервер запускається без помилок
- [ ] Game View відкривається на ТВ
- [ ] Player View відкривається на телефоні
- [ ] Реєстрація гравців працює
- [ ] Ігрова логіка працює
- [ ] Reconnect працює

### Фінал
- [ ] Код закомічено і запушено
- [ ] Документацію оновлено
- [ ] `.gitignore` актуальний

---

## ІСТОРИЯ ЗМІН

| Дата | Зміни |
|------|-------|
| 2026-04-15 | Створено платформу, інтегровано quiz-game, підключено GitHub |

---

## КОНТАКТИ

- **GitHub:** https://github.com/conrys/YP_games
- **Розробник:** conrys
