import type { SectorId } from '../types/game';

/* World — Campus grid constants
   16x16 isometric campus. Tile types:
   0 = perimeter terrain, 1 = walkable tarmac/plaza, 2 = central runway spine, 3 = sector interaction pad, 4 = solid building footprint. */
export const MAP_SIZE = 16;

export const TILE_TERRAIN = 0;
export const TILE_WALKABLE = 1;
export const TILE_RUNWAY = 2;
export const TILE_PAD = 3;
export const TILE_BUILDING = 4;

export interface BuildingFootprint {
  sectorId: SectorId;
  /** Top-left grid coordinate of the building base */
  col: number;
  row: number;
  width: number;
  depth: number;
  /** Extruded visual height in isometric pixels */
  heightPx: number;
  /** Walkable tile directly in front of the building where [E] interacts */
  padTile: { col: number; row: number };
}

/* World — Six CHED CMO 93 Engineering Hubs arranged symmetrically along the central runway */
export const SECTOR_BUILDINGS: readonly BuildingFootprint[] = [
  {
    sectorId: 'wind_tunnel',
    col: 2,
    row: 2,
    width: 3,
    depth: 2,
    heightPx: 44,
    padTile: { col: 4, row: 4 },
  },
  {
    sectorId: 'avionics_bench',
    col: 11,
    row: 2,
    width: 3,
    depth: 2,
    heightPx: 46,
    padTile: { col: 11, row: 4 },
  },
  {
    sectorId: 'airframe_hangar',
    col: 2,
    row: 6,
    width: 3,
    depth: 2,
    heightPx: 50,
    padTile: { col: 4, row: 8 },
  },
  {
    sectorId: 'propulsion_cell',
    col: 11,
    row: 6,
    width: 3,
    depth: 2,
    heightPx: 48,
    padTile: { col: 11, row: 8 },
  },
  {
    sectorId: 'uav_ops',
    col: 2,
    row: 10,
    width: 3,
    depth: 2,
    heightPx: 36,
    padTile: { col: 4, row: 12 },
  },
  {
    sectorId: 'sky_spire',
    col: 11,
    row: 10,
    width: 3,
    depth: 2,
    heightPx: 72,
    padTile: { col: 11, row: 12 },
  },
] as const;

function buildCampusGrid(): number[][] {
  const grid: number[][] = Array.from({ length: MAP_SIZE }, () =>
    Array.from({ length: MAP_SIZE }, () => TILE_TERRAIN)
  );

  // Walkable inner campus tarmac (1..14)
  for (let r = 1; r < MAP_SIZE - 1; r += 1) {
    for (let c = 1; c < MAP_SIZE - 1; c += 1) {
      grid[r][c] = TILE_WALKABLE;
    }
  }

  // Central Runway Spine (cols 7 and 8)
  for (let r = 1; r < MAP_SIZE - 1; r += 1) {
    grid[r][7] = TILE_RUNWAY;
    grid[r][8] = TILE_RUNWAY;
  }

  // Stamp building footprints and interaction pads
  for (const b of SECTOR_BUILDINGS) {
    for (let r = b.row; r < b.row + b.depth; r += 1) {
      for (let c = b.col; c < b.col + b.width; c += 1) {
        grid[r][c] = TILE_BUILDING;
      }
    }
    grid[b.padTile.row][b.padTile.col] = TILE_PAD;
  }

  return grid;
}

export const WORLD_GRID: readonly (readonly number[])[] = buildCampusGrid();

export function isWalkable(col: number, row: number): boolean {
  const c = Math.floor(col);
  const r = Math.floor(row);
  if (c < 1 || r < 1 || c >= MAP_SIZE - 1 || r >= MAP_SIZE - 1) {
    return false;
  }
  const tile = WORLD_GRID[r][c];
  return tile === TILE_WALKABLE || tile === TILE_RUNWAY || tile === TILE_PAD;
}

export function getBuildingAtTile(col: number, row: number): BuildingFootprint | null {
  for (const b of SECTOR_BUILDINGS) {
    if (col >= b.col && col < b.col + b.width && row >= b.row && row < b.row + b.depth) {
      return b;
    }
  }
  return null;
}

export function getNearestSectorPad(x: number, y: number, maxDist = 1.65): SectorId | null {
  let closest: SectorId | null = null;
  let bestDist = maxDist;
  for (const b of SECTOR_BUILDINGS) {
    const px = b.padTile.col + 0.5;
    const py = b.padTile.row + 0.5;
    const dist = Math.hypot(x - px, y - py);
    if (dist <= bestDist) {
      bestDist = dist;
      closest = b.sectorId;
    }
  }
  return closest;
}
