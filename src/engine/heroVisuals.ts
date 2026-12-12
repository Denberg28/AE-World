import {
  DEFAULT_EQUIPPED_GEAR,
  computeBuildTier,
  getArchetypeById,
  getGearById,
} from '../data/charactersAndGear';
import type { EquippedGear, HeroArchetypeId } from '../types/game';

export interface DrawHeroOptions {
  x: number;
  y: number;
  scale?: number;
  facing?: 1 | -1;
  isMoving?: boolean;
  animTime: number;
  archetypeId?: HeroArchetypeId;
  equippedGear?: EquippedGear;
  hasScoutUav?: boolean;
}

/* Characters — Live Aero-Traveler Renderer (Ragtag Beginner -> Imperial Sky Sovereign)
   Shared between the 2.5D isometric overworld (scale=1) and Character Creation / Gear Forge showcase (scale=2.5). */
export function drawAeroHero(ctx: CanvasRenderingContext2D, opts: DrawHeroOptions): void {
  const scale = opts.scale ?? 1;
  const facing = opts.facing ?? 1;
  const t = opts.animTime;
  const archetype = getArchetypeById(opts.archetypeId);
  const gear = opts.equippedGear ?? DEFAULT_EQUIPPED_GEAR;
  const build = computeBuildTier(gear);

  const wingsTier = getGearById(gear.wings)?.tier ?? 1;
  const headTier = getGearById(gear.headgear)?.tier ?? 1;
  const attireTier = getGearById(gear.attire)?.tier ?? 1;
  const relicTier = getGearById(gear.relic)?.tier ?? 1;

  const bob = opts.isMoving ? Math.abs(Math.sin(t * 11)) * 3.8 : Math.sin(t * 2.6) * 1.4;
  const capeSway = Math.sin(t * (opts.isMoving ? 9 : 3.2)) * (opts.isMoving ? 4.5 : 2.2);

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(scale, scale);

  // 1. Ground resonance ring & shadow (intensifies from subtle shadow to radiant Imperial sigil)
  if (build.buildStars >= 4) {
    const pulse = 1 + Math.sin(t * 3) * 0.08;
    ctx.strokeStyle =
      build.buildStars >= 5 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 16 * pulse, 7.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(11, 31, 58, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 11, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Back Slot: Flight Rig / Wings (behind body)
  drawWingsLayer(ctx, wingsTier, t, bob, archetype.accentColor);

  // 3. Flowing Cape / Mantle for Vanguard & Imperial attire
  if (attireTier >= 3) {
    const capeLen = attireTier === 4 ? 22 : 16;
    ctx.fillStyle = attireTier === 4 ? '#0B1F3A' : archetype.cloakColor;
    ctx.beginPath();
    ctx.moveTo(-7, -23 - bob);
    ctx.lineTo(7, -23 - bob);
    ctx.lineTo(10 + capeSway * 0.6, -23 + capeLen - bob * 0.4);
    ctx.lineTo(-11 + capeSway, -23 + capeLen + 2 - bob * 0.4);
    ctx.closePath();
    ctx.fill();

    // Luminous inner cape hem
    ctx.strokeStyle = attireTier === 4 ? '#F59E0B' : '#38BDF8';
    ctx.lineWidth = attireTier === 4 ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.moveTo(-10 + capeSway, -23 + capeLen + 1 - bob * 0.4);
    ctx.lineTo(9 + capeSway * 0.6, -23 + capeLen - bob * 0.4);
    ctx.stroke();
  }

  // 4. Imperial Astrolabe Halo (behind head)
  if (headTier === 4) {
    drawImperialHalo(ctx, 0, -34 - bob, t);
  }

  // 5. Boots & Legs
  ctx.fillStyle = attireTier === 1 ? '#475569' : '#0B1F3A';
  ctx.fillRect(-5, -9 - bob * 0.3, 4, 9);
  ctx.fillRect(1, -9 - bob * 0.3, 4, 9);
  if (attireTier === 4) {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-5, -4 - bob * 0.3, 4, 1.5);
    ctx.fillRect(1, -4 - bob * 0.3, 4, 1.5);
  }

  // 6. Body Slot: Flight Attire (Ragtag -> Academy -> Vanguard -> Imperial)
  drawAttireLayer(ctx, attireTier, bob, archetype.accentColor);

  // 7. Head, Stylized Anime Hair & Headgear / Visor
  drawHeadLayer(ctx, headTier, bob, facing, archetype.hairColor, archetype.accentColor);

  // 8. Accessory Slot: Engineering Relic / Floating Scepter
  drawRelicLayer(ctx, relicTier, t, bob, facing);

  // 9. Optional Autonomous Scout UAV Companion Perk
  if (opts.hasScoutUav) {
    const orbitAngle = t * 2.1;
    const ux = Math.cos(orbitAngle) * 30;
    const uy = -34 + Math.sin(orbitAngle) * 11;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, -22 - bob);
    ctx.lineTo(ux, uy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0B1F3A';
    fillRoundedRect(ctx, ux - 7, uy - 2.5, 14, 5, 2.5);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(ux - 8, uy - 3, 3.2, 0, Math.PI * 2);
    ctx.arc(ux + 8, uy - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Imperial Starlight Motes floating around Tier IV builds
  if (build.buildStars >= 5) {
    for (let i = 0; i < 4; i += 1) {
      const a = t * 1.4 + i * (Math.PI * 0.5);
      const sx = Math.cos(a) * 20;
      const sy = -22 + Math.sin(a * 1.3) * 13;
      drawStarSparkle(ctx, sx, sy, 3.2, i % 2 === 0 ? '#FBBF24' : '#38BDF8');
    }
  }

  ctx.restore();
}

/* Characters — Showcase Stage Renderer for Character Creation & Gear Forge Modals */
export function drawHeroShowcaseStage(
  canvas: HTMLCanvasElement,
  archetypeId: HeroArchetypeId,
  equippedGear: EquippedGear,
  animTime: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const archetype = getArchetypeById(archetypeId);
  const build = computeBuildTier(equippedGear);

  // Skybound Celestia-Blueprint backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0B1F3A');
  bg.addColorStop(0.55, '#13315C');
  bg.addColorStop(1, '#DCEAF9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Blueprint starlight astrolabe ring behind hero
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -6, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = build.buildStars >= 4 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(56, 189, 248, 0.3)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, -6, 48, animTime * 0.4, animTime * 0.4 + Math.PI * 1.65);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Floating luminous dais platform
  const daisGrad = ctx.createLinearGradient(w * 0.25, h * 0.78, w * 0.75, h * 0.88);
  daisGrad.addColorStop(0, '#FFFFFF');
  daisGrad.addColorStop(1, '#BFDBFE');
  ctx.fillStyle = daisGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.81, 68, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = build.buildStars >= 5 ? '#F59E0B' : '#1D4ED8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Render full scaled hero on pedestal
  drawAeroHero(ctx, {
    x: w * 0.5,
    y: h * 0.79,
    scale: 2.35,
    facing: 1,
    isMoving: false,
    animTime,
    archetypeId,
    equippedGear,
    hasScoutUav: false,
  });

  // Top-left Resonance badge & Stars
  const stars = '★'.repeat(build.buildStars) + '☆'.repeat(5 - build.buildStars);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 11px Segoe UI, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(archetype.resonanceElement.toUpperCase(), 12, 18);

  ctx.fillStyle = build.buildStars >= 4 ? '#FBBF24' : '#93C5FD';
  ctx.font = '700 13px Segoe UI, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(stars, w - 12, 19);

  // Bottom build tier pill
  ctx.fillStyle = 'rgba(11, 31, 58, 0.88)';
  fillRoundedRect(ctx, 12, h - 28, w - 24, 20, 6);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 10.5px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${build.buildTierName}  •  Gear Power ${build.gearPower}`, w * 0.5, h - 14.5);
}

function drawWingsLayer(
  ctx: CanvasRenderingContext2D,
  tier: number,
  t: number,
  bob: number,
  accent: string
): void {
  const flap = Math.sin(t * 3.6) * (tier === 4 ? 3.5 : 1.5);

  if (tier === 1) {
    // Ragtag patched canvas glider pack
    ctx.fillStyle = '#64748B';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7, -23 - bob);
    ctx.lineTo(-16, -27 - bob);
    ctx.lineTo(-14, -15 - bob);
    ctx.lineTo(-7, -14 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(7, -23 - bob);
    ctx.lineTo(15, -26 - bob);
    ctx.lineTo(14, -15 - bob);
    ctx.lineTo(7, -14 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Duct tape patch stripe
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-14, -22 - bob, 5, 2.5);
    return;
  }

  if (tier === 2) {
    // Academy carbon twin winglets
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0B1F3A';
    ctx.lineWidth = 1.2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -22 - bob);
      ctx.lineTo(dir * 18, -30 - bob + flap * 0.4);
      ctx.lineTo(dir * 15, -16 - bob);
      ctx.lineTo(dir * 6, -15 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  if (tier === 3) {
    // Vanguard cobalt swept aero-wings with luminous tips
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#1D4ED8';
      ctx.strokeStyle = '#0B1F3A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(dir * 6, -23 - bob);
      ctx.lineTo(dir * 24, -34 - bob + flap);
      ctx.lineTo(dir * 20, -18 - bob + flap * 0.5);
      ctx.lineTo(dir * 6, -15 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dir * 13, -27 - bob + flap * 0.5);
      ctx.lineTo(dir * 23, -33 - bob + flap);
      ctx.stroke();
    }
    return;
  }

  // Tier 4: Imperial Celestia Seraph Wings (layered white + royal gold + sky glow)
  for (const dir of [-1, 1]) {
    // Outer upper pinion
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(dir * 6, -24 - bob);
    ctx.lineTo(dir * 29, -40 - bob + flap);
    ctx.lineTo(dir * 25, -24 - bob + flap * 0.7);
    ctx.lineTo(dir * 8, -18 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lower secondary cobalt/cerulean pinion
    ctx.fillStyle = '#DBEAFE';
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(dir * 7, -18 - bob);
    ctx.lineTo(dir * 22, -21 - bob + flap * 0.8);
    ctx.lineTo(dir * 16, -11 - bob + flap * 0.4);
    ctx.lineTo(dir * 6, -13 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing resonance accent vein
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dir * 10, -25 - bob);
    ctx.lineTo(dir * 24, -34 - bob + flap * 0.9);
    ctx.stroke();
  }
}

function drawAttireLayer(
  ctx: CanvasRenderingContext2D,
  tier: number,
  bob: number,
  accent: string
): void {
  if (tier === 1) {
    // Ragtag patched slate jumpsuit
    ctx.fillStyle = '#475569';
    fillRoundedRect(ctx, -8, -25 - bob, 16, 17, 4);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-5, -20 - bob, 5, 5);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(2, -16 - bob, 4, 3);
    return;
  }

  if (tier === 2) {
    // Academy crisp white tunic + dark blue sash
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0B1F3A';
    ctx.lineWidth = 1.1;
    fillRoundedRect(ctx, -8, -25 - bob, 16, 17, 5);
    ctx.stroke();
    ctx.fillStyle = '#0B1F3A';
    ctx.fillRect(-7, -24 - bob, 14, 4);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(-6, -17 - bob, 12, 2.5);
    return;
  }

  if (tier === 3) {
    // Vanguard aerospace navy jacket with luminous telemetry sash
    ctx.fillStyle = '#13315C';
    fillRoundedRect(ctx, -8.5, -25.5 - bob, 17, 17.5, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-3, -24 - bob, 6, 14);
    ctx.fillStyle = accent;
    ctx.fillRect(-7, -20 - bob, 14, 2.5);
    return;
  }

  // Tier 4: Imperial Sky-Regent Regalia (white & navy gilded coat + pauldrons)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 1.2;
  fillRoundedRect(ctx, -9, -26 - bob, 18, 18, 5);
  ctx.stroke();

  // Royal navy chest tabard
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(-4, -25 - bob, 8, 16);

  // Gilded pauldrons & central diamond crest
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(-10, -25.5 - bob, 4.5, 4);
  ctx.fillRect(5.5, -25.5 - bob, 4.5, 4);
  ctx.fillRect(-7, -14 - bob, 14, 2.2);

  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(0, -23 - bob);
  ctx.lineTo(3, -19.5 - bob);
  ctx.lineTo(0, -16 - bob);
  ctx.lineTo(-3, -19.5 - bob);
  ctx.closePath();
  ctx.fill();
}

function drawHeadLayer(
  ctx: CanvasRenderingContext2D,
  headTier: number,
  bob: number,
  facing: 1 | -1,
  hairColor: string,
  accent: string
): void {
  const cy = -32 - bob;

  // Stylized anime hair silhouette behind face
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, cy - 1, 8.6, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(7, cy + 4);
  ctx.lineTo(-7, cy + 4);
  ctx.closePath();
  ctx.fill();

  // Face / helmet base
  ctx.fillStyle = '#FFF7ED';
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, cy, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Anime bangs fringe
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.moveTo(-7, cy - 2);
  ctx.quadraticCurveTo(0, cy - 10, 7, cy - 2);
  ctx.lineTo(3, cy - 1);
  ctx.lineTo(0, cy - 4);
  ctx.lineTo(-3, cy - 1);
  ctx.closePath();
  ctx.fill();

  // Expressive eyes
  const ex = facing === 1 ? 1.2 : -1.2;
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(-2.8 + ex, cy - 0.5, 1.8, 2.4);
  ctx.fillRect(1.5 + ex, cy - 0.5, 1.8, 2.4);

  // Headgear per tier
  if (headTier === 1) {
    // Cracked brass scrapyard goggles resting on forehead
    ctx.fillStyle = '#B45309';
    fillRoundedRect(ctx, -6.5, cy - 7.5, 13, 3.8, 1.8);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(-2.5, cy - 5.6, 1.7, 0, Math.PI * 2);
    ctx.arc(2.5, cy - 5.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (headTier === 2) {
    // Academy Blueprint HUD Visor
    ctx.fillStyle = 'rgba(29, 78, 216, 0.82)';
    fillRoundedRect(ctx, -5.5 + ex * 0.5, cy - 2, 11, 3.6, 1.8);
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(-3 + ex * 0.5, cy - 1.2, 4, 1);
  } else if (headTier === 3) {
    // Vanguard Telemetry Circlet
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, cy - 4.5, 7, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, cy - 11.5);
    ctx.lineTo(2.4, cy - 7.5);
    ctx.lineTo(0, cy - 5.5);
    ctx.lineTo(-2.4, cy - 7.5);
    ctx.closePath();
    ctx.fill();
  } else {
    // Imperial Royal Crown Tiara
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-6, cy - 6);
    ctx.lineTo(-4, cy - 11.5);
    ctx.lineTo(0, cy - 8.5);
    ctx.lineTo(0, cy - 13);
    ctx.lineTo(4, cy - 11.5);
    ctx.lineTo(6, cy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, cy - 8.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawImperialHalo(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.6);

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    drawStarSparkle(ctx, Math.cos(a) * 14.5, Math.sin(a) * 14.5, 2.5, '#FBBF24');
  }
  ctx.restore();
}

function drawRelicLayer(
  ctx: CanvasRenderingContext2D,
  tier: number,
  t: number,
  bob: number,
  facing: 1 | -1
): void {
  const rx = facing * 12;
  const floatY = -16 - bob + Math.sin(t * 4) * 2.5;

  if (tier === 1) {
    // Simple wrench / slide rule at hip
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx * 0.7, -14 - bob);
    ctx.lineTo(rx * 0.95, -9 - bob);
    ctx.stroke();
    return;
  }

  if (tier === 2) {
    // Academy Pitot-Multimeter wand
    ctx.fillStyle = '#0B1F3A';
    fillRoundedRect(ctx, rx * 0.75 - 2, -17 - bob, 4, 7, 1.5);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(rx * 0.75 - 1, -16 - bob, 2, 2);
    return;
  }

  if (tier === 3) {
    // Floating Vanguard Holographic CFD Astrolabe
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rx * 1.15, floatY - 4, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.arc(rx * 1.15, floatY - 4, 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Tier 4: Orbiting Imperial Aether-Core Scepter
  const sx = rx * 1.35;
  const sy = floatY - 5;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(sx, sy + 9);
  ctx.lineTo(sx, sy - 6);
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 11);
  ctx.lineTo(sx + 4, sy - 6);
  ctx.lineTo(sx, sy - 1);
  ctx.lineTo(sx - 4, sy - 6);
  ctx.closePath();
  ctx.fill();
  drawStarSparkle(ctx, sx, sy - 6, 3.6, '#FFFFFF');
}

function drawStarSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.32, y - r * 0.32);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.32, y + r * 0.32);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.32, y + r * 0.32);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.32, y - r * 0.32);
  ctx.closePath();
  ctx.fill();
}

function fillRoundedRect(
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
  ctx.fill();
}
