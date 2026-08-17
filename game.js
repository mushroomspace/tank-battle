// 坦克大战 - 纯前端实现 (Canvas 2D)
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const livesEl = document.getElementById('lives');
const enemyCountEl = document.getElementById('enemyCount');
const statusEl = document.getElementById('statusMsg');

const CELL = 40;
const COLS = 15;
const ROWS = 15;
const TILE_EMPTY = 0;
const TILE_BRICK = 1;
const TILE_STEEL = 2;

// 地图布局: S=钢墙(不可摧毁) B=砖墙(可摧毁) .=空地
const MAP_ROWS = [
  'SSSSSSSSSSSSSSS',
  'S.............S',
  'S.BB.B.B.B.BB.S',
  'S.B...B.B...B.S',
  'S.B.BBB.BBB.B.S',
  'S.............S',
  'S.BB.......BB.S',
  'S....B.B.B....S',
  'S.BB.......BB.S',
  'S.............S',
  'S.B.BBB.BBB.B.S',
  'S.B...B.B...B.S',
  'S.BB.B.B.B.BB.S',
  'S.............S',
  'SSSSSSSSSSSSSSS',
];

let tiles = [];

function buildTiles() {
  tiles = MAP_ROWS.map((row) =>
    row.split('').map((ch) => (ch === 'S' ? TILE_STEEL : ch === 'B' ? TILE_BRICK : TILE_EMPTY))
  );
}

function tileAt(col, row) {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return TILE_STEEL;
  return tiles[row][col];
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

const PLAYER_SPAWN = { x: 7 * CELL + 4, y: 13 * CELL + 4 };
const ENEMY_SPAWNS = [
  { x: 1 * CELL + 4, y: 1 * CELL + 4 },
  { x: 7 * CELL + 4, y: 1 * CELL + 4 },
  { x: 13 * CELL + 4, y: 1 * CELL + 4 },
];

const TANK_SIZE = CELL - 8;
const BULLET_SIZE = 6;

let bullets = [];
let player;
let enemies = [];
let enemiesToSpawn = 0;
let spawnTimer = 0;
let gameState = 'playing'; // playing | win | gameover
const keys = new Set();

function createTank(x, y, isPlayer) {
  return {
    x,
    y,
    w: TANK_SIZE,
    h: TANK_SIZE,
    dir: 'down',
    speed: isPlayer ? 2.2 : 1.4,
    isPlayer,
    cooldown: 0,
    alive: true,
    aiTimer: 0,
  };
}

function createBullet(tank) {
  const d = DIRS[tank.dir];
  const speed = 5;
  return {
    x: tank.x + tank.w / 2 - BULLET_SIZE / 2 + d.dx * (tank.w / 2),
    y: tank.y + tank.h / 2 - BULLET_SIZE / 2 + d.dy * (tank.h / 2),
    w: BULLET_SIZE,
    h: BULLET_SIZE,
    vx: d.dx * speed,
    vy: d.dy * speed,
    fromPlayer: tank.isPlayer,
    alive: true,
  };
}

function tankHitsWall(tank) {
  const left = Math.floor(tank.x / CELL);
  const right = Math.floor((tank.x + tank.w - 1) / CELL);
  const top = Math.floor(tank.y / CELL);
  const bottom = Math.floor((tank.y + tank.h - 1) / CELL);
  for (let r = top; r <= bottom; r++) {
    for (let c = left; c <= right; c++) {
      if (tileAt(c, r) !== TILE_EMPTY) return true;
    }
  }
  return false;
}

function tankHitsTank(tank, others) {
  for (const other of others) {
    if (other === tank || !other.alive) continue;
    if (rectsOverlap(tank, other)) return true;
  }
  return false;
}

function moveTank(tank, dir, allTanks) {
  const d = DIRS[dir];
  tank.dir = dir;
  const prevX = tank.x;
  const prevY = tank.y;
  tank.x += d.dx * tank.speed;
  tank.y += d.dy * tank.speed;
  if (tankHitsWall(tank) || tankHitsTank(tank, allTanks)) {
    tank.x = prevX;
    tank.y = prevY;
  }
}

function bulletBlockedByWall(bullet) {
  const col = Math.floor((bullet.x + bullet.w / 2) / CELL);
  const row = Math.floor((bullet.y + bullet.h / 2) / CELL);
  const tile = tileAt(col, row);
  if (tile === TILE_STEEL) return true;
  if (tile === TILE_BRICK) {
    tiles[row][col] = TILE_EMPTY;
    return true;
  }
  return false;
}

function resetGame() {
  buildTiles();
  player = createTank(PLAYER_SPAWN.x, PLAYER_SPAWN.y, true);
  player.lives = 3;
  enemies = [];
  enemiesToSpawn = 6;
  spawnTimer = 0;
  bullets = [];
  gameState = 'playing';
  statusEl.textContent = '';
  updateHud();
}

function trySpawnEnemy() {
  if (enemiesToSpawn <= 0) return;
  const activeSlots = ENEMY_SPAWNS.filter(
    (spawn) => !enemies.some((e) => e.alive && Math.abs(e.x - spawn.x) < CELL && Math.abs(e.y - spawn.y) < CELL)
  );
  if (activeSlots.length === 0) return;
  if (enemies.filter((e) => e.alive).length >= 4) return;
  const spawn = activeSlots[Math.floor(Math.random() * activeSlots.length)];
  const enemy = createTank(spawn.x, spawn.y, false);
  enemies.push(enemy);
  enemiesToSpawn--;
}

function updateHud() {
  livesEl.textContent = player.lives;
  const remaining = enemies.filter((e) => e.alive).length + enemiesToSpawn;
  enemyCountEl.textContent = remaining;
}

document.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === ' ') e.preventDefault();
});
document.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

