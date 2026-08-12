"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const W = canvas.width;
const H = canvas.height;
const pageParams = new URLSearchParams(location.search);
const touchControlsEnabled = matchMedia("(pointer: coarse)").matches || pageParams.get("touch") === "1";
const fullscreenDisabled = pageParams.get("nofullscreen") === "1";
const FLOOR_Y = 606;
const WORLD_W = 5480;
const BACKGROUND_PARALLAX = 0.29;
const ROB_DEFEAT_TIME_SCALE = 0.38;
const ROB_DEFEAT_MUSIC_RATE = 0.6;

const musicTracks = {
  levelOne: createMusicTrack("music/level one.wav", 0.38, true),
  bossFight: createMusicTrack("music/boss fight.wav", 0.36, true),
  win: createMusicTrack("music/win.wav", 0.52, false),
  iceCream: createMusicTrack("music/ice cream.wav", 0.4, false),
};
let activeMusicKey = null;
let audioUnlocked = false;
let musicMuted = false;
let victoryFanfareFinished = false;
let victoryMusicFinished = false;

function createMusicTrack(src, volume, loop) {
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.volume = volume;
  audio.loop = loop;
  audio.preservesPitch = false;
  audio.webkitPreservesPitch = false;
  return audio;
}

function wantedMusicKey() {
  if (state.mode === "won") {
    if (!victoryFanfareFinished) return "win";
    return victoryMusicFinished ? null : "iceCream";
  }
  if (state.mode !== "playing") return null;
  return state.level === 2 ? "bossFight" : "levelOne";
}

function syncMusic() {
  if (!audioUnlocked) return;
  if (state.mode === "paused") {
    if (activeMusicKey) musicTracks[activeMusicKey].pause();
    return;
  }
  const wantedKey = wantedMusicKey();
  if (!wantedKey) {
    if (activeMusicKey) musicTracks[activeMusicKey].pause();
    activeMusicKey = null;
    return;
  }

  if (activeMusicKey !== wantedKey) {
    if (activeMusicKey) {
      musicTracks[activeMusicKey].pause();
      musicTracks[activeMusicKey].currentTime = 0;
    }
    activeMusicKey = wantedKey;
    musicTracks[wantedKey].currentTime = 0;
  }

  const track = musicTracks[wantedKey];
  track.muted = musicMuted;
  track.playbackRate = wantedKey === "bossFight" && state.timeScale < 1 ? ROB_DEFEAT_MUSIC_RATE : 1;
  if (track.paused) track.play().catch(() => {});
}

function unlockAudio() {
  if (!audioUnlocked) audioUnlocked = true;
  syncMusic();
}

function toggleMusicMute() {
  musicMuted = !musicMuted;
  for (const track of Object.values(musicTracks)) track.muted = musicMuted;
  state.message = musicMuted ? "MUSIC OFF" : "MUSIC ON";
  state.messageTimer = 1.3;
}

musicTracks.win.addEventListener("ended", () => {
  if (state.mode !== "won") return;
  victoryFanfareFinished = true;
  syncMusic();
});

musicTracks.iceCream.addEventListener("ended", () => {
  if (state.mode !== "won") return;
  victoryMusicFinished = true;
  syncMusic();
});

const sequenceInfo = {
  idle: { folder: "idle", prefix: "bin head-idle", count: 12, fps: 7, loop: true },
  run: { folder: "Run", prefix: "bin head-run", count: 15, fps: 16, loop: true },
  jump: { folder: "Jump", prefix: "bin head-jump", count: 11, fps: 13, loop: false },
  kick: { folder: "Kick", prefix: "bin head-kick", count: 6, fps: 15, loop: false },
};

const sprites = {};
let assetsLoaded = 0;
let assetsTotal = 0;

for (const [name, info] of Object.entries(sequenceInfo)) {
  sprites[name] = [];
  for (let i = 1; i <= info.count; i++) {
    assetsTotal++;
    const img = new Image();
    img.onload = img.onerror = () => assetsLoaded++;
    img.src = `${info.folder}/${info.prefix}${i}.png`;
    sprites[name].push(img);
  }
}

const enemySprite = new Image();
assetsTotal++;
enemySprite.onload = enemySprite.onerror = () => assetsLoaded++;
enemySprite.src = "nigel-farage-tv-wheels-evil.png";

const voteSprite = new Image();
assetsTotal++;
voteSprite.onload = voteSprite.onerror = () => assetsLoaded++;
voteSprite.src = "election-vote.png";

const clactonPanorama = new Image();
assetsTotal++;
clactonPanorama.onload = clactonPanorama.onerror = () => assetsLoaded++;
clactonPanorama.src = "clacton-seafront-panorama-v3.png?v=clacton-5";

const pollingBackground = new Image();
assetsTotal++;
pollingBackground.onload = pollingBackground.onerror = () => assetsLoaded++;
pollingBackground.src = "polling-station-background.png?v=polling-2";

const pollingCoatRack = new Image();
assetsTotal++;
pollingCoatRack.onload = pollingCoatRack.onerror = () => assetsLoaded++;
pollingCoatRack.src = "polling-coat-rack-game.png?v=coat-rack-1";

const titleBackground = new Image();
assetsTotal++;
titleBackground.onload = titleBackground.onerror = () => assetsLoaded++;
titleBackground.src = "count-binface-title-source.png?v=title-1";

const victoryBackground = new Image();
assetsTotal++;
victoryBackground.onload = victoryBackground.onerror = () => assetsLoaded++;
victoryBackground.src = "count-binface-election-victory-source.png?v=victory-1";

const robSequenceInfo = {
  idle: { folder: "Rob idle", prefix: "rob-idle-trimmed", count: 23, fps: 12, loop: true },
  walk: { folder: "rob walk", prefix: "rob-walk-trimmed", count: 24, fps: 14, loop: true },
  kick: { folder: "Rob kick", prefix: "rob-kick-trimmed", count: 14, fps: 16, loop: false },
  hit: { folder: "Rob Hit", prefix: "rob-hit_react-trimmed", count: 22, fps: 18, loop: false },
  kneel: { folder: "Rob Kneel Transparent", prefix: "rob-kneel", count: 25, fps: 12, loop: false },
};

const robSprites = {};
for (const [name, info] of Object.entries(robSequenceInfo)) {
  robSprites[name] = [];
  for (let i = 1; i <= info.count; i++) {
    assetsTotal++;
    const img = new Image();
    img.onload = img.onerror = () => assetsLoaded++;
    img.src = `${info.folder}/${info.prefix}${i}.png`;
    robSprites[name].push(img);
  }
}

const platforms = [
  { x: 0, y: FLOOR_Y, w: 1050, h: 114 },
  { x: 1170, y: FLOOR_Y, w: 950, h: 114 },
  { x: 2240, y: FLOOR_Y, w: 1030, h: 114 },
  { x: 3380, y: FLOOR_Y, w: 900, h: 114 },
  { x: 4400, y: FLOOR_Y, w: 1080, h: 114 },
  { x: 430, y: 488, w: 250, h: 28 },
  { x: 790, y: 414, w: 180, h: 28 },
  { x: 1370, y: 475, w: 270, h: 28 },
  { x: 1790, y: 397, w: 220, h: 28 },
  { x: 2440, y: 470, w: 270, h: 28 },
  { x: 2850, y: 385, w: 220, h: 28 },
  { x: 3520, y: 460, w: 250, h: 28 },
  { x: 3910, y: 370, w: 230, h: 28 },
  { x: 4520, y: 466, w: 280, h: 28 },
  { x: 4930, y: 388, w: 230, h: 28 },
];

const pollingPlatforms = [
  { x: 0, y: FLOOR_Y, w: W, h: H - FLOOR_Y },
  { x: W / 2 - 130, y: 430, w: 260, h: 28, bossAccess: true },
];

const ROB_DRAW_SIZE = 600;
const ROB_SOURCE_BASELINE = 330;
const ROB_MAX_HEALTH = 8;
const ROB_HIT_COOLDOWN = 0.9;
const ROB_PATROL_MIN = 260;
const ROB_PATROL_MAX = 1120;
const ROB_RACK_RETREAT_SPEED = 150;
const ROB_RACK_KICK_DISTANCE = 290;
const ROB_FLOOR_KICK_RANGE = 245;
const ROB_STOMP_THROW_SPEED = 650;
const ROB_STOMP_THROW_LIFT = -500;
const TV_STOMP_BOUNCE = -650;
const LEVEL_ONE_PLAYER = { drawSize: 184, w: 52, h: 112, jumpVelocity: -900, attackHeight: 75 };
const LEVEL_TWO_PLAYER = { drawSize: 320, w: 78, h: 190, jumpVelocity: -1000, attackHeight: 110 };

// Source-frame alpha bottoms. The run artwork was not vertically normalised, so
// grounding every frame to its actual lowest painted row prevents visible hover.
const PLAYER_FOOT_ROWS = {
  idle: [220, 220, 220, 220, 220, 220, 220, 220, 220, 220, 220, 220],
  run: [208, 207, 217, 220, 205, 211, 219, 218, 205, 216, 221, 209, 207, 218, 220],
};

function playerProfile(level = state.level) {
  return level === 2 ? LEVEL_TWO_PLAYER : LEVEL_ONE_PLAYER;
}

function applyPlayerProfile(player, level = state.level) {
  const profile = playerProfile(level);
  player.w = profile.w;
  player.h = profile.h;
}

const pickupPositions = [
  [530, 435], [860, 360], [1250, 545], [1490, 420], [1875, 343],
  [2330, 545], [2550, 415], [2940, 330], [3450, 545], [3640, 405],
  [4000, 315], [4480, 545], [4650, 410], [5020, 333], [5250, 545],
];

