import {
  DEFAULT_EQUIPPED_GEAR,
  SECTOR_CHRONICLES,
  getArchetypeById,
  rollRandomArchetype,
  selectArchetypeForStudentId,
} from '../data/charactersAndGear';
import { SECTORS, getSectorById } from '../data/curriculum';
import { drawHeroShowcaseStage } from '../engine/heroVisuals';
import { IsoWorldRenderer } from '../engine/isoRenderer';
import {
  completeQuest,
  createInitialGameState,
  equipGear,
  getCurriculumSummary,
  getHeroModifiers,
  getHeroRank,
  getWorldRestorationPercent,
  purchaseGear,
  purchasePerk,
  recordToolExport,
  registerHero,
} from '../engine/state';
import {
  clearGameState,
  loadGameState,
  parseSaveJson,
  saveGameState,
  serializeSaveData,
} from '../engine/storage';
import { generateToolTemplate } from '../engine/toolExporters';
import type {
  GameState,
  HeroArchetypeId,
  SectorId,
  SpecializationTrack,
  SuitTrim,
  ToolExportId,
} from '../types/game';
import { renderSectorModalBody } from './labViews';
import {
  renderGearForgePanel,
  renderPerksPanel,
  renderQuestsPanel,
  renderSavePanel,
  renderToolkitPanel,
} from './panels';

type ActiveModal =
  | null
  | { type: 'sector'; sectorId: SectorId; tab: 'main' | 'sub' | 'mini' }
  | { type: 'quests' }
  | { type: 'gear' }
  | { type: 'perks' }
  | { type: 'tools' }
  | { type: 'save' };

/* UI — Application Shell & Lifecycle Controller
   Coordinates Random/ID Hero Summoning, 2.5D Overworld HUD, Gear Forge, Modals, and Offline Persistence. */
