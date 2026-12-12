import { SECTORS, getSectorById } from '../data/curriculum';
import { IsoWorldRenderer } from '../engine/isoRenderer';
import {
  completeQuest,
  createInitialGameState,
  getCurriculumSummary,
  getHeroRank,
  getWorldRestorationPercent,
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
  SectorId,
  SpecializationTrack,
  SuitTrim,
  ToolExportId,
} from '../types/game';
import { renderSectorModalBody } from './labViews';
import {
  renderPerksPanel,
  renderQuestsPanel,
  renderSavePanel,
  renderToolkitPanel,
} from './panels';

type ActiveModal =
  | null
  | { type: 'sector'; sectorId: SectorId; tab: 'main' | 'sub' | 'mini' }
  | { type: 'quests' }
  | { type: 'perks' }
  | { type: 'tools' }
  | { type: 'save' };

/* UI — Application Shell & Lifecycle Controller
   Coordinates Cadet Registration, 2.5D Overworld HUD, Modal Routing, Offline Persistence, and Downloads. */
export class AEWorldApp {
  private root: HTMLElement;
  private state: GameState = createInitialGameState();
  private renderer: IsoWorldRenderer | null = null;
  private activeModal: ActiveModal = null;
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

  private renderRoot(): void {
    this.renderer?.destroy();
    this.renderer = null;

    if (!this.state.hero) {
      this.renderOnboarding();
      return;
    }

    this.renderGameWorkspace();
  }