const enemyPositions = [920, 1540, 2020, 2640, 3180, 3730, 4230, 4710, 5140];
const ENEMY_EDGE_MARGIN = 44;

function promenadeAt(worldX) {
  return platforms.some(platform =>
    platform.y === FLOOR_Y && worldX >= platform.x && worldX <= platform.x + platform.w
  );
}

function enemyPatrolBounds(homeX) {
  const ground = platforms.find(platform =>
    platform.y === FLOOR_Y && homeX >= platform.x && homeX <= platform.x + platform.w
  );
  return {
    min: Math.max(homeX - 95, ground.x + ENEMY_EDGE_MARGIN),
    max: Math.min(homeX + 95, ground.x + ground.w - ENEMY_EDGE_MARGIN),
  };
}

const input = Object.create(null);
const pressed = Object.create(null);
const touchUi = {
  joystickPointer: null,
  joystickX: 0,
  actionPointers: new Map(),
};

const state = {
  mode: "title",
  level: 1,
  cameraX: 0,
  score: 0,
  cells: 0,
  time: 0,
  message: "",
  messageTimer: 0,
  shake: 0,
  player: null,
  pickups: [],
  enemies: [],
  particles: [],
  boss: null,
  gameComplete: false,
  timeScale: 1,
};

function resetGame() {
  state.mode = "playing";
  state.level = 1;
  state.cameraX = 0;
  state.score = 0;
  state.cells = 0;
  state.time = 0;
  state.message = "Reach the pier finish";
  state.messageTimer = 2.8;
  state.shake = 0;
  state.boss = null;
  state.gameComplete = false;
  state.timeScale = 1;
  victoryFanfareFinished = false;
  victoryMusicFinished = false;
  state.player = {
    x: 145, y: FLOOR_Y, prevY: FLOOR_Y, vx: 0, vy: 0,
    w: LEVEL_ONE_PLAYER.w, h: LEVEL_ONE_PLAYER.h, facing: 1, grounded: true,
    health: 5, invulnerable: 0, anim: "idle", animTime: 0,
    attack: null, attackTime: 0, attackHit: new Set(), attackAirborne: false, lastAttack: "kick", jumpBuffer: 0,
  };
  state.pickups = pickupPositions.map(([x, y], i) => ({ x, y, r: 18, taken: false, phase: i * 0.7 }));
  state.enemies = enemyPositions.map((x, i) => {
    const patrol = enemyPatrolBounds(x);
    return {
      id: i, x, y: FLOOR_Y, vx: i % 2 ? 44 : -44, w: 76, h: 98,
      health: i > 5 ? 3 : 2, alive: true, hurt: 0, contactSpent: false,
      phase: i * 0.9, wheelAngle: i * 0.75,
      patrolMin: patrol.min, patrolMax: patrol.max,
    };
  });
  state.particles = [];
}

function startPollingLevel() {
  state.level = 2;
  state.cameraX = 0;
  state.message = "LEVEL 2: KICK OR STOMP NIGEL'S TV HEAD";
  state.messageTimer = 4;
  state.enemies = [];
  state.timeScale = 1;
  state.player.x = 150;
  state.player.y = FLOOR_Y;
  state.player.prevY = FLOOR_Y;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.grounded = true;
  state.player.health = 5;
  state.player.invulnerable = 1;
  state.player.attack = null;
  state.player.attackTime = 0;
  state.player.attackAirborne = false;
  state.player.attackHit.clear();
  applyPlayerProfile(state.player, 2);
  state.boss = {
    x: 1050,
    y: FLOOR_Y,
    vx: -38,
    facing: -1,
    health: ROB_MAX_HEALTH,
    maxHealth: ROB_MAX_HEALTH,
    state: "walk",
    animTime: 0,
    attackCooldown: 4.5,
    attackHit: false,
    headInvulnerable: 0,
    rackSide: 0,
    rackKick: false,
    rackCampTimer: 0,
    defeated: false,
    defeatTimer: 0,
  };
}

function activePlatforms() {
  return state.level === 2 ? pollingPlatforms : platforms;
}

function playerStandingOnRack(player) {
  const rack = pollingPlatforms.find(platform => platform.bossAccess);
  return Boolean(
    state.level === 2 && player.grounded && Math.abs(player.y - rack.y) <= 2 &&
    player.x >= rack.x && player.x <= rack.x + rack.w
  );
}

function robBodyHitbox() {
  const rob = state.boss;
  if (!rob) return null;
  const kneeling = rob.state === "kneel";
  return {
    x: rob.x,
    y: FLOOR_Y,
    w: kneeling ? 204 : 228,
    h: kneeling ? 228 : 378,
  };
}

function robHeadHitbox() {
  const rob = state.boss;
  if (!rob) return null;
  if (rob.state === "kneel") return { x: rob.x + rob.facing * 6, y: 449, w: 120, h: 114 };
  return { x: rob.x, y: 317, w: 134, h: 144 };
}

function robKickHitbox() {
  const rob = state.boss;
  if (!rob) return null;
  const clearingRack = rob.rackKick;
  return {
    x: rob.x + rob.facing * (clearingRack ? 156 : 126),
    y: clearingRack ? 569 : FLOOR_Y,
    w: clearingRack ? 264 : 180,
    h: clearingRack ? 222 : 204,
  };
}

function damageRob(amount, source) {
  const rob = state.boss;
  if (!rob || rob.defeated || rob.headInvulnerable > 0) return false;
  rob.health = Math.max(0, rob.health - amount);
  rob.headInvulnerable = ROB_HIT_COOLDOWN;
  rob.vx = 0;
  rob.animTime = 0;
  state.score += source === "stomp" ? 300 : 200 * amount;
  state.shake = 0.22;
  spawnBurst(rob.x, robHeadHitbox().y - 55, source === "stomp" ? "#f6d776" : "#8de4ff", 16);
  if (rob.health === 0) {
    rob.defeated = true;
    rob.state = "kneel";
    rob.defeatTimer = 0;
    state.score += 2500;
    state.message = "NIGEL DEFEATED";
    state.messageTimer = 3;
    state.timeScale = ROB_DEFEAT_TIME_SCALE;
  } else {
    rob.state = "hit";
  }
  return true;
}

function damageEnemy(enemy, amount, source, direction) {
  if (!enemy || !enemy.alive) return false;
  enemy.health -= amount;
  enemy.hurt = 0.25;
  enemy.vx = (direction || 1) * (source === "stomp" ? 170 : 230);
  state.score += source === "stomp" ? 200 : 100;
  state.shake = source === "stomp" ? 0.16 : 0.12;
  spawnBurst(enemy.x, enemy.y - enemy.h, source === "stomp" ? "#8de4ff" : "#d8ff5f", source === "stomp" ? 14 : 10);
  if (enemy.health <= 0) {
    enemy.alive = false;
    state.score += 250;
    spawnBurst(enemy.x, enemy.y - 30, "#ff8f5c", 18);
  }
  return true;
}

function startAttack() {
  const p = state.player;
  if (p.attack) return false;
  p.attack = "kick";
  p.attackAirborne = !p.grounded;
  p.lastAttack = "kick";
  p.attackTime = 0;
  p.attackHit.clear();
  if (p.grounded) p.vx *= 0.25;
  return true;
}

function overlap(a, b) {
  return a.x - a.w / 2 < b.x + b.w / 2 &&
    a.x + a.w / 2 > b.x - b.w / 2 &&
    a.y - a.h < b.y && a.y > b.y - b.h;
}

function spawnBurst(x, y, color, count = 9) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 70 + Math.random() * 150;
    state.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 50, life: 0.55 + Math.random() * 0.35, color });
  }
}

function hurtPlayer(fromX, knockback = 280, lift = -330) {
  const p = state.player;
  if (p.invulnerable > 0) return;
  p.health = state.level === 2 ? p.health - 1 : Math.max(1, p.health - 1);
  if (p.health <= 0) {
    p.health = 0;
    state.mode = "lost";
    state.message = "NIGEL KNOCKED BIN HEAD OFFLINE";
    return;
  }
  p.invulnerable = 1.2;
  p.vx = p.x < fromX ? -knockback : knockback;
  p.vy = lift;
  p.grounded = false;
  state.shake = 0.25;
  spawnBurst(p.x, p.y - 58, "#ffcb5c", 12);
}

function setRobState(nextState) {
  const rob = state.boss;
  if (!rob || rob.state === nextState) return;
  rob.state = nextState;
  rob.animTime = 0;
  rob.attackHit = false;
}

