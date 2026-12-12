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
  /** Continuous smoothed facing in [-1, 1] so eyes/visor/relic glide smoothly when turning. */
  facingBlend?: number;
  isMoving?: boolean;
  /** Continuous smoothed movement intensity in [0, 1] to avoid idle<->run phase pops. */
  moveBlend?: number;
  /** Monotonically advancing walk phase (rad) for continuous stride and bobbing. */
  walkPhase?: number;
  /** Horizontal cloth drag offset (px) opposite screen-space travel velocity. */
  capeLagX?: number;
  animTime: number;
  archetypeId?: HeroArchetypeId;
  equippedGear?: EquippedGear;
  hasScoutUav?: boolean;
}

/* Characters — Continuous Hero Bob Calculation
   Shared between drawAeroHero and isoRenderer badge overlay so nameplates never desync from head height. */
export function computeHeroBob(animTime: number, moveBlend: number, walkPhase?: number): number {
  const m = Math.min(1, Math.max(0, moveBlend));
  const idleBob = Math.sin(animTime * 2.4) * 1.35;
  const phase = walkPhase ?? animTime * 9.5;
  // Smooth raised-cosine double-step stride bounce (C1 continuous, no sharp V-notch at 0)
  const strideBob = (0.5 - 0.5 * Math.cos(phase * 2)) * 3.4;
  return idleBob * (1 - m) + strideBob * m;
}

/* Characters — Live Aero-Traveler Renderer (Ragtag Beginner -> Imperial Sky Sovereign)
   Shared between the 2.5D isometric overworld (scale=1) and Character Creation / Gear Forge showcase (scale=2.35). */
