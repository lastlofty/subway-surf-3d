# Subway Surf 3D

🇷🇺 [Русский](#-русский) · 🇬🇧 [English](#-english)

---

## 🇷🇺 Русский

3D-раннер в стиле Subway Surfers на чистом **Three.js**, упакованный в
десктоп-приложение через **Electron**. Бесконечный бег по трём дорожкам с
препятствиями, прыжками и подкатами.

### Возможности

- 🏃 Бесконечный 3D-раннер: смена дорожек, прыжки, подкаты
- 🌆 Процедурная генерация мира и препятствий (`src/world.js`)
- 🎮 Управление с клавиатуры
- 📦 GLTF-модели и текстуры (`assets/models`, `assets/textures`)
- 🖥 Сборка в `.exe` через `electron-packager`

### Стек

`Three.js` · `Electron` · `JavaScript (ES modules)`

### Запуск

```bash
npm install
npm start          # запуск в Electron
```

Для разработки в браузере есть dev-сервер:

```bash
node devserver.js
```

### Сборка приложения

```bash
npm run dist       # electron-packager → build/
```

### Структура

```
src/
├── main.js        — инициализация сцены, игровой цикл
├── world.js       — генерация мира и препятствий
├── player.js      — логика игрока (дорожки, прыжки, подкаты)
├── loaders.js     — загрузка GLTF-моделей и текстур
└── config.js      — параметры игры
assets/            — 3D-модели и текстуры
main.js            — Electron-процесс
index.html         — точка входа
```

---

## 🇬🇧 English

A Subway-Surfers-style 3D endless runner built with vanilla **Three.js** and
packaged as a desktop app with **Electron**. Run down three lanes dodging
obstacles, with jumps and slides.

### Features

- 🏃 Endless 3D runner: lane switching, jumps, slides
- 🌆 Procedural world and obstacle generation (`src/world.js`)
- 🎮 Keyboard controls
- 📦 GLTF models and textures (`assets/models`, `assets/textures`)
- 🖥 `.exe` build via `electron-packager`

### Stack

`Three.js` · `Electron` · `JavaScript (ES modules)`

### Run

```bash
npm install
npm start          # launch in Electron
```

For browser development there's a dev server:

```bash
node devserver.js
```

### Build

```bash
npm run dist       # electron-packager → build/
```

### Structure

```
src/
├── main.js        — scene init, game loop
├── world.js       — world & obstacle generation
├── player.js      — player logic (lanes, jumps, slides)
├── loaders.js     — GLTF model & texture loading
└── config.js      — game parameters
assets/            — 3D models & textures
main.js            — Electron main process
index.html         — entry point
```
