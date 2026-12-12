import { getArchetypeById } from '../data/charactersAndGear';
import { getSectorById } from '../data/curriculum';
import {
  MAP_SIZE,
  SECTOR_BUILDINGS,
  TILE_BUILDING,
  TILE_PAD,
  TILE_RUNWAY,
  WORLD_GRID,
  getBuildingAtTile,
  getNearestSectorPad,
  isWalkable,
  type BuildingFootprint,
} from '../data/worldMap';
import { computeHeroBob, drawAeroHero } from './heroVisuals';
import { advanceWalkPhase, clampDt, damp, dampVelocity2D, smoothstep } from './motion';
import { getHeroModifiers, getWorldRestorationPercent } from './state';
import type { GameState, SectorId } from '../types/game';

/* World — Isometric projection & camera/motion tuning
   Edit TILE_W / TILE_H for zoom; edit CAMERA_DAMP_LAMBDA / HERO_ACCEL_LAMBDA to tune movement feel. */
const TILE_W = 68;
const TILE_H = 34;
const BASE_HERO_SPEED = 4.25; // tiles per second
const HERO_ACCEL_LAMBDA = 15.0; // crisp response when starting movement
const HERO_DECEL_LAMBDA = 11.5; // gentle coasting settle when releasing keys
const CAMERA_DAMP_LAMBDA = 7.2; // spring-damped follow camera rate
const CAMERA_LOOKAHEAD = 0.24; // subtle directional camera lead in grid tiles

interface DriftParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  amp: number;
  size: number;
  alpha: number;
}

interface CloudBank {
  /** Normalized base offset that scrolls smoothly in parallax space */
  offsetX: number;
  yRatio: number;
  speedPx: number;
  parallax: number;
  rx: number;
  ry: number;
  opacity: number;
}

interface FootstepMote {
  col: number;
  row: number;
  age: number;
  maxAge: number;
  driftX: number;
  driftY: number;
  radius: number;
}

interface ClickRipple {
  col: number;
  row: number;
  age: number;
  maxAge: number;
}

export interface IsoRendererCallbacks {
  getState: () => GameState;
  onHeroMove: (pos: { x: number; y: number }) => void;
  onNearSectorChange: (sectorId: SectorId | null) => void;
  onInteractSector: (sectorId: SectorId) => void;
  isModalOpen: () => boolean;
}

/* World — 2.5D Isometric Canvas Engine
   Frame-rate-independent follow camera, inertia hero locomotion, layered parallax cloud banks,
   curved wind ribbons, footstep motes, click ripples, and smooth sector purification transitions. */