export function drawAeroHero(ctx: CanvasRenderingContext2D, opts: DrawHeroOptions): void {
  const scale = opts.scale ?? 1;
  const facing = opts.facingBlend ?? opts.facing ?? 1;
  const moveBlend = opts.moveBlend ?? (opts.isMoving ? 1 : 0);
  const t = opts.animTime;
  const walkPhase = opts.walkPhase ?? t * 9.5;
  const capeLagX = opts.capeLagX ?? 0;

  const archetype = getArchetypeById(opts.archetypeId);
  const gear = opts.equippedGear ?? DEFAULT_EQUIPPED_GEAR;
  const build = computeBuildTier(gear);

  const wingsTier = getGearById(gear.wings)?.tier ?? 1;
  const headTier = getGearById(gear.headgear)?.tier ?? 1;
  const attireTier = getGearById(gear.attire)?.tier ?? 1;
  const relicTier = getGearById(gear.relic)?.tier ?? 1;

  const bob = computeHeroBob(t, moveBlend, walkPhase);
  const breath = Math.sin(t * 2.4) * 0.45 * (1 - moveBlend * 0.5);
  const strideSin = Math.sin(walkPhase) * moveBlend;
  const capeWave =
    Math.sin(t * 2.8) * (1.8 + moveBlend * 1.4) +
    Math.sin(walkPhase) * moveBlend * 1.8 +
    capeLagX;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(scale, scale);

  // 1. Ground resonance ring & dynamic shadow (shrinks gently as hero lifts on stride)
  const shadowScale = 1 - Math.max(0, bob) * 0.03;
  if (build.buildStars >= 4) {
    const pulse = 1 + Math.sin(t * 2.6) * 0.06;
    ctx.strokeStyle =
      build.buildStars >= 5 ? 'rgba(245, 158, 11, 0.52)' : 'rgba(56, 189, 248, 0.44)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.ellipse(0, 2, 16 * pulse, 7.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(11, 31, 58, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 11 * shadowScale, 5.2 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle velocity lean when moving
  const leanRad = Math.max(-0.075, Math.min(0.075, -capeLagX * 0.012));
  ctx.save();
  ctx.rotate(leanRad);

  // 2. Back Slot: Flight Rig / Wings (behind body)
  drawWingsLayer(ctx, wingsTier, t, bob + breath, moveBlend, archetype.accentColor);

  // 3. Smooth Quadratic-Curved Flowing Cape / Mantle for Vanguard & Imperial attire
  if (attireTier >= 3) {
    const capeLen = attireTier === 4 ? 22 : 16;
    const topY = -23 - bob;
    const hemY = topY + capeLen;
    const ctrlX = capeWave * 0.55;
    const ctrlY = topY + capeLen * 0.55;

    ctx.fillStyle = attireTier === 4 ? '#0B1F3A' : archetype.cloakColor;
    ctx.beginPath();
    ctx.moveTo(-7, topY);
    ctx.lineTo(7, topY);
    ctx.quadraticCurveTo(8.5 + ctrlX * 0.7, ctrlY, 9.5 + capeWave * 0.75, hemY);
    ctx.quadraticCurveTo(capeWave * 0.9, hemY + 2.5, -10.5 + capeWave, hemY + 1.5);
    ctx.quadraticCurveTo(-9 + ctrlX * 0.85, ctrlY, -7, topY);
    ctx.closePath();
    ctx.fill();

    // Luminous curved cape hem
    ctx.strokeStyle = attireTier === 4 ? '#F59E0B' : '#38BDF8';
    ctx.lineWidth = attireTier === 4 ? 1.55 : 1.1;
    ctx.beginPath();
    ctx.moveTo(-10 + capeWave, hemY + 1);
    ctx.quadraticCurveTo(capeWave * 0.85, hemY + 2.4, 9 + capeWave * 0.75, hemY);
    ctx.stroke();
  }

  // 4. Imperial Astrolabe Halo (behind head)
  if (headTier === 4) {
    drawImperialHalo(ctx, 0, -34 - bob - breath, t);
  }

  // 5. Animated Alternating Boots & Legs
  const leftLift = Math.max(0, strideSin) * 3.2;
  const rightLift = Math.max(0, -strideSin) * 3.2;
  const leftOffset = strideSin * 1.4;
  const rightOffset = -strideSin * 1.4;

  ctx.fillStyle = attireTier === 1 ? '#475569' : '#0B1F3A';
  ctx.fillRect(-5 + leftOffset, -9 - leftLift, 4, 9 - leftLift * 0.2);
  ctx.fillRect(1 + rightOffset, -9 - rightLift, 4, 9 - rightLift * 0.2);
  if (attireTier === 4) {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-5 + leftOffset, -4 - leftLift, 4, 1.5);
    ctx.fillRect(1 + rightOffset, -4 - rightLift, 4, 1.5);
  }

  // 6. Body Slot: Flight Attire (Ragtag -> Academy -> Vanguard -> Imperial)
  drawAttireLayer(ctx, attireTier, bob + breath, archetype.accentColor);

  // 7. Head, Stylized Anime Hair & Headgear / Visor
  drawHeadLayer(ctx, headTier, bob + breath, facing, archetype.hairColor, archetype.accentColor);

  // 8. Accessory Slot: Engineering Relic / Floating Scepter
  drawRelicLayer(ctx, relicTier, t, bob, facing);

  ctx.restore();

  // 9. Optional Autonomous Scout UAV Companion Perk (smooth elliptical orbit)
  if (opts.hasScoutUav) {
    const orbitAngle = t * 1.85;
    const ux = Math.cos(orbitAngle) * 30;
    const uy = -34 + Math.sin(orbitAngle) * 11 + Math.sin(t * 3.7) * 1.5;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, -22 - bob);
    ctx.lineTo(ux, uy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0B1F3A';
    fillRoundedRect(ctx, ux - 7, uy - 2.5, 14, 5, 2.5);
    const rotorPulse = 2.8 + Math.sin(t * 24) * 0.5;
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(ux - 8, uy - 3, rotorPulse, 1.4, 0, 0, Math.PI * 2);
    ctx.ellipse(ux + 8, uy - 3, rotorPulse, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Imperial Starlight Motes floating smoothly around Tier IV builds
  if (build.buildStars >= 5) {
    for (let i = 0; i < 4; i += 1) {
      const a = t * 1.25 + i * (Math.PI * 0.5);
      const sx = Math.cos(a) * 20;
      const sy = -22 + Math.sin(a * 1.3) * 12;
      const sparkleScale = 2.4 + Math.sin(t * 3.5 + i * 1.7) * 0.9;
      drawStarSparkle(ctx, sx, sy, sparkleScale, i % 2 === 0 ? '#FBBF24' : '#38BDF8');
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

  // Soft rising ambient showcase motes
  for (let i = 0; i < 8; i += 1) {
    const mx = ((i * 39 + Math.sin(animTime * 0.9 + i) * 14) % (w - 24)) + 12;
    const my = h - ((animTime * (14 + (i % 3) * 5) + i * 29) % (h - 20)) - 10;
    ctx.fillStyle =
      build.buildStars >= 4 ? 'rgba(251, 191, 36, 0.34)' : 'rgba(147, 197, 253, 0.35)';
    ctx.beginPath();
    ctx.arc(mx, my, 1.5 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  }

  // Blueprint starlight astrolabe ring behind hero
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -6, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = build.buildStars >= 4 ? 'rgba(251, 191, 36, 0.38)' : 'rgba(56, 189, 248, 0.32)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, -6, 48, animTime * 0.35, animTime * 0.35 + Math.PI * 1.65);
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
    facingBlend: Math.sin(animTime * 0.65) * 0.35 + 0.55,
    moveBlend: 0,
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
  moveBlend: number,
  accent: string
): void {
  const flap = Math.sin(t * 2.8) * ((tier === 4 ? 3.2 : 1.5) + moveBlend * 1.4);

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
      ctx.lineTo(dir * 18, -30 - bob + flap * 0.45);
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
    ctx.fillStyle = '#475569';
    fillRoundedRect(ctx, -8, -25 - bob, 16, 17, 4);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-5, -20 - bob, 5, 5);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(2, -16 - bob, 4, 3);
    return;
  }

  if (tier === 2) {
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
    ctx.fillStyle = '#13315C';
    fillRoundedRect(ctx, -8.5, -25.5 - bob, 17, 17.5, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-3, -24 - bob, 6, 14);
    ctx.fillStyle = accent;
    ctx.fillRect(-7, -20 - bob, 14, 2.5);
    return;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 1.2;
  fillRoundedRect(ctx, -9, -26 - bob, 18, 18, 5);
  ctx.stroke();

  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(-4, -25 - bob, 8, 16);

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
  facingBlend: number,
  hairColor: string,
  accent: string
): void {
  const cy = -32 - bob;

  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, cy - 1, 8.6, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(7, cy + 4);
  ctx.lineTo(-7, cy + 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFF7ED';
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, cy, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.moveTo(-7, cy - 2);
  ctx.quadraticCurveTo(0, cy - 10, 7, cy - 2);
  ctx.lineTo(3, cy - 1);
  ctx.lineTo(0, cy - 4);
  ctx.lineTo(-3, cy - 1);
  ctx.closePath();
  ctx.fill();

  const ex = Math.max(-1, Math.min(1, facingBlend)) * 1.2;
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(-2.8 + ex, cy - 0.5, 1.8, 2.4);
  ctx.fillRect(1.5 + ex, cy - 0.5, 1.8, 2.4);

  if (headTier === 1) {
    ctx.fillStyle = '#B45309';
    fillRoundedRect(ctx, -6.5, cy - 7.5, 13, 3.8, 1.8);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(-2.5, cy - 5.6, 1.7, 0, Math.PI * 2);
    ctx.arc(2.5, cy - 5.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (headTier === 2) {
    ctx.fillStyle = 'rgba(29, 78, 216, 0.82)';
    fillRoundedRect(ctx, -5.5 + ex * 0.5, cy - 2, 11, 3.6, 1.8);
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(-3 + ex * 0.5, cy - 1.2, 4, 1);
  } else if (headTier === 3) {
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
  ctx.rotate(t * 0.55);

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
  facingBlend: number
): void {
  const rx = (facingBlend >= 0 ? 1 : -1) * Math.max(0.45, Math.abs(facingBlend)) * 12;
  const floatY = -16 - bob * 0.6 + Math.sin(t * 3.1) * 2.4;

  if (tier === 1) {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx * 0.7, -14 - bob);
    ctx.lineTo(rx * 0.95, -9 - bob);
    ctx.stroke();
    return;
  }

  if (tier === 2) {
    ctx.fillStyle = '#0B1F3A';
    fillRoundedRect(ctx, rx * 0.75 - 2, -17 - bob, 4, 7, 1.5);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(rx * 0.75 - 1, -16 - bob, 2, 2);
    return;
  }

  if (tier === 3) {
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