function updateRob(dt, player) {
  const rob = state.boss;
  if (!rob) return;
  rob.headInvulnerable = Math.max(0, rob.headInvulnerable - dt);
  rob.animTime += dt;

  if (rob.defeated) {
    rob.defeatTimer += dt;
    if (rob.defeatTimer >= robSequenceInfo.kneel.count / robSequenceInfo.kneel.fps + 0.45) {
      state.gameComplete = true;
      state.timeScale = 1;
      state.mode = "won";
    }
    return;
  }

  rob.attackCooldown = Math.max(0, rob.attackCooldown - dt);
  const distance = Math.abs(player.x - rob.x);
  const playerOnRack = playerStandingOnRack(player);
  rob.rackCampTimer = playerOnRack ? rob.rackCampTimer + dt : 0;
  const rackCamping = playerOnRack;
  const playerFacing = player.x < rob.x ? -1 : 1;

  if (rob.state === "hit") {
    if (rob.animTime >= robSequenceInfo.hit.count / robSequenceInfo.hit.fps) {
      rob.attackCooldown = Math.max(rob.attackCooldown, 0.7);
      setRobState("idle");
    }
  } else if (rob.state === "kick") {
    const active = rob.animTime >= 0.3 && rob.animTime <= 0.62;
    if (active && !rob.attackHit && overlap(player, robKickHitbox())) {
      rob.attackHit = true;
      hurtPlayer(rob.x, rob.rackKick ? 720 : 280, rob.rackKick ? -440 : -330);
    }
    if (rob.animTime >= robSequenceInfo.kick.count / robSequenceInfo.kick.fps) {
      rob.attackCooldown = 1.25;
      rob.rackKick = false;
      setRobState("idle");
    }
  } else if (!player.grounded) {
    // Do not replace Nigel's current decision just because Bin Head jumps. Walking
    // (including a backwards rack retreat) keeps its velocity and facing until
    // the player lands; idle remains idle. Kick/hit states finish above.
    if (rob.state === "walk") {
      rob.x = Math.max(ROB_PATROL_MIN, Math.min(ROB_PATROL_MAX, rob.x + rob.vx * dt));
    }
  } else if (rackCamping) {
    // Lock to one side and retreat to a stable range before kicking upward.
    if (rob.rackSide === 0) rob.rackSide = rob.x >= player.x ? 1 : -1;
    rob.attackCooldown = 0;
    const targetX = Math.max(ROB_PATROL_MIN, Math.min(ROB_PATROL_MAX, player.x + rob.rackSide * ROB_RACK_KICK_DISTANCE));
    const delta = targetX - rob.x;
    rob.facing = playerFacing;
    if (Math.abs(delta) > 9) {
      rob.vx = Math.sign(delta) * ROB_RACK_RETREAT_SPEED;
      rob.x = Math.max(ROB_PATROL_MIN, Math.min(ROB_PATROL_MAX, rob.x + rob.vx * dt));
      setRobState("walk");
    } else {
      rob.x = targetX;
      rob.vx = 0;
      if (rob.attackCooldown === 0) {
        rob.rackKick = true;
        setRobState("kick");
      } else {
        setRobState("idle");
      }
    }
  } else if (rob.attackCooldown === 0 && player.y > 430 && distance < ROB_FLOOR_KICK_RANGE) {
    rob.rackSide = 0;
    rob.rackKick = false;
    rob.facing = playerFacing;
    rob.vx = 0;
    setRobState("kick");
  } else if (distance > 220) {
    rob.rackSide = 0;
    const targetDirection = playerFacing;
    rob.facing = playerFacing;
    rob.vx = targetDirection * 64;
    const nextX = rob.x + rob.vx * dt;
    if (nextX <= ROB_PATROL_MIN) {
      rob.x = ROB_PATROL_MIN;
      rob.vx = 64;
    } else if (nextX >= ROB_PATROL_MAX) {
      rob.x = ROB_PATROL_MAX;
      rob.vx = -64;
    } else {
      rob.x = nextX;
    }
    setRobState("walk");
  } else {
    rob.rackSide = 0;
    rob.facing = playerFacing;
    rob.vx = 0;
    setRobState("idle");
  }
}

function update(dt) {
  if (pressed.Enter && (state.mode === "title" || state.mode === "lost" || state.mode === "won")) resetGame();
  if (pressed.KeyR && state.mode !== "title") resetGame();
  if (pressed.KeyP && (state.mode === "playing" || state.mode === "paused")) {
    state.mode = state.mode === "playing" ? "paused" : "playing";
  }
  if (state.mode !== "playing") {
    clearPressed();
    return;
  }

  dt *= state.timeScale;

  state.time += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.shake = Math.max(0, state.shake - dt);
  const p = state.player;
  p.prevY = p.y;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.jumpBuffer = Math.max(0, (p.jumpBuffer || 0) - dt);

  const left = input.ArrowLeft || input.KeyA;
  const right = input.ArrowRight || input.KeyD;
  const jump = pressed.Space || pressed.ArrowUp || pressed.KeyW;
  if (jump) p.jumpBuffer = 0.16;
  if ((pressed.KeyK || pressed.KeyZ || pressed.KeyJ || pressed.KeyX || pressed.KeyB) && !p.attack) startAttack();

  if (p.attack) {
    p.attackTime += dt;
    const duration = 0.48;
    const activeStart = duration * 0.25;
    const activeEnd = duration * 0.72;
    if (p.attackTime >= activeStart && p.attackTime <= activeEnd) {
      const reach = 92;
      const profile = playerProfile();
      const attackHeight = p.attackAirborne ? profile.attackHeight * 0.85 : profile.attackHeight;
      const attackBottom = p.attackAirborne ? p.y + p.h * 0.12 : p.y - (state.level === 2 ? p.h * 0.48 : 58);
      const hitbox = { x: p.x + p.facing * (p.w / 2 + reach / 2), y: attackBottom, w: reach, h: attackHeight };
      if (state.level === 1) {
        for (const enemy of state.enemies) {
          if (!enemy.alive || p.attackHit.has(enemy.id) || !overlap(hitbox, enemy)) continue;
          p.attackHit.add(enemy.id);
          damageEnemy(enemy, 2, "kick", p.facing);
        }
      } else if (state.boss && !state.boss.defeated) {
        const head = robHeadHitbox();
        const overlapsHead = overlap(hitbox, head);
        if (overlapsHead) {
          if (!p.attackHit.has("rob-head")) {
            p.attackHit.add("rob-head");
            damageRob(2, "attack");
          }
        } else if (!p.attackHit.has("rob-body") && overlap(hitbox, robBodyHitbox())) {
          p.attackHit.add("rob-body");
          state.message = "ONLY NIGEL'S TV HEAD IS VULNERABLE";
          state.messageTimer = 1.4;
        }
      }
    }
    if (p.attackTime >= duration) {
      p.attack = null;
      p.attackTime = 0;
      p.attackAirborne = false;
    }
  } else {
    const target = ((right ? 1 : 0) - (left ? 1 : 0)) * 285;
    const accel = p.grounded ? 1900 : 1050;
    p.vx += Math.max(-accel * dt, Math.min(accel * dt, target - p.vx));
    if (target === 0 && p.grounded) p.vx *= Math.pow(0.0008, dt);
    if (target !== 0) p.facing = Math.sign(target);
  }

  if (p.jumpBuffer > 0 && p.grounded && !p.attack) {
    p.vy = playerProfile().jumpVelocity;
    p.grounded = false;
    p.animTime = 0;
    p.jumpBuffer = 0;
  }

  p.vy += 1750 * dt;
  p.x += p.vx * dt;
  const worldRight = state.level === 2 ? W - 30 : WORLD_W - 30;
  p.x = Math.max(30, Math.min(worldRight, p.x));
  p.y += p.vy * dt;
  p.grounded = false;

  if (p.vy >= 0) {
    let landingY = Infinity;
    let stompedTarget = false;
    if (state.level === 1) {
      for (const enemy of state.enemies) {
        if (!enemy.alive) continue;
        const headTop = enemy.y - enemy.h;
        const withinHead = p.x + p.w * 0.28 > enemy.x - enemy.w * 0.42 && p.x - p.w * 0.28 < enemy.x + enemy.w * 0.42;
        const crossedHead = p.prevY <= headTop + 3 && p.y >= headTop;
        if (!withinHead || !crossedHead) continue;
        const bounceDirection = Math.sign(p.x - enemy.x) || Math.sign(p.vx) || 1;
        p.y = headTop;
        p.vy = TV_STOMP_BOUNCE;
        p.invulnerable = Math.max(p.invulnerable, 0.25);
        stompedTarget = true;
        damageEnemy(enemy, 1, "stomp", bounceDirection);
        break;
      }
    }
    if (state.level === 2 && state.boss && !state.boss.defeated) {
      const head = robHeadHitbox();
      const headTop = head.y - head.h;
      const withinHead = p.x + p.w * 0.25 > head.x - head.w / 2 && p.x - p.w * 0.25 < head.x + head.w / 2;
      const crossedHead = p.prevY <= headTop + 3 && p.y >= headTop;
      if (withinHead && crossedHead) {
        const throwDirection = Math.sign(p.x - state.boss.x) || Math.sign(p.vx) || -state.boss.facing || 1;
        p.y = headTop;
        p.x += throwDirection * 14;
        p.vx = throwDirection * ROB_STOMP_THROW_SPEED;
        p.vy = ROB_STOMP_THROW_LIFT;
        p.invulnerable = Math.max(p.invulnerable, 0.5);
        stompedTarget = true;
        damageRob(1, "stomp");
      }
    }
    for (const platform of activePlatforms()) {
      const withinX = p.x + p.w * 0.35 > platform.x && p.x - p.w * 0.35 < platform.x + platform.w;
      const crossedTop = p.prevY <= platform.y + 2 && p.y >= platform.y;
      if (withinX && crossedTop && platform.y < landingY) landingY = platform.y;
    }
    if (!stompedTarget && landingY < Infinity) {
      p.y = landingY;
      p.vy = 0;
      p.grounded = true;
    }
  }

  if (p.jumpBuffer > 0 && p.grounded && !p.attack) {
    p.vy = playerProfile().jumpVelocity;
    p.grounded = false;
    p.animTime = 0;
    p.jumpBuffer = 0;
  }

  if (p.y > H + 180) {
    p.health--;
    if (p.health <= 0) state.mode = "lost";
    else {
      const safeX = state.level === 2 ? 150 : p.x >= 4400 ? 4480 : p.x >= 3380 ? 3470 : p.x >= 2240 ? 2330 : p.x >= 1170 ? 1250 : 145;
      p.x = safeX;
      p.y = FLOOR_Y;
      p.vx = 0;
      p.vy = 0;
      p.grounded = true;
      p.invulnerable = 1.5;
      state.message = state.level === 2 ? "BACK INTO THE POLLING HALL" : "Mind the crusher pits!";
      state.messageTimer = 1.8;
    }
  }

  const nextAnim = p.attack || (!p.grounded ? "jump" : Math.abs(p.vx) > 40 ? "run" : "idle");
  if (p.anim !== nextAnim) {
    p.anim = nextAnim;
    p.animTime = 0;
  } else p.animTime += dt;

  for (const pickup of state.level === 1 ? state.pickups : []) {
    if (pickup.taken) continue;
    const dx = pickup.x - p.x;
    const dy = pickup.y - (p.y - 55);
    if (dx * dx + dy * dy < 48 * 48) {
      pickup.taken = true;
      state.cells++;
      state.score += 150;
      if (p.health < 5) p.health++;
      spawnBurst(pickup.x, pickup.y, "#ffd166", 12);
      if (state.cells === state.pickups.length) {
        state.message = "All votes collected!";
        state.messageTimer = 2.4;
      }
    }
  }

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    const previousX = enemy.x;
    const nextX = enemy.x + enemy.vx * dt;
    if (nextX <= enemy.patrolMin) {
      enemy.x = enemy.patrolMin;
      enemy.vx = Math.abs(enemy.vx || 44);
    } else if (nextX >= enemy.patrolMax) {
      enemy.x = enemy.patrolMax;
      enemy.vx = -Math.abs(enemy.vx || 44);
    } else {
      enemy.x = nextX;
    }
    enemy.wheelAngle = (enemy.wheelAngle + (enemy.x - previousX) / 11) % (Math.PI * 2);
    enemy.vx *= Math.pow(0.985, dt * 60);
    if (Math.abs(enemy.vx) < 32) enemy.vx = Math.sign(enemy.vx || (p.x - enemy.x)) * 44;
    if (!p.attack && !enemy.contactSpent && overlap(p, enemy)) {
      enemy.contactSpent = true;
      hurtPlayer(enemy.x);
      enemy.vx = p.x < enemy.x ? 190 : -190;
      enemy.hurt = 0.35;
    }
  }

  if (state.level === 2) updateRob(dt, p);

  for (const particle of state.particles) {
    particle.life -= dt;
    particle.vy += 430 * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter(particle => particle.life > 0);

  if (state.level === 1 && p.x > 5360) {
    state.score += p.health * 300 + state.cells * 75;
    startPollingLevel();
    clearPressed();
    return;
  }

  const cameraTarget = state.level === 2 ? 0 : Math.max(0, Math.min(WORLD_W - W, p.x - W * 0.38));
  state.cameraX += (cameraTarget - state.cameraX) * Math.min(1, dt * 6);
  clearPressed();
}

