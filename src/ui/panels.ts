import {
  GEAR_SLOT_LABELS,
  computeBuildTier,
  getArchetypeById,
  getGearBySlot,
} from '../data/charactersAndGear';
import { FREEWARE_TOOLS, PERKS, QUESTS, getSectorById } from '../data/curriculum';
import { drawHeroShowcaseStage } from '../engine/heroVisuals';
import { getCurriculumSummary, getHeroModifiers, getHeroRank, isQuestAvailable } from '../engine/state';
import type { EquippedGear, GameState, GearSlot, QuestKind, SectorId, ToolExportId } from '../types/game';

export interface PanelHandlers {
  getState: () => GameState;
  onNavigateSector: (sectorId: SectorId, tab?: 'main' | 'sub' | 'mini') => void;
  onPurchasePerk: (perkId: string) => void;
  onPurchaseGear: (gearId: string) => void;
  onEquipGear: (gearId: string) => void;
  onExportTool: (exportId: ToolExportId) => void;
  onOpenExternal: (url: string) => void;
  onExportSaveJson: () => void;
  onImportSaveJson: (jsonText: string) => void;
  onResetProfile: () => void;
}

const IMPERIAL_PREVIEW_GEAR: EquippedGear = {
  wings: 'wings_imperial',
  headgear: 'head_imperial',
  attire: 'attire_imperial',
  relic: 'relic_imperial',
};

/* UI — Gear Forge Armory (Ragtag Beginner -> Academy -> Vanguard -> Imperial Build)
   Returns a cleanup function to stop the live character showcase animation loop on modal close. */