export class AEWorldApp {
  private root: HTMLElement;
  private state: GameState = createInitialGameState();
  private renderer: IsoWorldRenderer | null = null;
  private activeModal: ActiveModal = null;
  private modalCleanup: (() => void) | null = null;
  private onboardingRafId = 0;
  private nearSectorId: SectorId | null = null;
  private toastTimer: number | null = null;
  private corruptionNotice: string | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('keydown', this.onGlobalKeyDown);
  }

  public async mount(): Promise<void> {
    const loaded = await loadGameState();
    if (loaded.state) {
      this.state = loaded.state;
    } else {
      this.state = createInitialGameState();
    }
    if (loaded.recoveredFromCorruption && loaded.errorMessage) {
      this.corruptionNotice = loaded.errorMessage;
    }
    this.renderRoot();
  }

  private onGlobalKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.activeModal) {
      this.closeModal();
    }
  };

  private persist(): void {
    void saveGameState(this.state);
  }

  private stopOnboardingAnim(): void {
    if (this.onboardingRafId) {
      cancelAnimationFrame(this.onboardingRafId);
      this.onboardingRafId = 0;
    }
  }

  private renderRoot(): void {
    this.stopOnboardingAnim();
    this.renderer?.destroy();
    this.renderer = null;

    if (!this.state.hero) {
      this.renderOnboarding();
      return;
    }

    this.renderGameWorkspace();
  }

  /* UI — Character Creation with Student ID + Random / ID-Seeded Hero Selector */
  private renderOnboarding(): void {
    this.root.innerHTML = '';
    const screen = document.createElement('div');
    screen.className = 'ae-onboarding';

    const card = document.createElement('div');
    card.className = 'ae-onboarding-card ae-onboarding-card-wide';
    card.innerHTML = `
      <div class="ae-onboarding-hero">
        <h1>AE World — Skybound Aeronautical Engineering RPG</h1>
        <p>
          Aethelgard's skies await a new Aero-Traveler. Enter your Student ID to summon your Hero Resonance
          (or roll a random character), begin with Ragtag Scrapyard gear, restore six CHED CMO No. 93 hubs, and ascend to an Imperial Sky Sovereign build.
        </p>
      </div>
    `;

    const split = document.createElement('div');
    split.className = 'ae-onboarding-split';

    // Left: Live Hero Resonance Summon Stage
    let selectedArchetypeId: HeroArchetypeId = rollRandomArchetype().id;

    const summonPane = document.createElement('div');
    summonPane.className = 'ae-summon-pane';

    const stageCanvas = document.createElement('canvas');
    stageCanvas.className = 'ae-hero-stage';
    stageCanvas.width = 280;
    stageCanvas.height = 220;

    const summonCard = document.createElement('div');
    summonCard.className = 'ae-summon-card';

    const rollRow = document.createElement('div');
    rollRow.style.display = 'flex';
    rollRow.style.gap = '6px';

    const rollRandomBtn = document.createElement('button');
    rollRandomBtn.type = 'button';
    rollRandomBtn.id = 'ae-roll-random-hero';
    rollRandomBtn.className = 'ae-btn ae-btn-primary';
    rollRandomBtn.style.flex = '1';
    rollRandomBtn.textContent = 'Roll Random Hero';

    const syncIdBtn = document.createElement('button');
    syncIdBtn.type = 'button';
    syncIdBtn.id = 'ae-summon-by-id';
    syncIdBtn.className = 'ae-btn';
    syncIdBtn.textContent = 'Match ID';

    rollRow.append(rollRandomBtn, syncIdBtn);
    summonPane.append(stageCanvas, summonCard, rollRow);

    // Right: Cadet Registration Form
    const form = document.createElement('form');
    form.className = 'ae-form-grid';

    if (this.corruptionNotice) {
      const warn = document.createElement('div');
      warn.className = 'ae-alert ae-alert-warn ae-field-full';
      warn.textContent = this.corruptionNotice;
      form.appendChild(warn);
    }

    form.insertAdjacentHTML(
      'beforeend',
      `
      <div class="ae-field">
        <label for="ae-cadet-name">Cadet Name / Callsign</label>
        <input id="ae-cadet-name" name="name" type="text" required maxlength="32" placeholder="e.g., Engr. SkyWalker" autocomplete="off" />
        <span class="ae-field-hint">2-32 characters shown on your 2.5D Aero-Traveler badge.</span>
      </div>

      <div class="ae-field">
        <label for="ae-student-id">Student ID Number</label>
        <input id="ae-student-id" name="studentId" type="text" required maxlength="24" placeholder="e.g., AE-2026-0042" autocomplete="off" />
        <span class="ae-field-hint">4-24 letters/numbers/hyphens. Auto-resonates a hero on new ID!</span>
      </div>

      <div class="ae-field">
        <label for="ae-track">BSAeE Focus Track</label>
        <select id="ae-track" name="track">
          <option value="aerodynamics">Aerodynamics & CFD</option>
          <option value="avionics_uav">Avionics, Electronics & UAV</option>
          <option value="structures_design">Aircraft Structures & Design</option>
          <option value="propulsion">Propulsion & Powerplant</option>
        </select>
      </div>

      <div class="ae-field">
        <label for="ae-year">Program Year Standing</label>
        <select id="ae-year" name="yearLevel">
          <option value="1">1st Year — Engineering Foundations</option>
          <option value="2">2nd Year — Thermo, EE & Mechanics</option>
          <option value="3">3rd Year — Aero, Structures & Powerplant</option>
          <option value="4">4th Year — UAS, Air Laws & Capstone</option>
        </select>
      </div>

      <div class="ae-field ae-field-full">
        <div class="ae-alert ae-alert-info">
          <strong>Starting Loadout (Tier I Ragtag):</strong> Patched Canvas Glider Pack, Cracked Scrapyard Goggles, Patchwork Hangar Jumpsuit, and Bent Slide Rule. Complete quests to earn AeroCoins and forge your <strong>Imperial Sky Sovereign</strong> build!
        </div>
      </div>
      `
    );

    const errBox = document.createElement('div');
    errBox.className = 'ae-alert ae-alert-error ae-field-full';
    errBox.style.display = 'none';
    form.appendChild(errBox);

    const actions = document.createElement('div');
    actions.className = 'ae-field-full';
    actions.style.display = 'flex';
    actions.style.justifyContent = 'space-between';
    actions.style.alignItems = 'center';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '10px';

    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.json,application/json';
    importInput.style.display = 'none';
    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (!f) return;
      f.text().then((text) => this.handleImportSave(text));
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'ae-btn';
    importBtn.textContent = 'Load Offline Save (.json)';
    importBtn.addEventListener('click', () => importInput.click());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'ae-btn ae-btn-primary';
    submitBtn.style.padding = '10px 20px';
    submitBtn.textContent = 'Commission Hero & Enter AE World';

    actions.append(importBtn, importInput, submitBtn);
    form.appendChild(actions);

    const trackSelect = form.querySelector<HTMLSelectElement>('#ae-track');
    const studentIdInput = form.querySelector<HTMLInputElement>('#ae-student-id');

    const updateSummonCard = (flash = false) => {
      const arch = getArchetypeById(selectedArchetypeId);
      const stars = '★'.repeat(arch.starRating);
      summonCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <strong style="font-size:0.9rem;color:#0B1F3A">${escapeHtml(arch.title)}</strong>
          <span style="color:#D97706;font-size:0.82rem;font-weight:700">${stars}</span>
        </div>
        <div style="font-size:0.74rem;font-weight:700;color:#1D4ED8">${escapeHtml(arch.resonanceElement)}</div>
        <div style="font-size:0.74rem;font-style:italic;color:#0B1F3A">"${escapeHtml(arch.motto)}"</div>
        <div style="font-size:0.72rem;color:#4B617D;line-height:1.35">${escapeHtml(arch.lore)}</div>
      `;
      if (trackSelect) {
        trackSelect.value = arch.recommendedTrack;
      }
      if (flash) {
        summonCard.classList.remove('is-flash');
        void summonCard.offsetWidth;
        summonCard.classList.add('is-flash');
      }
    };

    rollRandomBtn.addEventListener('click', () => {
      selectedArchetypeId = rollRandomArchetype(selectedArchetypeId).id;
      updateSummonCard(true);
    });

    syncIdBtn.addEventListener('click', () => {
      const val = studentIdInput?.value.trim() ?? '';
      selectedArchetypeId = val
        ? selectArchetypeForStudentId(val).id
        : rollRandomArchetype(selectedArchetypeId).id;
      updateSummonCard(true);
    });

    // Auto-summon signature hero resonance when student enters a new valid Student ID
    studentIdInput?.addEventListener('input', () => {
      const val = studentIdInput.value.trim();
      if (val.length >= 4) {
        selectedArchetypeId = selectArchetypeForStudentId(val).id;
        updateSummonCard(true);
      }
    });

    updateSummonCard(false);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const res = registerHero(this.state, {
        name: String(fd.get('name') ?? ''),
        studentId: String(fd.get('studentId') ?? ''),
        track: String(fd.get('track') ?? 'aerodynamics') as SpecializationTrack,
        yearLevel: Number(fd.get('yearLevel') ?? 1) as 1 | 2 | 3 | 4,
        suitTrim: 'navy_white' as SuitTrim,
        archetypeId: selectedArchetypeId,
      });

      if (!res.outcome.ok) {
        errBox.style.display = 'block';
        errBox.textContent = res.outcome.message;
        return;
      }

      this.state = res.nextState;
      this.corruptionNotice = null;
      this.persist();
      this.renderRoot();
      this.showToast(res.outcome.message);
    });

    split.append(summonPane, form);
    card.appendChild(split);
    screen.appendChild(card);
    this.root.appendChild(screen);

    const startTime = performance.now();
    const tickStage = (now: number) => {
      drawHeroShowcaseStage(
        stageCanvas,
        selectedArchetypeId,
        DEFAULT_EQUIPPED_GEAR,
        (now - startTime) / 1000
      );
      this.onboardingRafId = requestAnimationFrame(tickStage);
    };
    this.onboardingRafId = requestAnimationFrame(tickStage);
  }

  /* UI — Active 2.5D RPG Workspace */
  private renderGameWorkspace(): void {
    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'ae-shell';

    const hud = document.createElement('header');
    hud.className = 'ae-hud';
    hud.id = 'ae-hud';

    const workspace = document.createElement('main');
    workspace.className = 'ae-workspace';

    const stage = document.createElement('section');
    stage.className = 'ae-canvas-stage';
    stage.setAttribute('aria-label', 'AE World 2.5D Isometric Campus');

    const canvas = document.createElement('canvas');
    canvas.id = 'ae-world-canvas';
    stage.appendChild(canvas);

    const interactBanner = document.createElement('div');
    interactBanner.className = 'ae-interact-banner';
    interactBanner.id = 'ae-interact-banner';
    interactBanner.style.display = 'none';
    stage.appendChild(interactBanner);

    const sidebar = document.createElement('aside');
    sidebar.className = 'ae-sidebar';
    sidebar.id = 'ae-sidebar';

    workspace.append(stage, sidebar);
    shell.append(hud, workspace);
    this.root.appendChild(shell);

    this.refreshHudAndSidebar();

    this.renderer = new IsoWorldRenderer(canvas, {
      getState: () => this.state,
      onHeroMove: (pos) => {
        this.state = { ...this.state, heroPos: pos };
        this.persist();
      },
      onNearSectorChange: (sectorId) => {
        this.nearSectorId = sectorId;
        this.refreshInteractBanner();
        this.refreshChronicleBox();
      },
      onInteractSector: (sectorId) => {
        this.openModal({ type: 'sector', sectorId, tab: 'main' });
      },
      isModalOpen: () => this.activeModal !== null,
    });
    this.renderer.start();
  }

  private refreshHudAndSidebar(): void {
    const hud = document.getElementById('ae-hud');
    const sidebar = document.getElementById('ae-sidebar');
    if (!hud || !sidebar || !this.state.hero) return;

    const hero = this.state.hero;
    const arch = getArchetypeById(hero.archetypeId);
    const rank = getHeroRank(this.state.xp);
    const mods = getHeroModifiers(this.state);
    const restoration = getWorldRestorationPercent(this.state);
    const summary = getCurriculumSummary(this.state);

    hud.innerHTML = `
      <div class="ae-hud-brand">
        <div class="ae-logo-mark">AE</div>
        <div class="ae-cadet-meta">
          <div class="ae-cadet-title">${escapeHtml(hero.name)} • ${escapeHtml(rank.title)}</div>
          <div class="ae-cadet-sub">ID ${escapeHtml(hero.studentId)} • ${escapeHtml(arch.title)}</div>
        </div>
      </div>

      <div class="ae-hud-stats">
        <div class="ae-stat-pill">Sky: <strong>${restoration}%</strong></div>
        <div class="ae-stat-pill">Coins: <strong>${this.state.coins}</strong></div>
        <div class="ae-stat-pill">Power: <strong>${mods.gearPower}</strong></div>
      </div>

      <nav class="ae-hud-nav" aria-label="Game Panels">
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'quests' ? 'is-active' : ''}" data-nav="quests">Quests (${summary.completedCount}/${summary.totalQuests})</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'gear' ? 'is-active' : ''}" data-nav="gear">Gear</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'perks' ? 'is-active' : ''}" data-nav="perks">Perks</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'tools' ? 'is-active' : ''}" data-nav="tools">Tools</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'save' ? 'is-active' : ''}" data-nav="save">Save</button>
      </nav>
    `;

    hud.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav as 'quests' | 'gear' | 'perks' | 'tools' | 'save';
        this.openModal({ type: nav });
      });
    });

    const buildStars = '★'.repeat(mods.buildStars) + '☆'.repeat(5 - mods.buildStars);
    sidebar.innerHTML = `
      <div class="ae-progress-card">
        <div class="ae-section-title">Aero-Traveler Loadout</div>
        <div class="ae-progress-row">
          <span>${escapeHtml(mods.buildTierName)}</span>
          <span style="color:#D97706">${buildStars}</span>
        </div>
        <div class="ae-bar-track">
          <div class="ae-bar-fill" style="width:${Math.min(100, Math.round((mods.gearPower / 400) * 100))}%"></div>
        </div>
        <button type="button" class="ae-btn ae-btn-primary" id="ae-quick-gear-btn">Open Gear Forge (Ragtag → Imperial)</button>
      </div>

      <div class="ae-progress-card">
        <div class="ae-section-title">World Purification</div>
        <div class="ae-progress-row">
          <span>Aethelgard Airspace</span>
          <span>${restoration}%</span>
        </div>
        <div class="ae-bar-track">
          <div class="ae-bar-fill" style="width:${restoration}%"></div>
        </div>
      </div>

      <div class="ae-chronicle-box" id="ae-chronicle-box"></div>

      <div class="ae-section-title">Engineering Hubs (CHED CMO 93)</div>
      <div class="ae-sector-list" id="ae-sector-list"></div>
    `;

    sidebar.querySelector('#ae-quick-gear-btn')?.addEventListener('click', () => {
      this.openModal({ type: 'gear' });
    });

    const sectorList = sidebar.querySelector('#ae-sector-list')!;
    for (const sector of SECTORS) {
      const restored = this.state.restoredSectorIds.includes(sector.id);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ae-sector-item';
      item.innerHTML = `
        <div class="ae-sector-item-top">
          <span>${escapeHtml(sector.shortLabel)} • ${escapeHtml(sector.name)}</span>
          <span class="ae-badge ${restored ? 'ae-badge-restored' : 'ae-badge-corrupted'}">${restored ? 'Restored' : 'Corrupt'}</span>
        </div>
        <div class="ae-sector-item-sub">${escapeHtml(sector.chedCourses[0])}</div>
      `;
      item.addEventListener('click', () => {
        this.renderer?.walkToSector(sector.id);
      });
      sectorList.appendChild(item);
    }

    this.refreshChronicleBox();
  }

  private refreshChronicleBox(): void {
    const box = document.getElementById('ae-chronicle-box');
    if (!box) return;
    if (this.nearSectorId) {
      const isRestored = this.state.restoredSectorIds.includes(this.nearSectorId);
      const chronicle = SECTOR_CHRONICLES[this.nearSectorId];
      box.textContent = isRestored ? chronicle.restored : chronicle.corrupted;
      return;
    }
    const restoration = getWorldRestorationPercent(this.state);
    box.textContent =
      restoration === 100
        ? 'GM Chronicle: All six resonance spires gleam clear above the clouds. Aethelgard is saved!'
        : 'GM Chronicle: Walk to any glowing waypoint crystal or select a hub below to reclaim lost flight science.';
  }

  private refreshInteractBanner(): void {
    const banner = document.getElementById('ae-interact-banner');
    if (!banner) return;
    if (!this.nearSectorId) {
      banner.style.display = 'none';
      return;
    }
    const sector = getSectorById(this.nearSectorId);
    banner.style.display = 'flex';
    banner.innerHTML = `<span>Near ${escapeHtml(sector.name)}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ae-btn ae-btn-primary';
    btn.textContent = 'Enter Lab [E]';
    btn.addEventListener('click', () => {
      if (this.nearSectorId) {
        this.openModal({ type: 'sector', sectorId: this.nearSectorId, tab: 'main' });
      }
    });
    banner.appendChild(btn);
  }

  private openModal(modal: ActiveModal): void {
    this.modalCleanup?.();
    this.modalCleanup = null;
    this.activeModal = modal;
    this.removeModalElement();
    this.refreshHudAndSidebar();
    if (!modal) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'ae-modal-backdrop';
    backdrop.id = 'ae-modal-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const box = document.createElement('div');
    box.className = 'ae-modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    const header = document.createElement('div');
    header.className = 'ae-modal-header';

    const titleWrap = document.createElement('div');
    const titleEl = document.createElement('h2');
    const subEl = document.createElement('div');
    subEl.className = 'ae-modal-subtitle';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ae-btn ae-btn-nav';
    closeBtn.textContent = 'Close [Esc]';
    closeBtn.addEventListener('click', () => this.closeModal());

    titleWrap.append(titleEl, subEl);
    header.append(titleWrap, closeBtn);

    const body = document.createElement('div');
    body.className = 'ae-modal-body';

    box.append(header, body);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);

    const panelHandlers = {
      getState: () => this.state,
      onNavigateSector: (sectorId: SectorId, tab: 'main' | 'sub' | 'mini' = 'main') =>
        this.openModal({ type: 'sector', sectorId, tab }),
      onPurchasePerk: (id: string) => this.handlePurchasePerk(id),
      onPurchaseGear: (id: string) => this.handlePurchaseGear(id),
      onEquipGear: (id: string) => this.handleEquipGear(id),
      onExportTool: (exportId: ToolExportId) => this.handleExportTool(exportId),
      onOpenExternal: (url: string) => this.handleOpenExternal(url),
      onExportSaveJson: () => this.handleExportSave(),
      onImportSaveJson: (txt: string) => this.handleImportSave(txt),
      onResetProfile: () => this.handleResetProfile(),
    };

    if (modal.type === 'sector') {
      const sector = getSectorById(modal.sectorId);
      titleEl.textContent = `${sector.shortLabel} — ${sector.name}`;
      subEl.textContent = sector.description;
      renderSectorModalBody(
        body,
        modal.sectorId,
        {
          getState: () => this.state,
          onCompleteQuest: (questId) => this.handleCompleteQuest(questId),
          onExportTool: (exportId) => this.handleExportTool(exportId),
          onOpenExternal: (url) => this.handleOpenExternal(url),
        },
        modal.tab
      );
    } else if (modal.type === 'quests') {
      titleEl.textContent = 'Quest Journal';
      subEl.textContent = 'CHED CMO No. 93, s. 2017 Main Quests, Subquests & Field Mini-Quests';
      renderQuestsPanel(body, panelHandlers);
    } else if (modal.type === 'gear') {
      titleEl.textContent = 'Aero-Forge Armory — Gear Customization';
      subEl.textContent = 'Ascend from Ragtag Scrapyard Beginner to Imperial Sky Sovereign';
      this.modalCleanup = renderGearForgePanel(body, panelHandlers);
    } else if (modal.type === 'perks') {
      titleEl.textContent = 'AeroCoins Perks Hangar';
      subEl.textContent = 'Spend AeroCoins earned from quests to unlock tactical engineering perks';
      renderPerksPanel(body, panelHandlers);
    } else if (modal.type === 'tools') {
      titleEl.textContent = 'Freeware Engineering Toolkit';
      subEl.textContent = 'Breadboard Simulator, OpenFOAM, Betaflight, ArduPilot, Arduino IDE & FreeCAD';
      renderToolkitPanel(body, panelHandlers);
    } else if (modal.type === 'save') {
      titleEl.textContent = 'Cadet Dossier & Offline Save';
      subEl.textContent = '100% local offline persistence with portable JSON backup';
      renderSavePanel(body, panelHandlers);
    }
  }

  private closeModal(): void {
    this.modalCleanup?.();
    this.modalCleanup = null;
    this.activeModal = null;
    this.removeModalElement();
    this.refreshHudAndSidebar();
  }

  private removeModalElement(): void {
    document.getElementById('ae-modal-backdrop')?.remove();
  }

  private handleCompleteQuest(questId: string): void {
    const { nextState, outcome } = completeQuest(this.state, questId);
    this.state = nextState;
    this.persist();
    this.refreshHudAndSidebar();
    this.showToast(outcome.message);
  }

  private handlePurchasePerk(perkId: string): void {
    const { nextState, outcome } = purchasePerk(this.state, perkId);
    this.state = nextState;
    this.persist();
    this.refreshHudAndSidebar();
    this.showToast(outcome.message);
  }

  private handlePurchaseGear(gearId: string): void {
    const { nextState, outcome } = purchaseGear(this.state, gearId);
    this.state = nextState;
    this.persist();
    this.refreshHudAndSidebar();
    this.showToast(outcome.message);
  }

  private handleEquipGear(gearId: string): void {
    const { nextState, outcome } = equipGear(this.state, gearId);
    this.state = nextState;
    this.persist();
    this.refreshHudAndSidebar();
    this.showToast(outcome.message);
  }

  private handleExportTool(exportId: ToolExportId): void {
    const file = generateToolTemplate(exportId, this.state.hero);
    downloadTextFile(file.filename, file.content, file.mimeType);
    const { nextState, outcome } = recordToolExport(this.state, exportId);
    this.state = nextState;
    this.persist();
    this.refreshHudAndSidebar();
    this.showToast(`${file.filename} saved. ${outcome.message}`);
  }

  private handleOpenExternal(url: string): void {
    if (window.aeDesktop) {
      void window.aeDesktop.openExternal(url);
      this.showToast('Opening allowlisted freeware site in your system browser (requires internet).');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  private handleExportSave(): void {
    const studentId = this.state.hero?.studentId ?? 'cadet';
    const json = serializeSaveData(this.state);
    downloadTextFile(`ae_world_save_${studentId}.json`, json, 'application/json');
    this.showToast('Offline save JSON exported.');
  }

  private handleImportSave(jsonText: string): void {
    const parsed = parseSaveJson(jsonText);
    if (!parsed.ok) {
      this.showToast(`Import failed: ${parsed.error}`);
      return;
    }
    this.state = parsed.state;
    this.persist();
    this.closeModal();
    this.renderRoot();
    this.renderer?.syncHeroPosFromState();
    this.showToast(`Imported Cadet ${this.state.hero?.name ?? ''} (${this.state.hero?.studentId ?? ''}).`);
  }

  private handleResetProfile(): void {
    this.closeModal();
    this.state = createInitialGameState();
    void clearGameState();
    this.renderRoot();
    this.showToast('Local profile cleared. Ready for new Cadet registration.');
  }

  private showToast(message: string): void {
    document.getElementById('ae-toast')?.remove();
    const toast = document.createElement('div');
    toast.id = 'ae-toast';
    toast.className = 'ae-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      toast.remove();
      this.toastTimer = null;
    }, 4200);
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