function clearPressed() {
  for (const code of Object.keys(pressed)) delete pressed[code];
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBackground(cameraX) {
  if (clactonPanorama.complete && clactonPanorama.naturalWidth) {
    const maxScroll = clactonPanorama.naturalWidth - W;
    const parallaxX = Math.min(maxScroll, cameraX * BACKGROUND_PARALLAX);
    ctx.drawImage(clactonPanorama, parallaxX, 0, W, H, 0, 0, W, H);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#58a9df");
    sky.addColorStop(0.55, "#bce5ed");
    sky.addColorStop(1, "#e9c784");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#2f9fba";
    ctx.fillRect(0, 330, W, 210);
  }

  // The breaks in the promenade are plain dark drop shafts.
  ctx.fillStyle = "#05090d";
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.fillStyle = "#0a1117";
  ctx.fillRect(0, FLOOR_Y + 10, W, H - FLOOR_Y - 10);
  ctx.fillStyle = "#101a21";
  ctx.fillRect(0, FLOOR_Y + 42, W, H - FLOOR_Y - 42);
  ctx.fillStyle = "#020406";
  ctx.fillRect(0, FLOOR_Y, W, 7);
}

function drawPollingBackground() {
  if (pollingBackground.complete && pollingBackground.naturalWidth) {
    ctx.drawImage(pollingBackground, 0, 0, W, H);
  } else {
    ctx.fillStyle = "#d7c29a";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#31545a";
    ctx.fillRect(0, 390, W, 130);
    ctx.fillStyle = "#b8793f";
    ctx.fillRect(0, 520, W, 116);
    ctx.fillStyle = "#18232c";
    ctx.fillRect(0, 636, W, H - 636);
  }
}

function drawPromenadePlatform(p, cameraX) {
  const x = Math.round(p.x - cameraX);
  const y = p.y;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, p.w, p.h);
  ctx.clip();

  // Dark blockwork seawall, matching the wall along the panorama.
  ctx.fillStyle = "#18232c";
  ctx.fillRect(x, y + 35, p.w, p.h - 35);
  for (let row = 0; y + 39 + row * 22 < y + p.h; row++) {
    const brickY = y + 39 + row * 22;
    const offset = row % 2 ? -36 : 0;
    for (let brick = offset; brick < p.w; brick += 72) {
      const shade = (row + Math.floor((brick + 36) / 72)) % 3;
      ctx.fillStyle = shade === 0 ? "#35434b" : shade === 1 ? "#2c3942" : "#3d4950";
      ctx.fillRect(x + brick + 3, brickY, 66, 17);
      ctx.fillStyle = "#526069";
      ctx.fillRect(x + brick + 5, brickY + 2, 60, 2);
      ctx.fillStyle = "#111a21";
      ctx.fillRect(x + brick + 3, brickY + 17, 66, 3);
    }
  }

  // Warm promenade slabs with chunky, deliberately pixelated joints.
  ctx.fillStyle = "#c58d55";
  ctx.fillRect(x, y, p.w, 35);
  ctx.fillStyle = "#ffe0a0";
  ctx.fillRect(x, y, p.w, 4);
  ctx.fillStyle = "#e7b96f";
  ctx.fillRect(x, y + 4, p.w, 4);
  for (let row = 0; row < 2; row++) {
    const slabY = y + 9 + row * 12;
    const offset = row % 2 ? -24 : 0;
    for (let slab = offset; slab < p.w; slab += 48) {
      const shade = (row + Math.floor((slab + 24) / 48)) % 3;
      ctx.fillStyle = shade === 0 ? "#dba766" : shade === 1 ? "#cf985b" : "#e2ae6b";
      ctx.fillRect(x + slab + 2, slabY, 44, 9);
      ctx.fillStyle = "#f2c47d";
      ctx.fillRect(x + slab + 4, slabY + 1, 38, 2);
    }
  }
  ctx.fillStyle = "#76513e";
  ctx.fillRect(x, y + 31, p.w, 4);
  ctx.fillStyle = "#a76b45";
  ctx.fillRect(x, y + 35, p.w, 3);

  // Recessed iron drainage grates repeat in world space, not screen space.
  const firstDrain = Math.ceil((p.x + 100) / 260) * 260;
  for (let drain = firstDrain; drain < p.x + p.w - 30; drain += 260) {
    const drainX = Math.round(drain - cameraX);
    ctx.fillStyle = "#27343b";
    ctx.fillRect(drainX, y + 15, 28, 7);
    ctx.fillStyle = "#607079";
    for (let bar = 3; bar < 27; bar += 6) ctx.fillRect(drainX + bar, y + 16, 2, 5);
  }
  ctx.restore();

  // Solid end caps make every water gap read as a real break in the seawall.
  ctx.fillStyle = "#101820";
  ctx.fillRect(x, y + 35, 6, p.h - 35);
  ctx.fillRect(x + p.w - 6, y + 35, 6, p.h - 35);
  ctx.fillStyle = "#53616a";
  ctx.fillRect(x + 6, y + 39, 3, p.h - 39);
  ctx.fillRect(x + p.w - 9, y + 39, 3, p.h - 39);
}

function drawPierPlatform(p, cameraX) {
  const x = Math.round(p.x - cameraX);
  const y = p.y;

  // Shadow and iron fascia beneath the timber deck.
  ctx.fillStyle = "#14232d";
  ctx.fillRect(x + 3, y + 20, p.w - 6, 10);
  ctx.fillStyle = "#314651";
  ctx.fillRect(x + 5, y + 21, p.w - 10, 3);

  // Individual sunlit boards, using the background's honey-brown palette.
  ctx.fillStyle = "#6f422d";
  ctx.fillRect(x, y, p.w, 21);
  ctx.fillStyle = "#ffe09a";
  ctx.fillRect(x, y, p.w, 4);
  ctx.fillStyle = "#d99d55";
  ctx.fillRect(x, y + 4, p.w, 4);
  for (let plank = 0; plank < p.w; plank += 32) {
    const shade = Math.floor(plank / 32) % 3;
    ctx.fillStyle = shade === 0 ? "#b66f3d" : shade === 1 ? "#c27d43" : "#a96038";
    ctx.fillRect(x + plank + 2, y + 8, Math.min(28, p.w - plank - 2), 11);
    ctx.fillStyle = "#e3a15b";
    ctx.fillRect(x + plank + 4, y + 9, Math.min(23, p.w - plank - 4), 2);
  }
  ctx.fillStyle = "#392c2b";
  ctx.fillRect(x, y + 19, p.w, 3);

  // Pixel-art rivets and compact iron brackets under the platform.
  for (let support = 10; support < p.w - 8; support += 54) {
    const sx = x + support;
    ctx.fillStyle = "#17252e";
    ctx.fillRect(sx, y + 24, 7, 19);
    ctx.fillStyle = "#52636b";
    ctx.fillRect(sx + 2, y + 25, 2, 15);
    ctx.fillStyle = "#263a44";
    ctx.fillRect(sx + 7, y + 27, 6, 5);
    ctx.fillRect(sx + 13, y + 32, 6, 5);
    ctx.fillRect(sx + 19, y + 37, 6, 5);
    ctx.fillStyle = "#d4a35c";
    ctx.fillRect(sx + 2, y + 25, 3, 3);
  }

  // Small red-and-cream seaside pennants tie into the pier roofs and finish arch.
  for (let flag = 24, index = 0; flag < p.w - 10; flag += 48, index++) {
    ctx.fillStyle = index % 2 ? "#f4d48b" : "#d9504c";
    ctx.beginPath();
    ctx.moveTo(x + flag, y + 27);
    ctx.lineTo(x + flag + 8, y + 37);
    ctx.lineTo(x + flag + 16, y + 27);
    ctx.fill();
  }

  ctx.fillStyle = "#0d171d";
  ctx.fillRect(x, y + 20, 5, 12);
  ctx.fillRect(x + p.w - 5, y + 20, 5, 12);
}