export class IsoWorldRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: IsoRendererCallbacks;

  private rafId = 0;
  private lastTimestamp = 0;
  private animTime = 0;
  private width = 960;
  private height = 600;
  private resizeObserver: ResizeObserver | null = null;

  private keys = new Set<string>();
  private heroX = 7.5;
  private heroY = 7.5;
  private velX = 0;
  private velY = 0;
  private camX = 7.5;
  private camY = 7.5;

  private heroFacing: 1 | -1 = 1;
  private facingBlend = 1;
  private moveBlend = 0;
  private walkPhase = 0;
  private capeLagX = 0;

  private displayRestoration = 0;
  private sectorRestoreAlpha: Record<SectorId, number> = {
    wind_tunnel: 0,
    avionics_bench: 0,
    airframe_hangar: 0,
    propulsion_cell: 0,
    uav_ops: 0,
    sky_spire: 0,
  };
  private sectorHoverAlpha: Record<SectorId, number> = {
    wind_tunnel: 0,
    avionics_bench: 0,
    airframe_hangar: 0,
    propulsion_cell: 0,
    uav_ops: 0,
    sky_spire: 0,
  };

  private clickTarget: { x: number; y: number; pendingSector?: SectorId } | null = null;
  private hoveredSector: SectorId | null = null;
  private lastNearSector: SectorId | null = null;
  private posSaveCooldown = 0;
  private lastSavedX = 7.5;
  private lastSavedY = 7.5;

  private particles: DriftParticle[] = [];
  private clouds: CloudBank[] = [];
  private footsteps: FootstepMote[] = [];
  private footstepTimer = 0;
  private ripples: ClickRipple[] = [];

  constructor(canvas: HTMLCanvasElement, callbacks: IsoRendererCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D rendering context.');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    const initialState = callbacks.getState();
    this.heroX = initialState.heroPos.x;
    this.heroY = initialState.heroPos.y;
    this.camX = this.heroX;
    this.camY = this.heroY;
    this.lastSavedX = this.heroX;
    this.lastSavedY = this.heroY;

    this.displayRestoration = getWorldRestorationPercent(initialState) / 100;
    for (const id of initialState.restoredSectorIds) {
      this.sectorRestoreAlpha[id] = 1;
    }

    this.initEnvironment();
    this.bindEvents();
    this.handleResize();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = clampDt((now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      this.animTime += dt;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public syncHeroPosFromState(): void {
    const pos = this.callbacks.getState().heroPos;
    this.heroX = pos.x;
    this.heroY = pos.y;
    this.camX = pos.x;
    this.camY = pos.y;
    this.velX = 0;
    this.velY = 0;
    this.moveBlend = 0;
    this.clickTarget = null;
  }

  public walkToSector(sectorId: SectorId): void {
    const b = SECTOR_BUILDINGS.find((item) => item.sectorId === sectorId);
    if (!b) return;
    const tx = b.padTile.col + 0.5;
    const ty = b.padTile.row + 0.5;
    this.clickTarget = { x: tx, y: ty, pendingSector: sectorId };
    this.spawnRipple(tx, ty);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.canvas.removeEventListener('mousemove', this.onCanvasMove);
  }

  private initEnvironment(): void {
    this.particles = Array.from({ length: 30 }, (_, i) => ({
      x: (i * 97) % 1280,
      y: (i * 53) % 720,
      vx: 16 + (i % 5) * 6.5,
      vy: -3 + (i % 3) * 2.2,
      phase: i * 0.9,
      amp: 2.2 + (i % 3) * 1.4,
      size: 2 + (i % 3),
      alpha: 0.22 + (i % 4) * 0.09,
    }));

    this.clouds = [
      { offsetX: 120, yRatio: 0.16, speedPx: 8, parallax: 0.14, rx: 145, ry: 30, opacity: 0.22 },
      { offsetX: 540, yRatio: 0.24, speedPx: 11, parallax: 0.18, rx: 165, ry: 34, opacity: 0.25 },
      { offsetX: 980, yRatio: 0.14, speedPx: 9, parallax: 0.15, rx: 130, ry: 26, opacity: 0.2 },
      { offsetX: 280, yRatio: 0.54, speedPx: 14, parallax: 0.24, rx: 180, ry: 38, opacity: 0.28 },
      { offsetX: 820, yRatio: 0.62, speedPx: 16, parallax: 0.26, rx: 160, ry: 34, opacity: 0.24 },
      { offsetX: 460, yRatio: 0.84, speedPx: 19, parallax: 0.32, rx: 205, ry: 42, opacity: 0.3 },
      { offsetX: 1080, yRatio: 0.8, speedPx: 15, parallax: 0.28, rx: 175, ry: 36, opacity: 0.26 },
    ];
  }

  private spawnRipple(col: number, row: number): void {
    this.ripples.push({ col, row, age: 0, maxAge: 0.65 });
    if (this.ripples.length > 6) {
      this.ripples.shift();
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    this.canvas.addEventListener('click', this.onCanvasClick);
    this.canvas.addEventListener('mousemove', this.onCanvasMove);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private onWindowBlur = (): void => {
    this.keys.clear();
  };

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(300, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.callbacks.isModalOpen()) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      this.clickTarget = null;
      e.preventDefault();
    } else if (k === 'e' || k === 'enter') {
      const near = getNearestSectorPad(this.heroX, this.heroY);
      if (near) {
        e.preventDefault();
        this.callbacks.onInteractSector(near);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private getCameraOffset(): { ox: number; oy: number } {
    const camIso = this.gridToIso(this.camX, this.camY);
    return {
      ox: this.width * 0.5 - camIso.x,
      oy: this.height * 0.54 - camIso.y,
    };
  }

  private gridToIso(col: number, row: number): { x: number; y: number } {
    return {
      x: (col - row) * (TILE_W * 0.5),
      y: (col + row) * (TILE_H * 0.5),
    };
  }

  private screenToGrid(sx: number, sy: number): { col: number; row: number } {
    const { ox, oy } = this.getCameraOffset();
    const ix = sx - ox;
    const iy = sy - oy;
    const col = (ix / (TILE_W * 0.5) + iy / (TILE_H * 0.5)) * 0.5;
    const row = (iy / (TILE_H * 0.5) - ix / (TILE_W * 0.5)) * 0.5;
    return { col, row };
  }

  private onCanvasMove = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const { col, row } = this.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
    const b = getBuildingAtTile(Math.floor(col), Math.floor(row));
    this.hoveredSector = b ? b.sectorId : null;
    this.canvas.style.cursor = b || isWalkable(col, row) ? 'pointer' : 'default';
  };

  private onCanvasClick = (e: MouseEvent): void => {
    if (this.callbacks.isModalOpen()) return;
    const rect = this.canvas.getBoundingClientRect();
    const { col, row } = this.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
    const tc = Math.floor(col);
    const tr = Math.floor(row);

    const clickedBuilding = getBuildingAtTile(tc, tr);
    if (clickedBuilding) {
      const dist = Math.hypot(
        this.heroX - (clickedBuilding.padTile.col + 0.5),
        this.heroY - (clickedBuilding.padTile.row + 0.5)
      );
      if (dist <= 1.7) {
        this.callbacks.onInteractSector(clickedBuilding.sectorId);
      } else {
        this.walkToSector(clickedBuilding.sectorId);
      }
      return;
    }

    const padBuilding = SECTOR_BUILDINGS.find(
      (b) => b.padTile.col === tc && b.padTile.row === tr
    );
    if (padBuilding) {
      this.walkToSector(padBuilding.sectorId);
      return;
    }

    if (isWalkable(col, row)) {
      this.clickTarget = { x: col, y: row };
      this.spawnRipple(col, row);
    }
  };

  private update(dt: number): void {
    const state = this.callbacks.getState();
    const mods = getHeroModifiers(state);
    const maxSpeed = BASE_HERO_SPEED * mods.moveSpeedMultiplier;

    let targetVx = 0;
    let targetVy = 0;

    if (!this.callbacks.isModalOpen()) {
      const up = this.keys.has('w') || this.keys.has('arrowup');
      const down = this.keys.has('s') || this.keys.has('arrowdown');
      const left = this.keys.has('a') || this.keys.has('arrowleft');
      const right = this.keys.has('d') || this.keys.has('arrowright');

      let dx = 0;
      let dy = 0;
      if (up) {
        dx -= 1;
        dy -= 1;
      }
      if (down) {
        dx += 1;
        dy += 1;
      }
      if (left) {
        dx -= 1;
        dy += 1;
      }
      if (right) {
        dx += 1;
        dy -= 1;
      }

      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        targetVx = (dx / len) * maxSpeed;
        targetVy = (dy / len) * maxSpeed;
      } else if (this.clickTarget) {
        const tx = this.clickTarget.x - this.heroX;
        const ty = this.clickTarget.y - this.heroY;
        const dist = Math.hypot(tx, ty);
        if (dist < 0.14) {
          const pending = this.clickTarget.pendingSector;
          this.clickTarget = null;
          if (pending) {
            this.callbacks.onInteractSector(pending);
          }
        } else {
          // Smooth arrival ease-out over final 0.9 tiles so hero glides naturally to rest
          const arrivalScale = Math.max(0.28, smoothstep(0.08, 0.9, dist));
          targetVx = (tx / dist) * maxSpeed * arrivalScale;
          targetVy = (ty / dist) * maxSpeed * arrivalScale;
        }
      }
    }

    // Smooth inertia velocity damping
    const nextVel = dampVelocity2D(
      this.velX,
      this.velY,
      targetVx,
      targetVy,
      HERO_ACCEL_LAMBDA,
      HERO_DECEL_LAMBDA,
      dt
    );
    this.velX = nextVel.vx;
    this.velY = nextVel.vy;

    const prevX = this.heroX;
    const prevY = this.heroY;
    if (Math.hypot(this.velX, this.velY) > 0.005) {
      const moved = this.tryMoveHero(this.velX * dt, this.velY * dt);
      if (!moved && this.clickTarget) {
        this.clickTarget = null;
        this.velX = 0;
        this.velY = 0;
      }
    }

    // Derive actual traveled screen velocity for organic animation blending & cape lag
    const actualVx = (this.heroX - prevX) / dt;
    const actualVy = (this.heroY - prevY) / dt;
    const actualSpeed = Math.hypot(actualVx, actualVy);
    const normalizedSpeed = Math.min(1, actualSpeed / Math.max(1, maxSpeed));

    this.moveBlend = damp(this.moveBlend, normalizedSpeed, 10.5, dt);
    this.walkPhase = advanceWalkPhase(this.walkPhase, this.moveBlend, dt);

    const screenVelX = actualVx - actualVy;
    if (screenVelX > 0.18) this.heroFacing = 1;
    else if (screenVelX < -0.18) this.heroFacing = -1;
    this.facingBlend = damp(this.facingBlend, this.heroFacing, 10.0, dt);

    const targetCapeLag = Math.max(-6, Math.min(6, -screenVelX * 1.15));
    this.capeLagX = damp(this.capeLagX, targetCapeLag, 7.5, dt);

    // Spring-damped follow camera with gentle directional look-ahead
    const lookX = (this.velX / Math.max(1, maxSpeed)) * CAMERA_LOOKAHEAD;
    const lookY = (this.velY / Math.max(1, maxSpeed)) * CAMERA_LOOKAHEAD;
    this.camX = damp(this.camX, this.heroX + lookX, CAMERA_DAMP_LAMBDA, dt);
    this.camY = damp(this.camY, this.heroY + lookY, CAMERA_DAMP_LAMBDA, dt);

    // Smooth global & per-sector restoration and hover transitions
    const targetRestoration = getWorldRestorationPercent(state) / 100;
    this.displayRestoration = damp(this.displayRestoration, targetRestoration, 2.4, dt);

    const restoredSet = new Set(state.restoredSectorIds);
    for (const b of SECTOR_BUILDINGS) {
      const id = b.sectorId;
      this.sectorRestoreAlpha[id] = damp(
        this.sectorRestoreAlpha[id],
        restoredSet.has(id) ? 1 : 0,
        2.8,
        dt
      );
      const isHighlighted = this.hoveredSector === id || this.lastNearSector === id;
      this.sectorHoverAlpha[id] = damp(this.sectorHoverAlpha[id], isHighlighted ? 1 : 0, 10.0, dt);
    }

    // Spawn gentle slipstream footstep motes while moving
    this.footstepTimer -= dt;
    if (this.moveBlend > 0.35 && this.footstepTimer <= 0) {
      this.footstepTimer = 0.14;
      this.footsteps.push({
        col: this.heroX,
        row: this.heroY,
        age: 0,
        maxAge: 0.55,
        driftX: -screenVelX * 4,
        driftY: -6,
        radius: 2.8,
      });
      if (this.footsteps.length > 18) {
        this.footsteps.shift();
      }
    }

    for (let i = this.footsteps.length - 1; i >= 0; i -= 1) {
      this.footsteps[i].age += dt;
      if (this.footsteps[i].age >= this.footsteps[i].maxAge) {
        this.footsteps.splice(i, 1);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      this.ripples[i].age += dt;
      if (this.ripples[i].age >= this.ripples[i].maxAge) {
        this.ripples.splice(i, 1);
      }
    }

    // Save hero position only when moved meaningfully (avoids idle localStorage hitching)
    this.posSaveCooldown -= dt;
    if (
      this.posSaveCooldown <= 0 &&
      Math.hypot(this.heroX - this.lastSavedX, this.heroY - this.lastSavedY) > 0.03
    ) {
      this.posSaveCooldown = 0.65;
      this.lastSavedX = this.heroX;
      this.lastSavedY = this.heroY;
      this.callbacks.onHeroMove({
        x: Math.round(this.heroX * 100) / 100,
        y: Math.round(this.heroY * 100) / 100,
      });
    }

    const near = getNearestSectorPad(this.heroX, this.heroY);
    if (near !== this.lastNearSector) {
      this.lastNearSector = near;
      this.callbacks.onNearSectorChange(near);
    }

    // Smooth sinusoidal wind-stream particle drift
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(this.animTime * 1.4 + p.phase) * p.amp) * dt;
      if (p.x > this.width + 36) p.x = -36;
      if (p.y < -28) p.y = this.height + 28;
      if (p.y > this.height + 28) p.y = -28;
    }

    // Smooth cloud bank drift
    const wrapW = this.width + 440;
    for (const cloud of this.clouds) {
      cloud.offsetX = (cloud.offsetX + cloud.speedPx * dt) % wrapW;
    }
  }

  private tryMoveHero(mx: number, my: number): boolean {
    let moved = false;
    const nextX = this.heroX + mx;
    const nextY = this.heroY + my;

    if (isWalkable(nextX, this.heroY)) {
      this.heroX = nextX;
      moved = true;
    } else {
      this.velX *= 0.25;
    }
    if (isWalkable(this.heroX, nextY)) {
      this.heroY = nextY;
      moved = true;
    } else {
      this.velY *= 0.25;
    }
    return moved;
  }

  private render(): void {
    const ctx = this.ctx;
    const state = this.callbacks.getState();
    const restoration = this.displayRestoration;
    const mods = getHeroModifiers(state);
    const { ox, oy } = this.getCameraOffset();

    // 1. Background sky backdrop smoothly shifts from corrupted deep slate-navy to bright skybound Celestia blueprint
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, lerpColor('#08172E', '#0F294A', restoration));
    bgGrad.addColorStop(0.5, lerpColor('#132948', '#CFE3FA', restoration));
    bgGrad.addColorStop(1, lerpColor('#1E3A5F', '#F4F8FD', restoration));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Layered drifting sky-sea cloud banks with smooth camera parallax
    const camIso = this.gridToIso(this.camX - 7.5, this.camY - 7.5);
    const wrapW = this.width + 440;
    for (const cloud of this.clouds) {
      const rawX = (cloud.offsetX - camIso.x * cloud.parallax) % wrapW;
      const cx = (rawX < 0 ? rawX + wrapW : rawX) - 220;
      const cy =
        cloud.yRatio * this.height -
        camIso.y * cloud.parallax * 0.5 +
        Math.sin(this.animTime * 0.45 + cloud.yRatio * 6) * 4;

      const alpha = cloud.opacity * (0.45 + restoration * 0.75);
      ctx.fillStyle =
        restoration > 0.35
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(148, 179, 214, ${alpha * 0.75})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cloud.rx, cloud.ry, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cloud.rx * 0.42, cy + 5, cloud.rx * 0.62, cloud.ry * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cloud.rx * 0.45, cy + 4, cloud.rx * 0.58, cloud.ry * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle parallax blueprint coordinate lines in sky
    const gridShift = ((-camIso.x * 0.15) % 64 + 64) % 64;
    ctx.strokeStyle = restoration > 0.5 ? 'rgba(11, 31, 58, 0.05)' : 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let x = gridShift; x < this.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    // Floating sky-island architectural underside rim
    const cLeft = this.gridToIso(0, MAP_SIZE);
    const cBottom = this.gridToIso(MAP_SIZE, MAP_SIZE);
    const cRight = this.gridToIso(MAP_SIZE, 0);
    const rimDepth = 26;

    ctx.fillStyle = '#08172E';
    ctx.beginPath();
    ctx.moveTo(cLeft.x + ox, cLeft.y + oy);
    ctx.lineTo(cBottom.x + ox, cBottom.y + oy);
    ctx.lineTo(cBottom.x + ox, cBottom.y + oy + rimDepth);
    ctx.lineTo(cLeft.x + ox, cLeft.y + oy + rimDepth * 0.7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#13315C';
    ctx.beginPath();
    ctx.moveTo(cBottom.x + ox, cBottom.y + oy);
    ctx.lineTo(cRight.x + ox, cRight.y + oy);
    ctx.lineTo(cRight.x + ox, cRight.y + oy + rimDepth * 0.7);
    ctx.lineTo(cBottom.x + ox, cBottom.y + oy + rimDepth);
    ctx.closePath();
    ctx.fill();

    // 2. Ground tiles (back-to-front painter's order)
    for (let row = 0; row < MAP_SIZE; row += 1) {
      for (let col = 0; col < MAP_SIZE; col += 1) {
        this.drawTile(col, row, WORLD_GRID[row][col], ox, oy, restoration);
      }
    }

    // Expanding smooth click ripples on ground
    for (const rip of this.ripples) {
      const p = this.gridToIso(rip.col, rip.row);
      const prog = rip.age / rip.maxAge;
      const eased = 1 - Math.pow(1 - prog, 3);
      const rad = 6 + eased * 20;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - prog) * 0.8})`;
      ctx.lineWidth = 2 * (1 - prog * 0.5);
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, rad * 1.4, rad * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active click target reticle
    if (this.clickTarget) {
      const p = this.gridToIso(this.clickTarget.x, this.clickTarget.y);
      const pulse = 7 + Math.sin(this.animTime * 5.2) * 2.0;
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, pulse * 1.35, pulse * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft footstep wind-motes on tarmac
    for (const mote of this.footsteps) {
      const p = this.gridToIso(mote.col, mote.row);
      const prog = mote.age / mote.maxAge;
      const fade = (1 - prog) * 0.45;
      ctx.fillStyle =
        mods.buildStars >= 5
          ? `rgba(251, 191, 36, ${fade})`
          : `rgba(56, 189, 248, ${fade})`;
      ctx.beginPath();
      ctx.arc(
        p.x + ox + mote.driftX * prog,
        p.y + oy + mote.driftY * prog,
        mote.radius * (1 - prog * 0.45),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // 3. Depth-sorted entities: 6 Buildings + Waypoint Pylons + Hero
    type Drawable = { depth: number; draw: () => void };
    const drawables: Drawable[] = [];

    for (const b of SECTOR_BUILDINGS) {
      const restoreAlpha = this.sectorRestoreAlpha[b.sectorId];
      const hoverAlpha = this.sectorHoverAlpha[b.sectorId];

      drawables.push({
        depth: b.col + b.width * 0.5 + b.row + b.depth * 0.5,
        draw: () => this.drawBuilding(b, ox, oy, restoreAlpha, hoverAlpha),
      });

      drawables.push({
        depth: b.padTile.col + b.padTile.row + 0.05,
        draw: () => this.drawWaypointPylon(b.padTile.col, b.padTile.row, ox, oy, restoreAlpha),
      });
    }

    drawables.push({
      depth: this.heroX + this.heroY + 0.15,
      draw: () => this.drawHero(ox, oy, state, mods.hasScoutUav),
    });

    drawables.sort((a, b) => a.depth - b.depth);
    for (const item of drawables) {
      item.draw();
    }

    // Hero callsign overlay above all buildings
    this.drawHeroBadgeOverlay(ox, oy, state);

    // 4. Curved sinusoidal sky wind-ribbons & gentle motes
    for (const p of this.particles) {
      const wave = Math.sin(this.animTime * 2.2 + p.phase) * 3.5;
      const ribbonLen = 14 + restoration * 18;
      ctx.strokeStyle =
        restoration > 0.35
          ? `rgba(56, 189, 248, ${p.alpha * (0.45 + restoration * 0.4)})`
          : `rgba(191, 219, 254, ${p.alpha * 0.55})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + ribbonLen * 0.5, p.y - wave, p.x + ribbonLen, p.y);
      ctx.stroke();
    }

    // 5. Minimal bottom-left campus legend pill inside canvas
    this.drawCanvasHudHints(restoration);
  }

  private drawTile(
    col: number,
    row: number,
    tileType: number,
    ox: number,
    oy: number,
    restoration: number
  ): void {
    const ctx = this.ctx;
    const top = this.gridToIso(col, row);
    const right = this.gridToIso(col + 1, row);
    const bottom = this.gridToIso(col + 1, row + 1);
    const left = this.gridToIso(col, row + 1);

    ctx.beginPath();
    ctx.moveTo(top.x + ox, top.y + oy);
    ctx.lineTo(right.x + ox, right.y + oy);
    ctx.lineTo(bottom.x + ox, bottom.y + oy);
    ctx.lineTo(left.x + ox, left.y + oy);
    ctx.closePath();

    if (tileType === 0) {
      ctx.fillStyle = lerpColor('#132540', '#C7D9EE', restoration);
      ctx.fill();
      ctx.strokeStyle = 'rgba(11, 31, 58, 0.14)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      return;
    }

    if (tileType === TILE_RUNWAY) {
      ctx.fillStyle = lerpColor('#1E3554', '#0F294A', restoration);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      if (col === 7 && row % 2 === 1) {
        const c1 = this.gridToIso(col + 1, row + 0.25);
        const c2 = this.gridToIso(col + 1, row + 0.75);
        const glow = 0.45 + restoration * 0.55;
        ctx.strokeStyle = `rgba(255, 255, 255, ${glow})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(c1.x + ox, c1.y + oy);
        ctx.lineTo(c2.x + ox, c2.y + oy);
        ctx.stroke();
      }
      return;
    }

    if (tileType === TILE_PAD) {
      const building = SECTOR_BUILDINGS.find(
        (b) => b.padTile.col === col && b.padTile.row === row
      );
      const rAlpha = building ? this.sectorRestoreAlpha[building.sectorId] : 0;
      ctx.fillStyle = lerpColor('#E2E8F0', '#DBEAFE', rAlpha);
      ctx.fill();
      ctx.strokeStyle = lerpColor('#0B1F3A', '#1D4ED8', rAlpha);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      const center = this.gridToIso(col + 0.5, row + 0.5);
      const r = 4.2 + Math.sin(this.animTime * 3.2) * 1.1;
      ctx.fillStyle = lerpColor('#0B1F3A', '#1D4ED8', rAlpha);
      ctx.beginPath();
      ctx.arc(center.x + ox, center.y + oy, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (tileType === TILE_BUILDING) {
      ctx.fillStyle = '#0B1F3A';
      ctx.fill();
      return;
    }

    const checker = (col + row) % 2 === 0;
    ctx.fillStyle = checker
      ? lerpColor('#D8E2EE', '#FFFFFF', restoration)
      : lerpColor('#CBD8E8', '#F2F6FC', restoration);
    ctx.fill();
    ctx.strokeStyle = 'rgba(11, 31, 58, 0.12)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  private drawBuilding(
    b: BuildingFootprint,
    ox: number,
    oy: number,
    restoreAlpha: number,
    hoverAlpha: number
  ): void {
    const ctx = this.ctx;
    const sector = getSectorById(b.sectorId);
    const h = b.heightPx;
    const isRestored = restoreAlpha > 0.5;

    const pTop = this.gridToIso(b.col, b.row);
    const pRight = this.gridToIso(b.col + b.width, b.row);
    const pBottom = this.gridToIso(b.col + b.width, b.row + b.depth);
    const pLeft = this.gridToIso(b.col, b.row + b.depth);

    // Subtle ground drop shadow
    ctx.fillStyle = 'rgba(11, 31, 58, 0.22)';
    ctx.beginPath();
    ctx.moveTo(pBottom.x + ox + 10, pBottom.y + oy + 5);
    ctx.lineTo(pRight.x + ox + 14, pRight.y + oy + 6);
    ctx.lineTo(pRight.x + ox, pRight.y + oy);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy);
    ctx.closePath();
    ctx.fill();

    const edgeColor = lerpColor('#0B1F3A', '#1D4ED8', Math.max(hoverAlpha, restoreAlpha * 0.8));
    const edgeWidth = 1 + hoverAlpha * 1.2;

    // Left wall
    ctx.beginPath();
    ctx.moveTo(pLeft.x + ox, pLeft.y + oy);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.lineTo(pLeft.x + ox, pLeft.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = lerpColor('#263850', '#13315C', restoreAlpha);
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = edgeWidth;
    ctx.stroke();

    // Right wall (sunlit)
    ctx.beginPath();
    ctx.moveTo(pBottom.x + ox, pBottom.y + oy);
    ctx.lineTo(pRight.x + ox, pRight.y + oy);
    ctx.lineTo(pRight.x + ox, pRight.y + oy - h);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = lerpColor('#94A6BD', '#E8F0FA', restoreAlpha);
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = edgeWidth;
    ctx.stroke();

    // Roof surface
    ctx.beginPath();
    ctx.moveTo(pTop.x + ox, pTop.y + oy - h);
    ctx.lineTo(pRight.x + ox, pRight.y + oy - h);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.lineTo(pLeft.x + ox, pLeft.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = lerpColor('#CBD5E1', '#FFFFFF', restoreAlpha);
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.3 + hoverAlpha * 1.1;
    ctx.stroke();

    const roofCenter = {
      x: (pTop.x + pBottom.x) * 0.5 + ox,
      y: (pTop.y + pBottom.y) * 0.5 + oy - h,
    };

    if (b.sectorId === 'sky_spire') {
      ctx.strokeStyle = lerpColor('#475569', '#1D4ED8', restoreAlpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x, roofCenter.y);
      ctx.lineTo(roofCenter.x, roofCenter.y - 26);
      ctx.stroke();

      const spin = Math.cos(this.animTime * (0.8 + restoreAlpha * 1.6)) * 14;
      ctx.strokeStyle = lerpColor('#64748B', '#0B1F3A', restoreAlpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x - spin, roofCenter.y - 24);
      ctx.lineTo(roofCenter.x + spin, roofCenter.y - 24);
      ctx.stroke();

      if (restoreAlpha > 0.05) {
        const grad = ctx.createLinearGradient(
          roofCenter.x,
          roofCenter.y - 26,
          roofCenter.x,
          roofCenter.y - 125
        );
        grad.addColorStop(0, `rgba(29, 78, 216, ${0.42 * restoreAlpha})`);
        grad.addColorStop(1, 'rgba(29, 78, 216, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(roofCenter.x - 4, roofCenter.y - 26);
        ctx.lineTo(roofCenter.x + 4, roofCenter.y - 26);
        ctx.lineTo(roofCenter.x + 24, roofCenter.y - 125);
        ctx.lineTo(roofCenter.x - 24, roofCenter.y - 125);
        ctx.closePath();
        ctx.fill();
      }
    } else if (b.sectorId === 'uav_ops') {
      ctx.strokeStyle = lerpColor('#475569', '#1D4ED8', restoreAlpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(roofCenter.x, roofCenter.y, 18, 9, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (restoreAlpha > 0.1) {
        const hoverY = roofCenter.y - 18 + Math.sin(this.animTime * 2.8) * 3.2;
        ctx.globalAlpha = restoreAlpha;
        ctx.fillStyle = '#0B1F3A';
        ctx.fillRect(roofCenter.x - 8, hoverY - 2, 16, 4);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(roofCenter.x - 12, hoverY - 4, 6, 2);
        ctx.fillRect(roofCenter.x + 6, hoverY - 4, 6, 2);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.fillStyle = lerpColor('#475569', '#1D4ED8', restoreAlpha);
      ctx.beginPath();
      ctx.arc(roofCenter.x, roofCenter.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle fading interference pulse on corrupted buildings (smooth wave, no harsh jitter)
    if (restoreAlpha < 0.95) {
      const waveX = Math.sin(this.animTime * 3.4 + b.col) * 2.5;
      ctx.strokeStyle = `rgba(217, 119, 6, ${0.65 * (1 - restoreAlpha)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x - 12 + waveX, roofCenter.y - 8);
      ctx.lineTo(roofCenter.x + 12 + waveX, roofCenter.y - 8);
      ctx.stroke();
    }

    // Crisp floating label pill (gently lifts 2px on hover)
    const labelY = roofCenter.y - (b.sectorId === 'sky_spire' ? 40 : 20) - hoverAlpha * 2.5;
    const labelText = `${sector.shortLabel} • ${sector.name}`;
    ctx.font = '600 11px system-ui, -apple-system, Segoe UI, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const pillW = textW + 24;
    const pillH = 22;

    ctx.fillStyle = isRestored ? '#0B1F3A' : '#FFFFFF';
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.2 + hoverAlpha * 0.9;
    drawRoundedRect(ctx, roofCenter.x - pillW * 0.5, labelY - pillH * 0.5, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = lerpColor('#D97706', '#38BDF8', restoreAlpha);
    ctx.beginPath();
    ctx.arc(roofCenter.x - pillW * 0.5 + 10, labelY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isRestored ? '#FFFFFF' : '#0B1F3A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, roofCenter.x - pillW * 0.5 + 18, labelY + 0.5);
  }

  private drawWaypointPylon(
    col: number,
    row: number,
    ox: number,
    oy: number,
    restoreAlpha: number
  ): void {
    const ctx = this.ctx;
    const pos = this.gridToIso(col + 0.15, row + 0.85);
    const x = pos.x + ox;
    const y = pos.y + oy;
    const floatOffset = Math.sin(this.animTime * 2.4 + col * 0.7) * 2.2;

    ctx.fillStyle = '#0B1F3A';
    ctx.beginPath();
    ctx.ellipse(x, y, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = lerpColor('#D97706', '#38BDF8', restoreAlpha);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 22 + floatOffset);
    ctx.lineTo(x + 4.5, y - 13 + floatOffset);
    ctx.lineTo(x, y - 6 + floatOffset);
    ctx.lineTo(x - 4.5, y - 13 + floatOffset);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (restoreAlpha > 0.05) {
      const beam = ctx.createLinearGradient(x, y - 22, x, y - 56);
      beam.addColorStop(0, `rgba(56, 189, 248, ${0.45 * restoreAlpha})`);
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(x - 2, y - 56, 4, 34);
    }
  }

  private drawHero(ox: number, oy: number, state: GameState, hasScoutUav: boolean): void {
    const iso = this.gridToIso(this.heroX, this.heroY);
    drawAeroHero(this.ctx, {
      x: iso.x + ox,
      y: iso.y + oy,
      scale: 1,
      facing: this.heroFacing,
      facingBlend: this.facingBlend,
      moveBlend: this.moveBlend,
      walkPhase: this.walkPhase,
      capeLagX: this.capeLagX,
      animTime: this.animTime,
      archetypeId: state.hero?.archetypeId,
      equippedGear: state.equippedGear,
      hasScoutUav,
    });
  }

  private drawHeroBadgeOverlay(ox: number, oy: number, state: GameState): void {
    const ctx = this.ctx;
    const iso = this.gridToIso(this.heroX, this.heroY);
    const x = iso.x + ox;
    const y = iso.y + oy;
    const bob = computeHeroBob(this.animTime, this.moveBlend, this.walkPhase);
    const mods = getHeroModifiers(state);
    const arch = getArchetypeById(state.hero?.archetypeId);

    const stars = '★'.repeat(mods.buildStars);
    const badge = state.hero ? `${stars} ${state.hero.name} (${state.hero.studentId})` : 'AE Cadet';
    ctx.font = '600 10.5px system-ui, -apple-system, Segoe UI, sans-serif';
    const bw = ctx.measureText(badge).width + 16;
    ctx.fillStyle = 'rgba(11, 31, 58, 0.94)';
    ctx.strokeStyle = mods.buildStars >= 5 ? '#F59E0B' : arch.accentColor;
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, x - bw * 0.5, y - 62 - bob, bw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, x, y - 53 - bob);
  }

  private drawCanvasHudHints(restoration: number): void {
    const ctx = this.ctx;
    const text = 'Move: WASD / Arrows / Click Tile  •  Interact: [E] or Click Hub';
    ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif';
    const w = ctx.measureText(text).width + 20;

    ctx.fillStyle = restoration > 0.5 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(11, 31, 58, 0.85)';
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.35)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, 14, this.height - 36, w, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = restoration > 0.5 ? '#0B1F3A' : '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 24, this.height - 24);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(ar + (br - ar) * clamped);
  const rg = Math.round(ag + (bg - ag) * clamped);
  const rb = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${rr}, ${rg}, ${rb})`;
}