export function renderGearForgePanel(
  container: HTMLElement,
  handlers: PanelHandlers
): () => void {
  let activeSlot: GearSlot = 'wings';
  let previewGear: EquippedGear | null = null;
  let rafId = 0;

  const stopAnim = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const draw = () => {
    stopAnim();
    const state = handlers.getState();
    const archetype = getArchetypeById(state.hero?.archetypeId);
    const activeEquipped = previewGear ?? state.equippedGear;
    const activeBuild = computeBuildTier(activeEquipped);
    const ownedSet = new Set(state.ownedGearIds);

    container.innerHTML = '';

    const topBar = document.createElement('div');
    topBar.className = 'ae-alert ae-alert-info';
    topBar.innerHTML = `
      <strong>Aero-Forge Armory:</strong>
      Balance: <strong>${state.coins} AeroCoins</strong> •
      Active Build: <strong>${escapeHtml(computeBuildTier(state.equippedGear).buildTierName)}</strong>
      (Gear Power ${computeBuildTier(state.equippedGear).gearPower}/400)
    `;
    container.appendChild(topBar);

    const layout = document.createElement('div');
    layout.className = 'ae-gear-layout';
    container.appendChild(layout);

    // Left Column: Live Animated Hero Showcase Stage
    const stageCol = document.createElement('div');
    stageCol.className = 'ae-card';

    const stageCanvas = document.createElement('canvas');
    stageCanvas.className = 'ae-hero-stage';
    stageCanvas.width = 260;
    stageCanvas.height = 220;
    stageCol.appendChild(stageCanvas);

    const archInfo = document.createElement('div');
    archInfo.className = 'ae-summon-card';
    archInfo.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong style="font-size:0.86rem">${escapeHtml(archetype.title)}</strong>
        <span class="ae-badge ae-badge-kind">${escapeHtml(archetype.resonanceElement)}</span>
      </div>
      <div style="font-size:0.75rem;color:#4B617D;line-height:1.4">
        Speed +${Math.round(activeBuild.speedBonus * 100)}% •
        Quest Coins +${Math.round(activeBuild.coinBonus * 100)}% •
        XP +${Math.round(activeBuild.xpBonus * 100)}%
      </div>
    `;
    stageCol.appendChild(archInfo);

    const previewBtnRow = document.createElement('div');
    previewBtnRow.style.display = 'flex';
    previewBtnRow.style.gap = '6px';
    previewBtnRow.style.flexWrap = 'wrap';

    const previewImperialBtn = document.createElement('button');
    previewImperialBtn.type = 'button';
    previewImperialBtn.className = `ae-btn ${previewGear ? 'ae-btn-primary' : ''}`;
    previewImperialBtn.style.flex = '1';
    previewImperialBtn.textContent = previewGear ? 'Return to Equipped Gear' : 'Preview Full Imperial Build';
    previewImperialBtn.addEventListener('click', () => {
      previewGear = previewGear ? null : { ...IMPERIAL_PREVIEW_GEAR };
      draw();
    });
    previewBtnRow.appendChild(previewImperialBtn);
    stageCol.appendChild(previewBtnRow);

    if (previewGear) {
      const note = document.createElement('div');
      note.className = 'ae-alert ae-alert-warn';
      note.textContent = 'Preview Mode active — showing try-on appearance. Forge items on the right to equip permanently.';
      stageCol.appendChild(note);
    }

    // Right Column: 4 Equipment Slot Tabs + Tier Cards
    const forgeCol = document.createElement('div');
    forgeCol.style.display = 'flex';
    forgeCol.style.flexDirection = 'column';
    forgeCol.style.gap = '12px';

    const tabs = document.createElement('div');
    tabs.className = 'ae-tabs';
    for (const slot of ['wings', 'headgear', 'attire', 'relic'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ae-tab ${activeSlot === slot ? 'is-active' : ''}`;
      btn.textContent = GEAR_SLOT_LABELS[slot];
      btn.addEventListener('click', () => {
        activeSlot = slot;
        draw();
      });
      tabs.appendChild(btn);
    }
    forgeCol.appendChild(tabs);

    const grid = document.createElement('div');
    grid.className = 'ae-card-grid';

    for (const item of getGearBySlot(activeSlot)) {
      const owned = ownedSet.has(item.id);
      const equipped = state.equippedGear[item.slot] === item.id;
      const canAfford = state.coins >= item.costCoins;

      const card = document.createElement('div');
      card.className = 'ae-card ae-card-white';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span class="ae-badge ae-tier-badge-${item.tier}">Tier ${item.tier} • ${item.tierLabel}</span>
          <strong style="font-family:var(--font-mono);font-size:0.78rem">${item.costCoins === 0 ? 'STARTER' : `${item.costCoins} Coins`}</strong>
        </div>
        <div>
          <strong style="font-size:0.9rem">${escapeHtml(item.name)}</strong>
          <p style="margin:4px 0 0;font-size:0.78rem;color:#4B617D;line-height:1.4">${escapeHtml(item.description)}</p>
        </div>
        <div style="font-size:0.73rem;font-weight:600;color:#1D4ED8">
          Power ${item.powerScore} • Spd +${Math.round(item.speedBonus * 100)}% • Coins +${Math.round(item.coinBonus * 100)}% • XP +${Math.round(item.xpBonus * 100)}%
        </div>
      `;

      const actionRow = document.createElement('div');
      actionRow.style.display = 'flex';
      actionRow.style.gap = '6px';
      actionRow.style.marginTop = 'auto';

      const tryBtn = document.createElement('button');
      tryBtn.type = 'button';
      tryBtn.className = 'ae-btn';
      tryBtn.textContent = 'Try On';
      tryBtn.addEventListener('click', () => {
        previewGear = { ...(previewGear ?? state.equippedGear), [item.slot]: item.id };
        draw();
      });

      const primaryBtn = document.createElement('button');
      primaryBtn.type = 'button';
      primaryBtn.style.flex = '1';
      if (equipped) {
        primaryBtn.className = 'ae-btn ae-btn-unlocked';
        primaryBtn.textContent = 'Equipped ✓';
        primaryBtn.disabled = true;
      } else if (owned) {
        primaryBtn.className = 'ae-btn ae-btn-primary';
        primaryBtn.textContent = 'Equip';
        primaryBtn.addEventListener('click', () => {
          previewGear = null;
          handlers.onEquipGear(item.id);
          draw();
        });
      } else {
        primaryBtn.className = 'ae-btn ae-btn-primary';
        primaryBtn.textContent = canAfford ? `Forge (${item.costCoins} Coins)` : `Need ${item.costCoins} Coins`;
        primaryBtn.disabled = !canAfford;
        primaryBtn.addEventListener('click', () => {
          previewGear = null;
          handlers.onPurchaseGear(item.id);
          draw();
        });
      }

      actionRow.append(tryBtn, primaryBtn);
      card.appendChild(actionRow);
      grid.appendChild(card);
    }

    forgeCol.appendChild(grid);
    layout.append(stageCol, forgeCol);

    const startTime = performance.now();
    const animate = (now: number) => {
      drawHeroShowcaseStage(stageCanvas, archetype.id, activeEquipped, (now - startTime) / 1000);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
  };

  draw();
  return stopAnim;
}

/* UI — Quest Journal Panel (Main, Subquests, Mini-Quests) */
export function renderQuestsPanel(container: HTMLElement, handlers: PanelHandlers): void {
  let filter: 'all' | QuestKind = 'all';

  const draw = () => {
    const state = handlers.getState();
    const summary = getCurriculumSummary(state);
    container.innerHTML = '';

    const top = document.createElement('div');
    top.className = 'ae-alert ae-alert-info';
    top.innerHTML = `
      <strong>CHED CMO No. 93, s. 2017 Progress:</strong>
      ${summary.completedCount}/${summary.totalQuests} Quests Complete
      (Main: ${summary.mainCompleted}/6 • Subquests: ${summary.subCompleted}/6 • Mini-Quests: ${summary.miniCompleted}/6)
    `;
    container.appendChild(top);

    const tabs = document.createElement('div');
    tabs.className = 'ae-tabs';
    for (const f of ['all', 'main', 'sub', 'mini'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ae-tab ${filter === f ? 'is-active' : ''}`;
      btn.textContent =
        f === 'all' ? 'All Quests' : f === 'main' ? 'Main Quests' : f === 'sub' ? 'Subquests' : 'Mini-Quests';
      btn.addEventListener('click', () => {
        filter = f;
        draw();
      });
      tabs.appendChild(btn);
    }
    container.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'ae-card-grid';

    const items = QUESTS.filter((q) => filter === 'all' || q.kind === filter);
    for (const q of items) {
      const done = state.completedQuestIds.includes(q.id);
      const avail = isQuestAvailable(state, q);
      const sector = getSectorById(q.sectorId);

      const card = document.createElement('div');
      card.className = 'ae-card ae-card-white';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span class="ae-badge ae-badge-kind">${q.kind.toUpperCase()} • ${escapeHtml(sector.shortLabel)}</span>
          <span class="ae-badge ${done ? 'ae-badge-restored' : 'ae-badge-corrupted'}">
            ${done ? 'Completed' : avail ? 'Active' : 'Locked'}
          </span>
        </div>
        <div>
          <strong style="font-size:0.95rem">${escapeHtml(q.title)}</strong>
          <div style="font-size:0.74rem;color:#4B617D;margin-top:2px">${escapeHtml(q.chedTag)}</div>
        </div>
        <div style="font-size:0.82rem;line-height:1.45">${escapeHtml(q.objective)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;gap:8px">
          <span style="font-size:0.75rem;font-weight:700;color:#1D4ED8">+${q.rewardCoins} Coins • +${q.rewardXp} XP</span>
        </div>
      `;

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = `ae-btn ${done ? '' : 'ae-btn-primary'}`;
      goBtn.textContent = done ? 'Revisit Hub' : 'Open Hub';
      goBtn.addEventListener('click', () => handlers.onNavigateSector(q.sectorId, q.kind));
      card.lastElementChild?.appendChild(goBtn);

      list.appendChild(card);
    }
    container.appendChild(list);
  };

  draw();
}

/* UI — AeroCoins Perks Store */
export function renderPerksPanel(container: HTMLElement, handlers: PanelHandlers): void {
  const draw = () => {
    const state = handlers.getState();
    container.innerHTML = '';

    const banner = document.createElement('div');
    banner.className = 'ae-alert ae-alert-info';
    banner.innerHTML = `<strong>Available Balance:</strong> ${state.coins} AeroCoins • Unlocked Perks: ${state.unlockedPerkIds.length}/${PERKS.length}`;
    container.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'ae-card-grid';

    for (const perk of PERKS) {
      const owned = state.unlockedPerkIds.includes(perk.id);
      const canAfford = state.coins >= perk.costCoins;

      const card = document.createElement('div');
      card.className = 'ae-card ae-card-white';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="ae-badge ae-badge-kind">${perk.category.toUpperCase()}</span>
          <strong style="font-family:var(--font-mono);color:#0B1F3A">${perk.costCoins} Coins</strong>
        </div>
        <div>
          <strong>${escapeHtml(perk.name)}</strong>
          <p style="margin:4px 0 0;font-size:0.82rem;color:#4B617D;line-height:1.4">${escapeHtml(perk.description)}</p>
        </div>
        <div class="ae-alert ae-alert-info" style="padding:7px 10px">${escapeHtml(perk.effectSummary)}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ae-btn ${owned ? 'ae-btn-unlocked' : 'ae-btn-primary'}`;
      btn.textContent = owned ? 'Unlocked ✓' : canAfford ? `Unlock (${perk.costCoins} Coins)` : `Need ${perk.costCoins} Coins`;
      btn.disabled = owned || !canAfford;
      btn.addEventListener('click', () => {
        handlers.onPurchasePerk(perk.id);
        draw();
      });

      card.appendChild(btn);
      grid.appendChild(card);
    }

    container.appendChild(grid);
  };

  draw();
}