function drawPlatforms(cameraX) {
  for (const p of platforms) {
    const x = p.x - cameraX;
    if (x > W || x + p.w < 0) continue;
    if (p.y === FLOOR_Y) drawPromenadePlatform(p, cameraX);
    else drawPierPlatform(p, cameraX);
  }
}

function drawPollingPlatforms() {
  const platform = pollingPlatforms.find(item => item.bossAccess);
  const x = platform.x;
  const y = platform.y;

  if (pollingCoatRack.complete && pollingCoatRack.naturalWidth) {
    ctx.drawImage(pollingCoatRack, x - 17, y, 294, FLOOR_Y - y);
    return;
  }

  // A broad, standable cloakroom rack in the centre of the polling hall.
  ctx.fillStyle = "#18272f";
  ctx.fillRect(x - 5, y + 17, platform.w + 10, 10);
  ctx.fillStyle = "#633d2b";
  ctx.fillRect(x, y, platform.w, 19);
  ctx.fillStyle = "#f0c16f";
  ctx.fillRect(x, y, platform.w, 4);
  ctx.fillStyle = "#a96639";
  ctx.fillRect(x + 4, y + 6, platform.w - 8, 9);
  ctx.fillStyle = "#dc9852";
  ctx.fillRect(x + 7, y + 7, platform.w - 14, 2);

  // Brass hooks and triangular hangers make the platform read as a coat rack.
  ctx.strokeStyle = "#d9ad55";
  ctx.lineWidth = 4;
  for (let hookX = x + 28; hookX < x + platform.w - 20; hookX += 46) {
    ctx.beginPath();
    ctx.moveTo(hookX, y + 17);
    ctx.lineTo(hookX, y + 35);
    ctx.lineTo(hookX - 12, y + 47);
    ctx.lineTo(hookX + 12, y + 47);
    ctx.lineTo(hookX, y + 35);
    ctx.stroke();
    ctx.fillStyle = "#fff0ae";
    ctx.fillRect(hookX - 2, y + 18, 4, 5);
  }

  // Chunky pixel coats hang below the standable rail.
  const coats = [
    { x: x + 12, w: 48, h: 96, color: "#304e60", trim: "#4f7685" },
    { x: x + 59, w: 46, h: 112, color: "#743f45", trim: "#a45a59" },
    { x: x + 104, w: 50, h: 91, color: "#8b6637", trim: "#c0924e" },
    { x: x + 153, w: 45, h: 108, color: "#3f6258", trim: "#659080" },
    { x: x + 197, w: 50, h: 98, color: "#303e59", trim: "#526785" },
  ];
  for (const coat of coats) {
    const top = y + 48;
    ctx.fillStyle = "#17242b";
    ctx.fillRect(coat.x - 3, top + 8, coat.w + 6, coat.h - 5);
    ctx.fillStyle = coat.color;
    ctx.fillRect(coat.x, top, coat.w, coat.h);
    ctx.fillRect(coat.x - 8, top + 16, 10, 45);
    ctx.fillRect(coat.x + coat.w - 2, top + 16, 10, 45);
    ctx.fillStyle = coat.trim;
    ctx.fillRect(coat.x + 4, top + 4, coat.w - 8, 5);
    ctx.fillRect(coat.x + coat.w / 2 - 2, top + 12, 4, coat.h - 19);
    ctx.fillStyle = "#d9ad55";
    ctx.fillRect(coat.x + coat.w / 2 + 5, top + 28, 4, 4);
    ctx.fillRect(coat.x + coat.w / 2 + 5, top + 49, 4, 4);
  }

  // Slim timber uprights and broad feet keep the rack visually grounded.
  for (const postX of [x + 4, x + platform.w - 13]) {
    ctx.fillStyle = "#17242b";
    ctx.fillRect(postX - 3, y + 20, 15, FLOOR_Y - y - 20);
    ctx.fillStyle = "#71452d";
    ctx.fillRect(postX, y + 22, 9, FLOOR_Y - y - 28);
    ctx.fillStyle = "#b7763e";
    ctx.fillRect(postX + 2, y + 24, 3, FLOOR_Y - y - 34);
    ctx.fillStyle = "#18272f";
    ctx.fillRect(postX - 10, FLOOR_Y - 9, 29, 9);
    ctx.fillStyle = "#d9ad55";
    ctx.fillRect(postX - 5, FLOOR_Y - 9, 19, 3);
  }
}

function robFrameFor(rob) {
  const info = robSequenceInfo[rob.state];
  let index = Math.floor(rob.animTime * info.fps);
  if (info.loop) index %= info.count;
  else index = Math.min(info.count - 1, index);
  return robSprites[rob.state][index];
}

function drawRob() {
  const rob = state.boss;
  if (!rob) return;
  const img = robFrameFor(rob);
  const drawTop = FLOOR_Y - (ROB_SOURCE_BASELINE / 384) * ROB_DRAW_SIZE;
  ctx.save();
  ctx.translate(Math.round(rob.x), 0);
  ctx.scale(rob.facing, 1);
  if (img && img.complete && img.naturalWidth) {
    ctx.drawImage(img, -ROB_DRAW_SIZE / 2, drawTop, ROB_DRAW_SIZE, ROB_DRAW_SIZE);
  } else {
    ctx.fillStyle = "#3a3532";
    ctx.fillRect(-90, FLOOR_Y - 315, 180, 315);
  }
  ctx.restore();

  if (!rob.defeated) {
    const head = robHeadHitbox();
    const top = head.y - head.h;
    const left = head.x - head.w / 2;
    const pulse = Math.floor(state.time * 5) % 2 ? "#f6d776" : "#fff0ae";
    ctx.fillStyle = pulse;
    ctx.fillRect(left - 7, top - 7, 24, 4);
    ctx.fillRect(left - 7, top - 7, 4, 24);
    ctx.fillRect(left + head.w - 17, top - 7, 24, 4);
    ctx.fillRect(left + head.w + 3, top - 7, 4, 24);
  }
}

function drawPickup(item, cameraX) {
  const x = item.x - cameraX;
  const y = item.y + Math.sin(state.time * 3 + item.phase) * 7;
  if (x < -50 || x > W + 50 || item.taken) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 2.4 + item.phase) * 0.035);
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 16;
  if (voteSprite.complete && voteSprite.naturalWidth) {
    const size = 78;
    ctx.drawImage(voteSprite, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = "#25456c";
    roundedRect(-22, -20, 44, 40, 5);
    ctx.fill();
    ctx.fillStyle = "#fff0c2";
    ctx.fillRect(-9, -30, 18, 22);
  }
  ctx.restore();
}

function drawEnemy(enemy, cameraX) {
  if (!enemy.alive) return;
  const x = enemy.x - cameraX;
  if (x < -100 || x > W + 100) return;
  const bob = Math.sin(state.time * 4 + enemy.phase) * 3;
  ctx.save();
  ctx.translate(x, enemy.y + bob);
  if (enemy.hurt > 0) ctx.globalAlpha = 0.55 + Math.sin(enemy.hurt * 60) * 0.3;

  if (enemySprite.complete && enemySprite.naturalWidth) {
    ctx.drawImage(enemySprite, -64, -118, 128, 128);

    const drawWheel = (sourceX, sourceY, angle) => {
      const radius = 12;
      const wheelX = -64 + sourceX;
      const wheelY = -118 + sourceY;
      ctx.save();
      ctx.translate(wheelX, wheelY);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(angle);
      ctx.drawImage(
        enemySprite,
        sourceX - radius, sourceY - radius, radius * 2, radius * 2,
        -radius, -radius, radius * 2, radius * 2,
      );
      ctx.strokeStyle = "#a98556";
      ctx.globalAlpha *= 0.65;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 0); ctx.lineTo(8, 0);
      ctx.moveTo(0, -8); ctx.lineTo(0, 8);
      ctx.stroke();
      ctx.restore();
    };

    drawWheel(38, 100, enemy.wheelAngle);
    drawWheel(87, 100, enemy.wheelAngle);
  } else {
    ctx.fillStyle = "#493943";
    roundedRect(-38, -88, 76, 82, 12);
    ctx.fill();
  }

  ctx.fillStyle = "#e65752";
  ctx.globalAlpha = 1;
  for (let i = 0; i < enemy.health; i++) ctx.fillRect(-20 + i * 15, -112, 11, 5);
  ctx.restore();
}

function frameIndexFor(anim, time) {
  const info = sequenceInfo[anim];
  let index = Math.floor(time * info.fps);
  if (info.loop) index %= info.count;
  else index = Math.min(info.count - 1, index);
  return index;
}

function drawPlayer(cameraX) {
  const p = state.player;
  if (!p) return;
  const x = p.x - cameraX;
  const frameIndex = frameIndexFor(p.anim, p.animTime);
  const img = sprites[p.anim][frameIndex];
  ctx.save();
  ctx.translate(x, p.y);
  if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.scale(p.facing, 1);
  const profile = playerProfile();
  const size = profile.drawSize;
  const footRow = p.grounded ? (PLAYER_FOOT_ROWS[p.anim]?.[frameIndex] ?? 220) : 220;
  const baselineOffset = Math.round(((256 - footRow) / 256) * size);
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, -size / 2, -size + baselineOffset, size, size);
  else {
    ctx.fillStyle = "#d8dee2";
    ctx.fillRect(-p.w / 2, -p.h, p.w, p.h);
  }
  ctx.restore();
}