function handlePlayerInput() {
  if (!player.alive) return;
  const allTanks = [player, ...enemies];
  if (keys.has('arrowup') || keys.has('w')) moveTank(player, 'up', allTanks);
  else if (keys.has('arrowdown') || keys.has('s')) moveTank(player, 'down', allTanks);
  else if (keys.has('arrowleft') || keys.has('a')) moveTank(player, 'left', allTanks);
  else if (keys.has('arrowright') || keys.has('d')) moveTank(player, 'right', allTanks);

  if (keys.has(' ') && player.cooldown <= 0) {
    bullets.push(createBullet(player));
    player.cooldown = 18;
  }
}

function updateEnemyAI(enemy, allTanks) {
  enemy.aiTimer--;
  if (enemy.aiTimer <= 0) {
    const dirs = Object.keys(DIRS);
    enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
    enemy.aiTimer = 30 + Math.floor(Math.random() * 40);
  }
  moveTank(enemy, enemy.dir, allTanks);
  if (enemy.cooldown <= 0 && Math.random() < 0.05) {
    bullets.push(createBullet(enemy));
    enemy.cooldown = 40;
  }
}

function updateBullets() {
  for (const bullet of bullets) {
    bullet.x += bullet.vx;
    bullet.y += bullet.vy;
    if (bullet.x < 0 || bullet.y < 0 || bullet.x > canvas.width || bullet.y > canvas.height) {
      bullet.alive = false;
      continue;
    }
    if (bulletBlockedByWall(bullet)) {
      bullet.alive = false;
      continue;
    }
    if (bullet.fromPlayer) {
      for (const enemy of enemies) {
        if (enemy.alive && rectsOverlap(bullet, enemy)) {
          enemy.alive = false;
          bullet.alive = false;
        }
      }
    } else {
      if (player.alive && rectsOverlap(bullet, player)) {
        bullet.alive = false;
        killPlayer();
      }
    }
  }
  bullets = bullets.filter((b) => b.alive);
}

function killPlayer() {
  player.lives--;
  if (player.lives <= 0) {
    player.alive = false;
    gameState = 'gameover';
    statusEl.textContent = '游戏结束 - 按 R 重新开始';
  } else {
    player.x = PLAYER_SPAWN.x;
    player.y = PLAYER_SPAWN.y;
  }
  updateHud();
}

function checkWin() {
  if (enemiesToSpawn <= 0 && enemies.every((e) => !e.alive) && gameState === 'playing') {
    gameState = 'win';
    statusEl.textContent = '你赢了! 按 R 重新开始';
  }
}

function update() {
  if (gameState !== 'playing') return;
  handlePlayerInput();
  if (player.cooldown > 0) player.cooldown--;

  const allTanks = [player, ...enemies];
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    if (enemy.cooldown > 0) enemy.cooldown--;
    updateEnemyAI(enemy, allTanks);
  }

  spawnTimer--;
  if (spawnTimer <= 0) {
    trySpawnEnemy();
    spawnTimer = 90;
  }

  updateBullets();
  checkWin();
  updateHud();
}

function drawTile(col, row, type) {
  const x = col * CELL;
  const y = row * CELL;
  if (type === TILE_BRICK) {
    ctx.fillStyle = '#b5651d';
    ctx.fillRect(x, y, CELL, CELL);
    ctx.strokeStyle = '#7a4213';
    ctx.strokeRect(x, y, CELL, CELL);
  } else if (type === TILE_STEEL) {
    ctx.fillStyle = '#888';
    ctx.fillRect(x, y, CELL, CELL);
    ctx.strokeStyle = '#555';
    ctx.strokeRect(x, y, CELL, CELL);
  }
}

function drawTank(tank, color) {
  if (!tank.alive) return;
  ctx.fillStyle = color;
  ctx.fillRect(tank.x, tank.y, tank.w, tank.h);
  ctx.fillStyle = '#222';
  const d = DIRS[tank.dir];
  const barrelLen = tank.w / 2 + 6;
  const cx = tank.x + tank.w / 2;
  const cy = tank.y + tank.h / 2;
  ctx.fillRect(cx - 2 + d.dx * (barrelLen / 2), cy - 2 + d.dy * (barrelLen / 2), 4, 4);
  ctx.strokeStyle = '#000';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + d.dx * barrelLen, cy + d.dy * barrelLen);
  ctx.stroke();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      drawTile(c, r, tiles[r][c]);
    }
  }
  drawTank(player, '#4caf50');
  for (const enemy of enemies) drawTank(enemy, '#e53935');
  ctx.fillStyle = '#ffeb3b';
  for (const bullet of bullets) {
    ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h);
  }
}

function loop() {
  if (keys.has('r')) resetGame();
  update();
  render();
  requestAnimationFrame(loop);
}

resetGame();
loop();