  /* UI — Character Creation with Student ID Number */
  private renderOnboarding(): void {
    this.root.innerHTML = '';
    const screen = document.createElement('div');
    screen.className = 'ae-onboarding';

    const card = document.createElement('div');
    card.className = 'ae-onboarding-card';
    card.innerHTML = `
      <div class="ae-onboarding-hero">
        <h1>AE World — Aeronautical Engineering Recovery Corps</h1>
        <p>
          Aethelgard's skies are fractured by the Static Drift. Register your BSAeE Cadet ID,
          restore six CHED CMO No. 93 engineering hubs by doing real engineering labs, earn AeroCoins & perks, and reclaim flight.
        </p>
      </div>
    `;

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
        <span class="ae-field-hint">2-32 characters displayed on your 2.5D hero badge.</span>
      </div>

      <div class="ae-field">
        <label for="ae-student-id">Student ID Number</label>
        <input id="ae-student-id" name="studentId" type="text" required maxlength="24" placeholder="e.g., AE-2026-0042" autocomplete="off" />
        <span class="ae-field-hint">4-24 letters/numbers/hyphens. Stored offline only.</span>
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
        <label for="ae-trim">Flight Suit Trim (White & Dark Blue Livery)</label>
        <select id="ae-trim" name="suitTrim">
          <option value="navy_white">Aerospace Navy & Crisp White (Standard)</option>
          <option value="cobalt_steel">Cobalt Telemetry Blue & Steel</option>
        </select>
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
    submitBtn.textContent = 'Commission Cadet & Enter AE World';

    actions.append(importBtn, importInput, submitBtn);
    form.appendChild(actions);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const res = registerHero(this.state, {
        name: String(fd.get('name') ?? ''),
        studentId: String(fd.get('studentId') ?? ''),
        track: String(fd.get('track') ?? 'aerodynamics') as SpecializationTrack,
        yearLevel: Number(fd.get('yearLevel') ?? 1) as 1 | 2 | 3 | 4,
        suitTrim: String(fd.get('suitTrim') ?? 'navy_white') as SuitTrim,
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

    card.appendChild(form);
    screen.appendChild(card);
    this.root.appendChild(screen);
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
    const rank = getHeroRank(this.state.xp);
    const restoration = getWorldRestorationPercent(this.state);
    const summary = getCurriculumSummary(this.state);

    hud.innerHTML = `
      <div class="ae-hud-brand">
        <div class="ae-logo-mark">AE</div>
        <div class="ae-cadet-meta">
          <div class="ae-cadet-title">${escapeHtml(hero.name)} • ${escapeHtml(rank.title)}</div>
          <div class="ae-cadet-sub">ID ${escapeHtml(hero.studentId)} • BSAeE Y${hero.yearLevel}</div>
        </div>
      </div>

      <div class="ae-hud-stats">
        <div class="ae-stat-pill">Sky Restored: <strong>${restoration}%</strong></div>
        <div class="ae-stat-pill">AeroCoins: <strong>${this.state.coins}</strong></div>
        <div class="ae-stat-pill">XP: <strong>${this.state.xp}</strong></div>
      </div>

      <nav class="ae-hud-nav" aria-label="Game Panels">
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'quests' ? 'is-active' : ''}" data-nav="quests">Quests (${summary.completedCount}/${summary.totalQuests})</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'perks' ? 'is-active' : ''}" data-nav="perks">Perks</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'tools' ? 'is-active' : ''}" data-nav="tools">Tools</button>
        <button type="button" class="ae-btn ae-btn-nav ${this.activeModal?.type === 'save' ? 'is-active' : ''}" data-nav="save">Save</button>
      </nav>
    `;

    hud.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav as 'quests' | 'perks' | 'tools' | 'save';
        this.openModal({ type: nav });
      });
    });

    sidebar.innerHTML = `
      <div class="ae-progress-card">
        <div class="ae-section-title">World Purification</div>
        <div class="ae-progress-row">
          <span>Aethelgard Airspace</span>
          <span>${restoration}%</span>
        </div>
        <div class="ae-bar-track">
          <div class="ae-bar-fill" style="width:${restoration}%"></div>
        </div>
        <div style="font-size:0.74rem;color:#4B617D">
          ${restoration === 100
            ? 'All 6 sectors restored! You are an Aeronautical Engineer Hero.'
            : 'Click any hub below or walk across the campus to launch its engineering lab.'}
        </div>
      </div>

      <div class="ae-section-title">Engineering Hubs (CHED CMO 93)</div>
      <div class="ae-sector-list" id="ae-sector-list"></div>
    `;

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

    const commonHandlers = {
      getState: () => this.state,
      onCompleteQuest: (questId: string) => this.handleCompleteQuest(questId),
      onExportTool: (exportId: ToolExportId) => this.handleExportTool(exportId),
      onOpenExternal: (url: string) => this.handleOpenExternal(url),
    };

    if (modal.type === 'sector') {
      const sector = getSectorById(modal.sectorId);
      titleEl.textContent = `${sector.shortLabel} — ${sector.name}`;
      subEl.textContent = sector.description;
      renderSectorModalBody(body, modal.sectorId, commonHandlers, modal.tab);
    } else if (modal.type === 'quests') {
      titleEl.textContent = 'Quest Journal';
      subEl.textContent = 'CHED CMO No. 93, s. 2017 Main Quests, Subquests & Field Mini-Quests';
      renderQuestsPanel(body, {
        ...commonHandlers,
        onNavigateSector: (sectorId, tab = 'main') =>
          this.openModal({ type: 'sector', sectorId, tab }),
        onPurchasePerk: (id) => this.handlePurchasePerk(id),
        onExportSaveJson: () => this.handleExportSave(),
        onImportSaveJson: (txt) => this.handleImportSave(txt),
        onResetProfile: () => this.handleResetProfile(),
      });
    } else if (modal.type === 'perks') {
      titleEl.textContent = 'AeroCoins Perks Hangar';
      subEl.textContent = 'Spend AeroCoins earned from quests to upgrade your engineering hero';
      renderPerksPanel(body, {
        ...commonHandlers,
        onNavigateSector: (sectorId, tab = 'main') =>
          this.openModal({ type: 'sector', sectorId, tab }),
        onPurchasePerk: (id) => this.handlePurchasePerk(id),
        onExportSaveJson: () => this.handleExportSave(),
        onImportSaveJson: (txt) => this.handleImportSave(txt),
        onResetProfile: () => this.handleResetProfile(),
      });
    } else if (modal.type === 'tools') {
      titleEl.textContent = 'Freeware Engineering Toolkit';
      subEl.textContent = 'Breadboard Simulator, OpenFOAM, Betaflight, ArduPilot, Arduino IDE & FreeCAD';
      renderToolkitPanel(body, {
        ...commonHandlers,
        onNavigateSector: (sectorId, tab = 'main') =>
          this.openModal({ type: 'sector', sectorId, tab }),
        onPurchasePerk: (id) => this.handlePurchasePerk(id),
        onExportSaveJson: () => this.handleExportSave(),
        onImportSaveJson: (txt) => this.handleImportSave(txt),
        onResetProfile: () => this.handleResetProfile(),
      });
    } else if (modal.type === 'save') {
      titleEl.textContent = 'Cadet Dossier & Offline Save';
      subEl.textContent = '100% local offline persistence with portable JSON backup';
      renderSavePanel(body, {
        ...commonHandlers,
        onNavigateSector: (sectorId, tab = 'main') =>
          this.openModal({ type: 'sector', sectorId, tab }),
        onPurchasePerk: (id) => this.handlePurchasePerk(id),
        onExportSaveJson: () => this.handleExportSave(),
        onImportSaveJson: (txt) => this.handleImportSave(txt),
        onResetProfile: () => this.handleResetProfile(),
      });
    }
  }

  private closeModal(): void {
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