const pixelGlyphs = {
  A:["01110","10001","10001","11111","10001","10001","10001"], B:["11110","10001","10001","11110","10001","10001","11110"],
  C:["01111","10000","10000","10000","10000","10000","01111"], D:["11110","10001","10001","10001","10001","10001","11110"],
  E:["11111","10000","10000","11110","10000","10000","11111"], F:["11111","10000","10000","11110","10000","10000","10000"],
  G:["01111","10000","10000","10111","10001","10001","01111"], H:["10001","10001","10001","11111","10001","10001","10001"],
  I:["11111","00100","00100","00100","00100","00100","11111"], J:["00111","00010","00010","00010","10010","10010","01100"],
  K:["10001","10010","10100","11000","10100","10010","10001"], L:["10000","10000","10000","10000","10000","10000","11111"],
  M:["10001","11011","10101","10101","10001","10001","10001"], N:["10001","11001","11001","10101","10011","10011","10001"],
  O:["01110","10001","10001","10001","10001","10001","01110"], P:["11110","10001","10001","11110","10000","10000","10000"],
  Q:["01110","10001","10001","10001","10101","10010","01101"], R:["11110","10001","10001","11110","10100","10010","10001"],
  S:["01111","10000","10000","01110","00001","00001","11110"], T:["11111","00100","00100","00100","00100","00100","00100"],
  U:["10001","10001","10001","10001","10001","10001","01110"], V:["10001","10001","10001","10001","10001","01010","00100"],
  W:["10001","10001","10001","10101","10101","10101","01010"], X:["10001","10001","01010","00100","01010","10001","10001"],
  Y:["10001","10001","01010","00100","00100","00100","00100"], Z:["11111","00001","00010","00100","01000","10000","11111"],
  0:["01110","10001","10011","10101","11001","10001","01110"], 1:["00100","01100","00100","00100","00100","00100","01110"],
  2:["01110","10001","00001","00010","00100","01000","11111"], 3:["11110","00001","00001","01110","00001","00001","11110"],
  4:["00010","00110","01010","10010","11111","00010","00010"], 5:["11111","10000","10000","11110","00001","00001","11110"],
  6:["01110","10000","10000","11110","10001","10001","01110"], 7:["11111","00001","00010","00100","01000","01000","01000"],
  8:["01110","10001","10001","01110","10001","10001","01110"], 9:["01110","10001","10001","01111","00001","00001","01110"],
  "!":["00100","00100","00100","00100","00100","00000","00100"], "?":["01110","10001","00001","00010","00100","00000","00100"],
  ":":["00000","00100","00100","00000","00100","00100","00000"], ".":["00000","00000","00000","00000","00000","00110","00110"],
  ",":["00000","00000","00000","00000","00110","00110","00100"], "'":["00100","00100","00010","00000","00000","00000","00000"],
  "-":["00000","00000","00000","11111","00000","00000","00000"], "/":["00001","00010","00010","00100","01000","01000","10000"],
  "(":["00010","00100","01000","01000","01000","00100","00010"], ")":["01000","00100","00010","00010","00010","00100","01000"],
  " ":["00000","00000","00000","00000","00000","00000","00000"],
};

function pixelTextWidth(text, scale) {
  return Math.max(0, String(text).length * 6 * scale - scale);
}

function drawPixelText(text, x, topY, scale, color, align = "left") {
  const value = String(text).toUpperCase().replaceAll("—", "-").replaceAll("•", "-");
  const width = pixelTextWidth(value, scale);
  let startX = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  startX = Math.round(startX);
  ctx.fillStyle = color;
  for (const character of value) {
    const rows = pixelGlyphs[character] || pixelGlyphs["?"];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (rows[row][col] === "1") ctx.fillRect(startX + col * scale, topY + row * scale, scale, scale);
      }
    }
    startX += 6 * scale;
  }
}

function drawExit(cameraX) {
  const x = Math.round(5385 - cameraX);
  if (x < -110 || x > W + 110) return;
  const signTop = FLOOR_Y - 174;
  const postTop = FLOOR_Y - 132;
  const blink = Math.floor(state.time * 3) % 2 === 0;
  ctx.save();

  // Heavy square timber posts with iron outlines, caps and blocky seaside stripes.
  for (const postX of [x - 55, x + 39]) {
    ctx.fillStyle = "#111c23";
    ctx.fillRect(postX - 4, postTop - 6, 24, FLOOR_Y - postTop + 12);
    ctx.fillStyle = "#f4d38b";
    ctx.fillRect(postX, postTop, 16, FLOOR_Y - postTop);
    for (let stripeY = postTop + 14, stripe = 0; stripeY < FLOOR_Y; stripeY += 28, stripe++) {
      ctx.fillStyle = stripe % 2 ? "#d99d55" : "#c94c49";
      ctx.fillRect(postX, stripeY, 16, 14);
      ctx.fillStyle = stripe % 2 ? "#f0bd6b" : "#ed7063";
      ctx.fillRect(postX + 2, stripeY + 2, 4, 10);
    }
    ctx.fillStyle = "#263943";
    ctx.fillRect(postX - 5, FLOOR_Y - 8, 26, 8);
    ctx.fillStyle = "#60727a";
    ctx.fillRect(postX - 2, FLOOR_Y - 6, 20, 2);
    ctx.fillStyle = "#17262e";
    ctx.fillRect(postX - 3, postTop - 10, 22, 6);
    ctx.fillRect(postX + 2, postTop - 16, 12, 6);
    ctx.fillStyle = "#d7a953";
    ctx.fillRect(postX + 6, postTop - 13, 4, 4);
  }

  // Layered wooden signboard with square gold trim and visible pixel bolts.
  ctx.fillStyle = "#0d171d";
  ctx.fillRect(x - 82, signTop - 5, 164, 50);
  ctx.fillStyle = "#8b562f";
  ctx.fillRect(x - 78, signTop - 1, 156, 42);
  ctx.fillStyle = "#d39a4e";
  ctx.fillRect(x - 74, signTop + 3, 148, 34);
  ctx.fillStyle = "#17333f";
  ctx.fillRect(x - 70, signTop + 7, 140, 26);
  ctx.fillStyle = "#28505b";
  ctx.fillRect(x - 67, signTop + 9, 134, 3);
  ctx.fillStyle = "#f2c05c";
  for (const boltX of [x - 73, x + 69]) {
    ctx.fillRect(boltX, signTop + 4, 4, 4);
    ctx.fillRect(boltX, signTop + 32, 4, 4);
  }
  drawPixelText("FINISH", x, signTop + 10, 3, "#fff0ae", "center");

  // Pixel pennants and short iron hangers under the board.
  ctx.fillStyle = "#253943";
  ctx.fillRect(x - 70, signTop + 41, 140, 3);
  const colors = ["#ce4b49", "#f0c66e", "#4f9ca8"];
  for (let i = 0; i < 7; i++) {
    const flagX = x - 66 + i * 20;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(flagX, signTop + 44, 16, 5);
    ctx.fillRect(flagX + 3, signTop + 49, 10, 5);
    ctx.fillRect(flagX + 6, signTop + 54, 4, 5);
  }

  // Tiny blinking corner glints provide life without a smooth glow effect.
  if (blink) {
    ctx.fillStyle = "#fff3b0";
    ctx.fillRect(x - 88, signTop + 4, 4, 4);
    ctx.fillRect(x + 84, signTop + 30, 4, 4);
  }
  ctx.restore();
}

function drawHud() {
  const p = state.player;
  ctx.save();
  ctx.fillStyle = "#10202bd9";
  roundedRect(24, 22, 292, 76, 15);
  ctx.fill();
  drawPixelText("INTEGRITY", 44, 38, 2, "#dce9ec");
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < p.health ? "#ff6d58" : "#344853";
    roundedRect(164 + i * 30, 36, 23, 18, 5);
    ctx.fill();
  }
  drawPixelText(`VOTES ${state.cells}/${state.pickups.length}`, 44, 67, 2, "#b9ff70");

  ctx.fillStyle = "#10202bd9";
  roundedRect(W - 205, 22, 181, 54, 15);
  ctx.fill();
  drawPixelText(String(state.score).padStart(6, "0"), W - 44, 39, 3, "#f6d776", "right");

  if (state.messageTimer > 0) {
    ctx.globalAlpha = Math.min(1, state.messageTimer * 2);
    const messageScale = pixelTextWidth(state.message, 2) <= 660 ? 2 : 1;
    const messageWidth = Math.max(340, Math.min(700, pixelTextWidth(state.message, messageScale) + 44));
    ctx.fillStyle = "#10202be8";
    roundedRect(W / 2 - messageWidth / 2, 112, messageWidth, 48, 13);
    ctx.fill();
    drawPixelText(state.message, W / 2, messageScale === 2 ? 128 : 132, messageScale, "#f2f6ef", "center");
  }
  ctx.restore();
}

function drawBossHud() {
  const rob = state.boss;
  if (!rob) return;
  const x = W / 2 - 224;
  const y = 22;
  ctx.save();
  ctx.fillStyle = "#10202be8";
  roundedRect(x, y, 448, 64, 14);
  ctx.fill();
  ctx.strokeStyle = "#d9ad55";
  ctx.lineWidth = 3;
  ctx.stroke();
  drawPixelText("NIGEL - TV HEAD ARMOUR", W / 2, y + 10, 2, "#fff0ae", "center");
  const segmentW = 42;
  const gap = 6;
  const totalW = ROB_MAX_HEALTH * segmentW + (ROB_MAX_HEALTH - 1) * gap;
  const startX = W / 2 - totalW / 2;
  for (let i = 0; i < ROB_MAX_HEALTH; i++) {
    ctx.fillStyle = i < rob.health ? (i < 3 ? "#ff6d58" : "#f0b64f") : "#344853";
    ctx.fillRect(startX + i * (segmentW + gap), y + 34, segmentW, 15);
    ctx.fillStyle = i < rob.health ? "#ffe09a" : "#1b2b34";
    ctx.fillRect(startX + i * (segmentW + gap) + 3, y + 37, segmentW - 6, 3);
  }
  ctx.restore();
}

