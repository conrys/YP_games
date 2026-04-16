const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'win-unpacked');
const GAMES_DIR = path.join(DIST, 'games');

console.log('YP Games build\n');

console.log('Cleaning dist...');
fs.rmSync(path.join(ROOT, 'dist'), { recursive: true, force: true });

console.log('Running electron-builder...');
try {
  execSync('npx electron-builder --win --x64', {
    stdio: 'inherit',
    cwd: ROOT,
  });
} catch {
  console.error('electron-builder failed');
  process.exit(1);
}

if (!fs.existsSync(GAMES_DIR)) {
  fs.mkdirSync(GAMES_DIR, { recursive: true });
}

console.log('\nLauncher build is ready.');
console.log(`Output: ${path.relative(process.cwd(), DIST)}`);
console.log(`External games folder: ${path.relative(process.cwd(), GAMES_DIR)}`);