/* UI — Freeware Companion Engineering Toolkit */
export function renderToolkitPanel(container: HTMLElement, handlers: PanelHandlers): void {
  const state = handlers.getState();
  container.innerHTML = '';

  const intro = document.createElement('div');
  intro.className = 'ae-alert ae-alert-info';
  intro.innerHTML = `
    <strong>Free-First Aeronautical Engineering Stack:</strong>
    All interactive labs work 100% offline. Export ready-to-use starter templates below for OpenFOAM, Arduino IDE, Betaflight, ArduPilot, FreeCAD, and Breadboard Simulator.
  `;
  container.appendChild(intro);

  const grid = document.createElement('div');
  grid.className = 'ae-card-grid';

  for (const tool of FREEWARE_TOOLS) {
    const exported = tool.exportId ? state.exportedTools.includes(tool.exportId) : false;
    const card = document.createElement('div');
    card.className = 'ae-card ae-card-white';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span class="ae-badge ae-badge-kind">${escapeHtml(tool.category)}</span>
        ${exported ? '<span class="ae-badge ae-badge-restored">Exported</span>' : ''}
      </div>
      <div>
        <strong>${escapeHtml(tool.name)}</strong>
        <div style="font-size:0.74rem;color:#1D4ED8;margin-top:2px">${escapeHtml(tool.chedAlignment)}</div>
      </div>
      <p style="margin:0;font-size:0.8rem;color:#4B617D;line-height:1.45">${escapeHtml(tool.offlineNote)}</p>
    `;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '6px';
    actions.style.marginTop = 'auto';

    if (tool.exportId) {
      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'ae-btn ae-btn-primary';
      expBtn.textContent = tool.exportLabel ?? 'Export Template';
      expBtn.addEventListener('click', () => {
        handlers.onExportTool(tool.exportId!);
        renderToolkitPanel(container, handlers);
      });
      actions.appendChild(expBtn);
    }

    const linkBtn = document.createElement('button');
    linkBtn.type = 'button';
    linkBtn.className = 'ae-btn';
    linkBtn.textContent = 'Visit Site (Online)';
    linkBtn.addEventListener('click', () => handlers.onOpenExternal(tool.url));
    actions.appendChild(linkBtn);

    card.appendChild(actions);
    grid.appendChild(card);
  }

  container.appendChild(grid);
}

/* UI — Cadet Profile & Offline Local Save Manager */
export function renderSavePanel(container: HTMLElement, handlers: PanelHandlers): void {
  const state = handlers.getState();
  const hero = state.hero;
  const archetype = getArchetypeById(hero?.archetypeId);
  const rank = getHeroRank(state.xp);
  const mods = getHeroModifiers(state);
  const summary = getCurriculumSummary(state);

  container.innerHTML = '';

  const profileCard = document.createElement('div');
  profileCard.className = 'ae-card ae-card-white';
  profileCard.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div>
        <div class="ae-section-title">Aeronautical Engineering Hero Dossier</div>
        <h3 style="margin:4px 0 2px">${escapeHtml(hero?.name ?? 'Unregistered')} — ${escapeHtml(archetype.title)}</h3>
        <div style="font-family:var(--font-mono);font-size:0.84rem;color:#1D4ED8">
          ID: ${escapeHtml(hero?.studentId ?? 'N/A')} • BSAeE Year ${hero?.yearLevel ?? 1} • ${escapeHtml(mods.buildTierName)}
        </div>
      </div>
      <span class="ae-badge ae-badge-restored">${escapeHtml(rank.title)}</span>
    </div>
    <div class="ae-metrics-grid">
      <div class="ae-metric-box">
        <div class="ae-metric-label">World Restored</div>
        <div class="ae-metric-value">${summary.restorationPercent}%</div>
      </div>
      <div class="ae-metric-box">
        <div class="ae-metric-label">Gear Power / Coins</div>
        <div class="ae-metric-value">${mods.gearPower} / ${state.coins}</div>
      </div>
    </div>
  `;
  container.appendChild(profileCard);

  const storageCard = document.createElement('div');
  storageCard.className = 'ae-card';
  storageCard.innerHTML = `
    <div class="ae-section-title">Offline Local Storage & Backup</div>
    <p style="margin:0;font-size:0.82rem;color:#4B617D;line-height:1.45">
      Progress automatically saves locally on this PC (zero cloud dependency). Export a JSON backup before upgrading or moving to another Windows computer.
    </p>
  `;

  const row = document.createElement('div');
  row.style.display = 'flex';
  row.style.flexWrap = 'wrap';
  row.style.gap = '8px';

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'ae-btn ae-btn-primary';
  exportBtn.textContent = 'Export Save JSON';
  exportBtn.addEventListener('click', () => handlers.onExportSaveJson());

  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.style.display = 'none';
  importInput.addEventListener('change', () => {
    const file = importInput.files?.[0];
    if (!file) return;
    file.text().then((text) => handlers.onImportSaveJson(text));
    importInput.value = '';
  });

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'ae-btn';
  importBtn.textContent = 'Import Save JSON';
  importBtn.addEventListener('click', () => importInput.click());

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ae-btn';
  resetBtn.style.color = '#B91C1C';
  resetBtn.style.borderColor = '#FECACA';
  resetBtn.textContent = 'New Cadet / Reset Local Save';
  resetBtn.addEventListener('click', () => {
    if (window.confirm('Reset local save and return to Cadet Character Creation? Export a JSON backup first if you want to keep this progress.')) {
      handlers.onResetProfile();
    }
  });

  row.append(exportBtn, importBtn, importInput, resetBtn);
  storageCard.appendChild(row);
  container.appendChild(storageCard);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