function drawOverlay(title, subtitle, accent = "#b9ff70") {
  ctx.fillStyle = "#0a1119c7";
  ctx.fillRect(0, 0, W, H);
  const titleScale = pixelTextWidth(title, 7) <= W - 80 ? 7 : 5;
  drawPixelText(title, W / 2, 198, titleScale, accent, "center");
  const subtitleScale = pixelTextWidth(subtitle, 3) <= W - 80 ? 3 : 2;
  drawPixelText(subtitle, W / 2, 278, subtitleScale, "#e6eef0", "center");
}

function drawTitle() {
  if (titleBackground.complete && titleBackground.naturalWidth) {
    ctx.drawImage(titleBackground, 0, 0, W, H);
  } else {
    drawBackground(0);
    drawPlatforms(0);
  }

  const panelX = 535;
  const panelY = 98;
  const panelW = 690;
  const panelH = 312;
  ctx.fillStyle = "#0b1928d9";
  roundedRect(panelX, panelY, panelW, panelH, 20);
  ctx.fill();
  ctx.strokeStyle = "#d8ad4e";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#31536a";
  ctx.fillRect(panelX + 13, panelY + 13, panelW - 26, 4);

  drawPixelText("COUNT BINFACE", panelX + panelW / 2, 137, 7, "#c8ff6b", "center");
  drawPixelText("MAKE EARTH GREAT AGAIN", panelX + panelW / 2, 228, 3, "#fff0ae", "center");
  drawPixelText("CLACTON TO THE POLLS", panelX + panelW / 2, 284, 2, "#a7ced8", "center");

  ctx.fillStyle = "#13283bd9";
  roundedRect(panelX + 88, 337, panelW - 176, 50, 10);
  ctx.fill();
  drawPixelText("MOVE - JUMP - KICK - HEAD STOMP", panelX + panelW / 2, 354, 2, "#eaf1f2", "center");

  const pulse = 0.72 + Math.sin(performance.now() / 280) * 0.28;
  ctx.fillStyle = "#0b1928d9";
  roundedRect(650, 590, 500, 54, 12);
  ctx.fill();
  const startPrompt = touchControlsEnabled ? "TAP TO START" : "PRESS ENTER TO START";
  drawPixelText(assetsLoaded < assetsTotal ? `LOADING ${assetsLoaded}/${assetsTotal}` : startPrompt, 900, 608, 3, `rgba(200,255,107,${pulse})`, "center");

  const disclaimer = "UNOFFICIAL PARODY - NOT AFFILIATED WITH THE PEOPLE DEPICTED";
  const disclaimerScale = 2;
  const disclaimerWidth = pixelTextWidth(disclaimer, disclaimerScale);
  ctx.fillStyle = "#08131ed9";
  ctx.fillRect(W / 2 - disclaimerWidth / 2 - 18, 672, disclaimerWidth + 36, 35);
  drawPixelText(disclaimer, W / 2, 682, disclaimerScale, "#d8e2e5", "center");
}

function drawElectionVictory() {
  if (victoryBackground.complete && victoryBackground.naturalWidth) {
    ctx.drawImage(victoryBackground, 0, 0, W, H);
  } else {
    ctx.fillStyle = "#101b2d";
    ctx.fillRect(0, 0, W, H);
  }

  const panelX = 610;
  const centerX = 925;
  drawPixelText("COUNT BINFACE WINS!", centerX, 352, 3, "#c8ff6b", "center");
  ctx.fillStyle = "#d9ad55";
  ctx.fillRect(panelX + 30, 386, 570, 3);

  const speech = [
    "WELL, PEOPLE OF CLACTON,",
    "LOOKS LIKE I AM STICKING AROUND.",
    "BUT DON'T WORRY, I AM NOT A BAD GUY.",
    "I WILL DO GOOD THINGS FOR THE TOWN,",
    "LIKE... I DON'T KNOW...",
    "MAKE 99 ICE CREAMS ACTUALLY COST 99P.",
    "YES, THAT'S A GOOD START.",
  ];
  speech.forEach((line, index) => {
    drawPixelText(line, centerX, 405 + index * 30, 2, index === speech.length - 1 ? "#fff0ae" : "#eaf1f2", "center");
  });

  const pulse = 0.72 + Math.sin(performance.now() / 280) * 0.28;
  drawPixelText("PRESS ENTER TO PLAY AGAIN", centerX, 662, 2, `rgba(200,255,107,${pulse})`, "center");
}

function mobileControlLayout() {
  return {
    stick: { x: 132, y: H - 118, r: 76 },
    jump: { x: W - 205, y: H - 116, r: 58 },
    kick: { x: W - 80, y: H - 164, r: 58 },
  };
}

