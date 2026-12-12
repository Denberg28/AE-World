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
import { drawAeroHero } from './heroVisuals';
import { getHeroModifiers, getWorldRestorationPercent } from './state';
import type { GameState, SectorId } from '../types/game';

/* World — Isometric projection constants
   Edit TILE_W and TILE_H (px) to zoom the 2.5D grid scale. Keep TILE_W = 2 * TILE_H for 2:1 dimetric clarity. */
const TILE_W = 68;
const TILE_H = 34;
const BASE_HERO_SPEED = 4.2; // tiles per second

interface DriftParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export interface IsoRendererCallbacks {
  getState: () => GameState;
  onHeroMove: (pos: { x: number; y: number }) => void;
  onNearSectorChange: (sectorId: SectorId | null) => void;
  onInteractSector: (sectorId: SectorId) => void;
  isModalOpen: () => boolean;
}

/* World — 2.5D Isometric Canvas Engine
   Handles depth-sorted tiles, extruded 3D buildings, hero animation, scout UAV companion,
   keyboard/click-to-move traversal, and progressive world purification visuals. */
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
  private heroFacing: 1 | -1 = 1;
  private isMoving = false;
  private clickTarget: { x: number; y: number; pendingSector?: SectorId } | null = null;
  private hoveredSector: SectorId | null = null;
  private lastNearSector: SectorId | null = null;
  private posSaveCooldown = 0;

  private particles: DriftParticle[] = [];

  constructor(canvas: HTMLCanvasElement, callbacks: IsoRendererCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D rendering context.');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    const initialPos = callbacks.getState().heroPos;
    this.heroX = initialPos.x;
    this.heroY = initialPos.y;

    this.initParticles();
    this.bindEvents();
    this.handleResize();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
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
    this.clickTarget = null;
  }

  public walkToSector(sectorId: SectorId): void {
    const b = SECTOR_BUILDINGS.find((item) => item.sectorId === sectorId);
    if (!b) return;
    this.clickTarget = {
      x: b.padTile.col + 0.5,
      y: b.padTile.row + 0.5,
      pendingSector: sectorId,
    };
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.canvas.removeEventListener('mousemove', this.onCanvasMove);
  }

  private initParticles(): void {
    this.particles = Array.from({ length: 28 }, (_, i) => ({
      x: (i * 97) % 1200,
      y: (i * 53) % 700,
      vx: 14 + (i % 5) * 6,
      vy: -4 + (i % 3) * 3,
      size: 2 + (i % 3),
      alpha: 0.25 + (i % 4) * 0.1,
    }));
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('click', this.onCanvasClick);
    this.canvas.addEventListener('mousemove', this.onCanvasMove);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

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
    const heroIso = this.gridToIso(this.heroX, this.heroY);
    return {
      ox: this.width * 0.5 - heroIso.x,
      oy: this.height * 0.54 - heroIso.y,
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

    // Clicking directly on a sector pad also opens it on arrival
    const padBuilding = SECTOR_BUILDINGS.find(
      (b) => b.padTile.col === tc && b.padTile.row === tr
    );
    if (padBuilding) {
      this.walkToSector(padBuilding.sectorId);
      return;
    }

    if (isWalkable(col, row)) {
      this.clickTarget = { x: col, y: row };
    }
  };

  private update(dt: number): void {
    const state = this.callbacks.getState();
    const mods = getHeroModifiers(state);
    const speed = BASE_HERO_SPEED * mods.moveSpeedMultiplier;

    let dx = 0;
    let dy = 0;

    if (!this.callbacks.isModalOpen()) {
      // Screen-aligned isometric directional controls (W=up-screen, S=down-screen, A=left, D=right)
      const up = this.keys.has('w') || this.keys.has('arrowup');
      const down = this.keys.has('s') || this.keys.has('arrowdown');
      const left = this.keys.has('a') || this.keys.has('arrowleft');
      const right = this.keys.has('d') || this.keys.has('arrowright');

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
    }

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.tryMoveHero((dx / len) * speed * dt, (dy / len) * speed * dt);
      this.isMoving = true;
    } else if (this.clickTarget) {
      const tx = this.clickTarget.x - this.heroX;
      const ty = this.clickTarget.y - this.heroY;
      const dist = Math.hypot(tx, ty);
      if (dist < 0.14) {
        const pending = this.clickTarget.pendingSector;
        this.clickTarget = null;
        this.isMoving = false;
        if (pending) {
          this.callbacks.onInteractSector(pending);
        }
      } else {
        const step = Math.min(dist, speed * dt);
        const moved = this.tryMoveHero((tx / dist) * step, (ty / dist) * step);
        this.isMoving = moved;
        if (!moved) {
          // Stop cleanly if blocked by a building corner
          this.clickTarget = null;
        }
      }
    } else {
      this.isMoving = false;
    }

    if (dx - dy > 0.05) this.heroFacing = 1;
    else if (dx - dy < -0.05) this.heroFacing = -1;

    // Periodic hero position sync to state (non-blocking)
    this.posSaveCooldown -= dt;
    if (this.posSaveCooldown <= 0) {
      this.posSaveCooldown = 0.6;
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

    // Drift particles (atmospheric corruption -> clean airflow streaks)
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x > this.width + 20) p.x = -20;
      if (p.y < -20) p.y = this.height + 20;
      if (p.y > this.height + 20) p.y = -20;
    }
  }

  private tryMoveHero(mx: number, my: number): boolean {
    let moved = false;
    const nextX = this.heroX + mx;
    const nextY = this.heroY + my;

    if (isWalkable(nextX, this.heroY)) {
      this.heroX = nextX;
      moved = true;
    }
    if (isWalkable(this.heroX, nextY)) {
      this.heroY = nextY;
      moved = true;
    }
    return moved;
  }

  private render(): void {
    const ctx = this.ctx;
    const state = this.callbacks.getState();
    const restoration = getWorldRestorationPercent(state) / 100;
    const restoredSet = new Set(state.restoredSectorIds);
    const mods = getHeroModifiers(state);
    const { ox, oy } = this.getCameraOffset();

    // 1. Background sky backdrop shifts from corrupted deep slate-navy to bright skybound Celestia blueprint
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, lerpColor('#08172E', '#0F294A', restoration));
    bgGrad.addColorStop(0.5, lerpColor('#132948', '#CFE3FA', restoration));
    bgGrad.addColorStop(1, lerpColor('#1E3A5F', '#F4F8FD', restoration));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Drifting sky-sea cloud banks beneath the floating archipelago
    for (let i = 0; i < 6; i += 1) {
      const cx = ((this.animTime * (8 + i * 2) + i * 240) % (this.width + 260)) - 130;
      const cy = 70 + (i % 3) * (this.height * 0.34);
      ctx.fillStyle =
        restoration > 0.4
          ? `rgba(255, 255, 255, ${0.24 + (i % 2) * 0.12})`
          : `rgba(148, 179, 214, ${0.1 + (i % 2) * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 110 + (i % 3) * 30, 26 + (i % 2) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle celestial blueprint grid lines in sky
    ctx.strokeStyle = restoration > 0.5 ? 'rgba(11, 31, 58, 0.05)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 64) {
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
        this.drawTile(col, row, WORLD_GRID[row][col], ox, oy, restoration, restoredSet);
      }
    }

    // Click target reticle (cerulean Genshin-style waypoint ring)
    if (this.clickTarget) {
      const p = this.gridToIso(this.clickTarget.x, this.clickTarget.y);
      const pulse = 6 + Math.sin(this.animTime * 7) * 2.5;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, pulse * 1.4, pulse * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Depth-sorted entities: 6 Buildings + Waypoint Pylons + Hero
    type Drawable = { depth: number; draw: () => void };
    const drawables: Drawable[] = [];

    for (const b of SECTOR_BUILDINGS) {
      drawables.push({
        depth: b.col + b.width * 0.5 + b.row + b.depth * 0.5,
        draw: () =>
          this.drawBuilding(
            b,
            ox,
            oy,
            restoredSet.has(b.sectorId),
            this.hoveredSector === b.sectorId || this.lastNearSector === b.sectorId
          ),
      });

      // Glowing Resonance Waypoint crystal beside each sector pad
      drawables.push({
        depth: b.padTile.col + b.padTile.row + 0.05,
        draw: () => this.drawWaypointPylon(b.padTile.col, b.padTile.row, ox, oy, restoredSet.has(b.sectorId)),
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

    // Draw hero callsign pill on top so adjacent building labels never occlude it
    this.drawHeroBadgeOverlay(ox, oy, state);

    // 4. Atmospheric wind-streams & sky-motes
    for (const p of this.particles) {
      if (restoration < 0.65) {
        ctx.fillStyle = `rgba(191, 219, 254, ${p.alpha * 0.8})`;
        ctx.fillRect(p.x, p.y, p.size * 3.5, 1.5);
      } else {
        ctx.strokeStyle = `rgba(56, 189, 248, ${p.alpha * 0.65})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + 12, p.y - 4, p.x + 26, p.y - 1);
        ctx.stroke();
      }
    }

    // 5. Minimal bottom-left campus compass / legend pill inside canvas
    this.drawCanvasHudHints(restoration);
  }

  private drawTile(
    col: number,
    row: number,
    tileType: number,
    ox: number,
    oy: number,
    restoration: number,
    restoredSet: Set<SectorId>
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
      // Perimeter apron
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

      // White runway centerline dash
      if (col === 7 && row % 2 === 1) {
        const c1 = this.gridToIso(col + 1, row + 0.25);
        const c2 = this.gridToIso(col + 1, row + 0.75);
        ctx.strokeStyle = restoration > 0.3 ? '#FFFFFF' : 'rgba(255,255,255,0.45)';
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
      const isRestored = building ? restoredSet.has(building.sectorId) : false;
      ctx.fillStyle = isRestored ? '#DBEAFE' : '#E2E8F0';
      ctx.fill();
      ctx.strokeStyle = isRestored ? '#1D4ED8' : '#0B1F3A';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pulsing interaction diamond
      const center = this.gridToIso(col + 0.5, row + 0.5);
      const r = 4.5 + Math.sin(this.animTime * 4.5) * 1.5;
      ctx.fillStyle = isRestored ? '#1D4ED8' : '#0B1F3A';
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

    // Standard walkable white-blueprint tarmac tile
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
    isRestored: boolean,
    isHighlighted: boolean
  ): void {
    const ctx = this.ctx;
    const sector = getSectorById(b.sectorId);
    const h = b.heightPx;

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

    // Left wall (west-facing)
    ctx.beginPath();
    ctx.moveTo(pLeft.x + ox, pLeft.y + oy);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.lineTo(pLeft.x + ox, pLeft.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = isRestored ? '#13315C' : '#263850';
    ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#1D4ED8' : '#0B1F3A';
    ctx.lineWidth = isHighlighted ? 2 : 1;
    ctx.stroke();

    // Right wall (south-facing, brighter sunlit side)
    ctx.beginPath();
    ctx.moveTo(pBottom.x + ox, pBottom.y + oy);
    ctx.lineTo(pRight.x + ox, pRight.y + oy);
    ctx.lineTo(pRight.x + ox, pRight.y + oy - h);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = isRestored ? '#E8F0FA' : '#94A6BD';
    ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#1D4ED8' : '#0B1F3A';
    ctx.lineWidth = isHighlighted ? 2 : 1;
    ctx.stroke();

    // Roof surface
    ctx.beginPath();
    ctx.moveTo(pTop.x + ox, pTop.y + oy - h);
    ctx.lineTo(pRight.x + ox, pRight.y + oy - h);
    ctx.lineTo(pBottom.x + ox, pBottom.y + oy - h);
    ctx.lineTo(pLeft.x + ox, pLeft.y + oy - h);
    ctx.closePath();
    ctx.fillStyle = isRestored ? '#FFFFFF' : '#CBD5E1';
    ctx.fill();
    ctx.strokeStyle = isRestored ? '#1D4ED8' : '#0B1F3A';
    ctx.lineWidth = isHighlighted ? 2.4 : 1.4;
    ctx.stroke();

    // Roof aerospace feature per sector
    const roofCenter = {
      x: (pTop.x + pBottom.x) * 0.5 + ox,
      y: (pTop.y + pBottom.y) * 0.5 + oy - h,
    };

    if (b.sectorId === 'sky_spire') {
      // Control Tower Spire + rotating radar bar
      ctx.strokeStyle = isRestored ? '#1D4ED8' : '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x, roofCenter.y);
      ctx.lineTo(roofCenter.x, roofCenter.y - 26);
      ctx.stroke();

      const spin = isRestored ? Math.cos(this.animTime * 3) * 14 : 9;
      ctx.strokeStyle = isRestored ? '#0B1F3A' : '#64748B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x - spin, roofCenter.y - 24);
      ctx.lineTo(roofCenter.x + spin, roofCenter.y - 24);
      ctx.stroke();

      if (isRestored) {
        // Sky restoration light beacon
        const grad = ctx.createLinearGradient(roofCenter.x, roofCenter.y - 26, roofCenter.x, roofCenter.y - 120);
        grad.addColorStop(0, 'rgba(29, 78, 216, 0.45)');
        grad.addColorStop(1, 'rgba(29, 78, 216, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(roofCenter.x - 4, roofCenter.y - 26);
        ctx.lineTo(roofCenter.x + 4, roofCenter.y - 26);
        ctx.lineTo(roofCenter.x + 24, roofCenter.y - 120);
        ctx.lineTo(roofCenter.x - 24, roofCenter.y - 120);
        ctx.closePath();
        ctx.fill();
      }
    } else if (b.sectorId === 'uav_ops') {
      // Helipad circle + hovering test drone when restored
      ctx.strokeStyle = isRestored ? '#1D4ED8' : '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(roofCenter.x, roofCenter.y, 18, 9, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (isRestored) {
        const hoverY = roofCenter.y - 18 + Math.sin(this.animTime * 4) * 4;
        ctx.fillStyle = '#0B1F3A';
        ctx.fillRect(roofCenter.x - 8, hoverY - 2, 16, 4);
        ctx.fillStyle = '#1D4ED8';
        ctx.fillRect(roofCenter.x - 12, hoverY - 4, 6, 2);
        ctx.fillRect(roofCenter.x + 6, hoverY - 4, 6, 2);
      }
    } else {
      // Clean aerospace roof stripe & status beacon
      ctx.fillStyle = isRestored ? '#1D4ED8' : '#475569';
      ctx.beginPath();
      ctx.arc(roofCenter.x, roofCenter.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Corrupted static interference glyph on un-restored buildings
    if (!isRestored) {
      const jitter = Math.sin(this.animTime * 11 + b.col) * 3;
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(roofCenter.x - 12 + jitter, roofCenter.y - 8);
      ctx.lineTo(roofCenter.x + 12 + jitter, roofCenter.y - 8);
      ctx.stroke();
    }

    // Minimal floating crisp label pill above roof
    const labelY = roofCenter.y - (b.sectorId === 'sky_spire' ? 40 : 20);
    const labelText = `${sector.shortLabel} • ${sector.name}`;
    ctx.font = '600 11px system-ui, -apple-system, Segoe UI, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const pillW = textW + 24;
    const pillH = 22;

    ctx.fillStyle = isRestored ? '#0B1F3A' : '#FFFFFF';
    ctx.strokeStyle = isRestored ? '#1D4ED8' : '#0B1F3A';
    ctx.lineWidth = isHighlighted ? 2 : 1.2;
    drawRoundedRect(ctx, roofCenter.x - pillW * 0.5, labelY - pillH * 0.5, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    // Status dot inside pill
    ctx.fillStyle = isRestored ? '#38BDF8' : '#D97706';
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
    isRestored: boolean
  ): void {
    const ctx = this.ctx;
    const pos = this.gridToIso(col + 0.15, row + 0.85);
    const x = pos.x + ox;
    const y = pos.y + oy;
    const floatOffset = Math.sin(this.animTime * 3.5 + col) * 2.5;

    // Pedestal base
    ctx.fillStyle = '#0B1F3A';
    ctx.beginPath();
    ctx.ellipse(x, y, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Floating crystalline waypoint obelisk
    ctx.fillStyle = isRestored ? '#38BDF8' : '#D97706';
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

    if (isRestored) {
      const beam = ctx.createLinearGradient(x, y - 22, x, y - 54);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(x - 2, y - 54, 4, 32);
    }
  }

  private drawHero(ox: number, oy: number, state: GameState, hasScoutUav: boolean): void {
    const iso = this.gridToIso(this.heroX, this.heroY);
    drawAeroHero(this.ctx, {
      x: iso.x + ox,
      y: iso.y + oy,
      scale: 1,
      facing: this.heroFacing,
      isMoving: this.isMoving,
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
    const bob = this.isMoving ? Math.abs(Math.sin(this.animTime * 11)) * 4 : Math.sin(this.animTime * 2.5) * 1.2;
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