function drawTouchControls() {
  if (!touchControlsEnabled || state.mode === "title" || state.mode === "won") return;
  const controls = mobileControlLayout();
  ctx.save();

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = "#081522";
  ctx.strokeStyle = "#c9e8ee";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(controls.stick.x, controls.stick.y, controls.stick.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#537589";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(controls.stick.x - 48, controls.stick.y);
  ctx.lineTo(controls.stick.x + 48, controls.stick.y);
  ctx.stroke();

  const knobX = controls.stick.x + touchUi.joystickX * 44;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "#d9edf0";
  ctx.strokeStyle = "#173244";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(knobX, controls.stick.y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  for (const [control, label, color] of [
    [controls.jump, "JUMP", "#56b9df"],
    [controls.kick, "KICK", "#df7756"],
  ]) {
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = "#081522";
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(control.x, control.y, control.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawPixelText(label, control.x, control.y - 8, 2, "#ffffff", "center");
  }
  ctx.restore();
}

function render() {
  if (state.mode === "title") {
    drawTitle();
    return;
  }
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * 10 : 0;
  const cameraX = state.cameraX - shakeX;
  if (state.level === 1) {
    drawBackground(cameraX);
    drawPlatforms(cameraX);
    drawExit(cameraX);
    for (const pickup of state.pickups) drawPickup(pickup, cameraX);
    for (const enemy of state.enemies) drawEnemy(enemy, cameraX);
  } else {
    drawPollingBackground();
    drawRob();
    drawPollingPlatforms();
  }
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.min(1, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - cameraX - 3, particle.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
  drawPlayer(cameraX);
  drawHud();
  if (state.level === 2) drawBossHud();

  if (state.mode === "paused") drawOverlay("PAUSED", "Press P to continue", "#8de4ff");
  if (state.mode === "lost") drawOverlay("SYSTEM OFFLINE", `Score ${state.score}  •  Press Enter to retry`, "#ff7b68");
  if (state.mode === "won") drawElectionVictory();
  drawTouchControls();
}

let lastTime = performance.now();
let accumulator = 0;
function loop(now) {
  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += frameDt;
  while (accumulator >= 1 / 60) {
    update(1 / 60);
    accumulator -= 1 / 60;
  }
  syncMusic();
  render();
  requestAnimationFrame(loop);
}

window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) update(1 / 60);
  syncMusic();
  render();
};

window.render_game_to_text = () => JSON.stringify({
  coordinateSystem: "World pixels; origin top-left; x increases right; y increases down. Player y is feet position.",
  level: state.level === 1 ? "Clacton-on-Sea seafront" : "Polling station boss arena",
  surfaceStyle: state.level === 1 ? "pixel-art promenade and pier decking" : "pixel-art polling hall floor and raised oak-and-iron platform",
  gapStyle: state.level === 1 ? "dark drop shafts" : "no gaps",
  finishStyle: state.level === 1 ? "pixel-art seaside arch leading to level two" : "defeat Nigel to finish",
  enemyHoleSafety: state.level === 2 || state.enemies.every(enemy =>
    !enemy.alive || (promenadeAt(enemy.x - ENEMY_EDGE_MARGIN) && promenadeAt(enemy.x + ENEMY_EDGE_MARGIN))
  ),
  backgroundPanel: state.level === 2 ? "polling station interior (clock removed)" : state.cameraX * BACKGROUND_PARALLAX < 900 ? "pier" : state.cameraX * BACKGROUND_PARALLAX < 1100 ? "natural pier ending" : "open coast continuation",
  titleScreen: state.mode === "title" ? {
    heading: "COUNT BINFACE",
    slogan: "MAKE EARTH GREAT AGAIN",
    disclaimer: "Unofficial parody - not affiliated with the people depicted",
    art: "generated pixel-art seaside hero title background",
  } : null,
  victoryScreen: state.mode === "won" ? {
    heading: "COUNT BINFACE WINS!",
    speech: "Well, people of Clacton, looks like I am sticking around. But don't worry, I am not a bad guy. I will do good things for the town, like... I don't know... make 99 ice creams actually cost 99p. Yes, that's a good start.",
    art: "generated pixel-art Clacton election celebration",
  } : null,
  assets: `${assetsLoaded}/${assetsTotal}`,
  slowMotion: {
    active: state.timeScale < 1,
    timeScale: state.timeScale,
    reason: state.timeScale < 1 ? "Nigel final-hit kneeling sequence" : null,
  },
  music: {
    unlocked: audioUnlocked,
    muted: musicMuted,
    activeTrack: activeMusicKey,
    file: activeMusicKey ? decodeURIComponent(musicTracks[activeMusicKey].src.split("/").pop()) : null,
    playbackRate: activeMusicKey ? musicTracks[activeMusicKey].playbackRate : 1,
    victorySequence: state.mode === "won"
      ? !victoryFanfareFinished ? "win fanfare" : !victoryMusicFinished ? "ice cream playing once" : "complete - silent"
      : null,
  },
  display: {
    viewportFilling: true,
    browserFullscreen: Boolean(document.fullscreenElement),
    touchControls: touchControlsEnabled,
    joystick: Number(touchUi.joystickX.toFixed(2)),
    buttons: ["jump", "kick"],
  },
  mode: state.mode,
  combat: { onlyAttack: "kick", attackKeys: ["K", "Z"], headStomp: "land on a TV enemy or Nigel's TV head while falling" },
  message: state.messageTimer > 0 ? state.message : "",
  gameComplete: state.gameComplete,
  player: state.player ? {
    x: Math.round(state.player.x), y: Math.round(state.player.y),
    vx: Math.round(state.player.vx), vy: Math.round(state.player.vy),
    width: state.player.w, height: state.player.h, visualSize: playerProfile().drawSize,
    facing: state.player.facing === 1 ? "right" : "left",
    grounded: state.player.grounded, animation: state.player.anim,
    animationFrame: frameIndexFor(state.player.anim, state.player.animTime) + 1,
    sourceFootRow: state.player.grounded ? (PLAYER_FOOT_ROWS[state.player.anim]?.[frameIndexFor(state.player.anim, state.player.animTime)] ?? 220) : 220,
    attacking: state.player.attack, aerialAttack: state.player.attackAirborne, lastAttack: state.player.lastAttack, health: state.player.health,
    standingOnCoatRack: playerStandingOnRack(state.player),
  } : null,
  cameraX: Math.round(state.cameraX),
  score: state.score,
  votes: `${state.cells}/${state.pickups.length}`,
  visibleVotes: state.level === 1 ? state.pickups.filter(item => !item.taken && Math.abs(item.x - state.cameraX - W / 2) < W / 2 + 60).map(item => ({ x: item.x, y: item.y })) : [],
  visibleEnemies: state.enemies.filter(enemy => enemy.alive && Math.abs(enemy.x - state.cameraX - W / 2) < W / 2 + 100).map(enemy => ({
    x: Math.round(enemy.x), y: enemy.y, health: enemy.health, stompableHeadTop: enemy.y - enemy.h,
    moving: enemy.vx > 0 ? "right" : "left", wheelAngle: Number(enemy.wheelAngle.toFixed(2)),
    patrol: [enemy.patrolMin, enemy.patrolMax],
  })),
  boss: state.boss ? {
    name: "Nigel",
    x: Math.round(state.boss.x),
    visualSize: ROB_DRAW_SIZE,
    vx: Math.round(state.boss.vx),
    distanceFromPlayer: Math.round(Math.abs(state.boss.x - state.player.x)),
    state: state.boss.state,
    health: state.boss.health,
    maxHealth: state.boss.maxHealth,
    defeated: state.boss.defeated,
    onlyVulnerablePart: "TV head",
    hitCooldownSeconds: Number(state.boss.headInvulnerable.toFixed(2)),
    bodyCollision: state.boss.state === "kick" ? "kick hitbox active only during strike frames" : "pass-through",
    rackEvictionMode: playerStandingOnRack(state.player) && !state.boss.defeated,
    rackCampSeconds: Number(state.boss.rackCampTimer.toFixed(2)),
    rackReaction: "immediate backward retreat and raised kick",
    airborneResponse: state.player.grounded ? "normal grounded decision-making" : `continue ${state.boss.state} without choosing a new action`,
    kickType: state.boss.rackKick ? "raised coat-rack clearing kick" : "floor kick",
    lockedRackSide: state.boss.rackSide === 1 ? "right" : state.boss.rackSide === -1 ? "left" : null,
    headHitbox: robHeadHitbox(),
    bodyHitbox: robBodyHitbox(),
    kickHitbox: state.boss.state === "kick" ? robKickHitbox() : null,
  } : null,
  bossAccessPlatform: state.level === 2 ? { x: W / 2 - 130, y: 430, w: 260, h: 28, appearance: "generated standable pixel-art coat rack", blocksNigel: false, renderLayer: "in front of Nigel" } : null,
  exit: { x: 5385, reached: state.level === 2 || state.gameComplete },
});

function requestGameFullscreen() {
  if (fullscreenDisabled || document.fullscreenElement) return;
  const shell = document.querySelector(".game-shell");
  shell.requestFullscreen?.().then(() => {
    screen.orientation?.lock?.("landscape").catch(() => {});
  }).catch(() => {});
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * W / rect.width,
    y: (event.clientY - rect.top) * H / rect.height,
  };
}

function insideCircle(point, circle, padding = 0) {
  const dx = point.x - circle.x;
  const dy = point.y - circle.y;
  return dx * dx + dy * dy <= (circle.r + padding) ** 2;
}

function updateTouchJoystick(point) {
  const stick = mobileControlLayout().stick;
  touchUi.joystickX = Math.max(-1, Math.min(1, (point.x - stick.x) / 50));
  input.ArrowLeft = touchUi.joystickX < -0.2;
  input.ArrowRight = touchUi.joystickX > 0.2;
}

function releaseTouchControl(pointerId) {
  if (touchUi.joystickPointer === pointerId) {
    touchUi.joystickPointer = null;
    touchUi.joystickX = 0;
    input.ArrowLeft = false;
    input.ArrowRight = false;
  }
  const action = touchUi.actionPointers.get(pointerId);
  if (action) {
    input[action] = false;
    touchUi.actionPointers.delete(pointerId);
  }
}

canvas.addEventListener("pointerdown", event => {
  unlockAudio();
  requestGameFullscreen();
  canvas.setPointerCapture?.(event.pointerId);
  const point = canvasPoint(event);

  if (state.mode === "title" || state.mode === "lost" || state.mode === "won") {
    pressed.Enter = true;
    event.preventDefault();
    return;
  }
  if (!touchControlsEnabled) return;

  const controls = mobileControlLayout();
  if (insideCircle(point, controls.jump, 18)) {
    input.Space = true;
    pressed.Space = true;
    touchUi.actionPointers.set(event.pointerId, "Space");
  } else if (insideCircle(point, controls.kick, 18)) {
    input.KeyK = true;
    pressed.KeyK = true;
    touchUi.actionPointers.set(event.pointerId, "KeyK");
  } else if (point.x < W * 0.42 && point.y > H * 0.56) {
    touchUi.joystickPointer = event.pointerId;
    updateTouchJoystick(point);
  }
  event.preventDefault();
}, { passive: false });

canvas.addEventListener("pointermove", event => {
  if (touchUi.joystickPointer !== event.pointerId) return;
  updateTouchJoystick(canvasPoint(event));
  event.preventDefault();
}, { passive: false });

for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(eventName, event => {
    releaseTouchControl(event.pointerId);
    event.preventDefault();
  }, { passive: false });
}

window.addEventListener("keydown", event => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(event.code)) event.preventDefault();
  const firstPress = !input[event.code];
  if (firstPress) pressed[event.code] = true;
  input[event.code] = true;
  unlockAudio();
  if ((event.code === "Enter" || event.code === "Space") && firstPress) requestGameFullscreen();
  if (event.code === "KeyM" && firstPress) toggleMusicMute();
  if (event.code === "KeyF") {
    if (!document.fullscreenElement) document.querySelector(".game-shell").requestFullscreen?.();
    else document.exitFullscreen?.();
  }
});

window.addEventListener("keyup", event => input[event.code] = false);
window.addEventListener("blur", () => {
  for (const code of Object.keys(input)) input[code] = false;
  touchUi.joystickPointer = null;
  touchUi.joystickX = 0;
  touchUi.actionPointers.clear();
});

state.player = {
  x: 640, y: FLOOR_Y, vx: 0, vy: 0, w: LEVEL_ONE_PLAYER.w, h: LEVEL_ONE_PLAYER.h, facing: 1,
  grounded: true, health: 5, invulnerable: 0, anim: "idle", animTime: 0,
  attack: null, attackTime: 0, attackHit: new Set(), attackAirborne: false, lastAttack: "kick", jumpBuffer: 0,
};
const launchParams = pageParams;
if (launchParams.get("level") === "2") {
  resetGame();
  startPollingLevel();
  const requestedBossHealth = Number(launchParams.get("bossHealth"));
  if (Number.isFinite(requestedBossHealth) && requestedBossHealth > 0) {
    state.boss.health = Math.min(ROB_MAX_HEALTH, Math.floor(requestedBossHealth));
  }
}
if (launchParams.get("victory") === "1") {
  state.mode = "won";
  state.gameComplete = true;
}
const requestedPlayerX = launchParams.has("playerX") ? Number(launchParams.get("playerX")) : NaN;
const requestedPlayerY = launchParams.has("playerY") ? Number(launchParams.get("playerY")) : NaN;
const requestedPlayerVy = launchParams.has("playerVy") ? Number(launchParams.get("playerVy")) : NaN;
if (state.mode === "title" && [requestedPlayerX, requestedPlayerY, requestedPlayerVy].some(value => Number.isFinite(value))) resetGame();
if (Number.isFinite(requestedPlayerX)) state.player.x = requestedPlayerX;
if (Number.isFinite(requestedPlayerY)) {
  state.player.y = requestedPlayerY;
  state.player.prevY = requestedPlayerY;
  state.player.grounded = false;
}
if (Number.isFinite(requestedPlayerVy)) state.player.vy = requestedPlayerVy;
requestAnimationFrame(loop);
