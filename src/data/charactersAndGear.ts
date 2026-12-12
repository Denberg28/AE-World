import type {
  EquippedGear,
  GearItem,
  GearSlot,
  HeroArchetype,
  HeroArchetypeId,
  SectorId,
} from '../types/game';

/* Characters — Genshin-Inspired Skybound Aero-Traveler Archetypes
   Each newly registered Student ID deterministically summons one Hero Archetype,
   or students may click "Roll Random Hero" for a starlight wish-style reroll. */
export const HERO_ARCHETYPES: readonly HeroArchetype[] = [
  {
    id: 'zephyr_glider',
    title: 'Zephyr Slipstream Walker',
    resonanceElement: 'Anemo-Lift Resonance',
    recommendedTrack: 'aerodynamics',
    starRating: 5,
    hairColor: '#1E3A5F',
    accentColor: '#38BDF8',
    cloakColor: '#0F294A',
    motto: 'Where boundary layers hold true, no storm can ground us.',
    lore: 'Raised among the wind-tunnels of High Aethelgard, capable of reading laminar currents across fractured skies.',
    passiveBonusLabel: 'Signature Track: Aerodynamics & OpenFOAM CFD',
  },
  {
    id: 'volt_savant',
    title: 'Volt Avionics Savant',
    resonanceElement: 'Electro-Bus Resonance',
    recommendedTrack: 'avionics_uav',
    starRating: 5,
    hairColor: '#0B1F3A',
    accentColor: '#60A5FA',
    cloakColor: '#1E3A8A',
    motto: 'A single regulated rail separates chaos from symphony.',
    lore: 'A prodigy of breadboard circuits and embedded telemetry who restores dead beacons with clean 3.3V logic.',
    passiveBonusLabel: 'Signature Track: Electronics, Breadboard & Arduino',
  },
  {
    id: 'aegis_warden',
    title: 'Aegis Spar Warden',
    resonanceElement: 'Geo-Structure Resonance',
    recommendedTrack: 'structures_design',
    starRating: 4,
    hairColor: '#334155',
    accentColor: '#93C5FD',
    cloakColor: '#13315C',
    motto: 'Balance the moment arm, and the wing endures the tempest.',
    lore: 'Master of composite spars and V-n load envelopes who turns scrap airframes into sky-fortresses.',
    passiveBonusLabel: 'Signature Track: Aircraft Structures & Materials',
  },
  {
    id: 'nova_ace',
    title: 'Nova Thruster Vanguard',
    resonanceElement: 'Pyro-Thrust Resonance',
    recommendedTrack: 'propulsion',
    starRating: 4,
    hairColor: '#1E293B',
    accentColor: '#F59E0B',
    cloakColor: '#0B1F3A',
    motto: 'Thrust breaks gravity; efficiency conquers the horizon.',
    lore: 'Forged in the turbine test cells, tuning rotors and powerplants to outlast the longest recovery sorties.',
    passiveBonusLabel: 'Signature Track: Powerplant & Propeller Design',
  },
  {
    id: 'aether_tactician',
    title: 'Aether Swarm Tactician',
    resonanceElement: 'Hydro-Telemetry Resonance',
    recommendedTrack: 'avionics_uav',
    starRating: 5,
    hairColor: '#0F294A',
    accentColor: '#22D3EE',
    cloakColor: '#1D4ED8',
    motto: 'Zero overshoot. Infinite horizon. Every drone returns home.',
    lore: 'Commands autonomous UAV wingmen with razor-sharp PID damping and rock-solid RTL watchdogs.',
    passiveBonusLabel: 'Signature Track: UAS, Betaflight & ArduPilot',
  },
  {
    id: 'celestia_architect',
    title: 'Celestia Sky Architect',
    resonanceElement: 'Starlight-Design Resonance',
    recommendedTrack: 'structures_design',
    starRating: 5,
    hairColor: '#E2E8F0',
    accentColor: '#FBBF24',
    cloakColor: '#0B1F3A',
    motto: 'From ragtag blueprints to imperial wings — we rewrite the sky.',
    lore: 'Visionary capstone designer uniting aerodynamics, law, and reliability to build the Aether-1 Sovereign.',
    passiveBonusLabel: 'Signature Track: Aircraft Design & Capstone',
  },
] as const;

/* Gear Forge — 4 Slots x 4 Tiers (Ragtag Beginner -> Academy -> Vanguard -> Imperial Build)
   Keep gear IDs immutable for save compatibility. Edit costCoins/bonuses here to balance economy. */
export const GEAR_CATALOG: readonly GearItem[] = [
  /* Slot 1: Flight Rig / Wings */
  {
    id: 'wings_ragtag',
    slot: 'wings',
    tier: 1,
    tierLabel: 'Ragtag',
    name: 'Patched Canvas Glider Pack',
    costCoins: 0,
    powerScore: 10,
    speedBonus: 0,
    coinBonus: 0,
    xpBonus: 0,
    description: 'Balsa ribs, twine, and hangar tape scavenged from the Static Drift wreckage.',
    visualTag: 'ragtag_pack',
  },
  {
    id: 'wings_academy',
    slot: 'wings',
    tier: 2,
    tierLabel: 'Academy',
    name: 'BSAeE Carbon Winglet Rig',
    costCoins: 70,
    powerScore: 28,
    speedBonus: 0.08,
    coinBonus: 0,
    xpBonus: 0.03,
    description: 'Clean white-and-navy twin winglets issued to certified BSAeE laboratory cadets.',
    visualTag: 'academy_winglets',
  },
  {
    id: 'wings_vanguard',
    slot: 'wings',
    tier: 3,
    tierLabel: 'Vanguard',
    name: 'Cobalt Vectored Aero-Wings',
    costCoins: 160,
    powerScore: 55,
    speedBonus: 0.16,
    coinBonus: 0.05,
    xpBonus: 0.06,
    description: 'Swept cobalt telemetry fins emitting soft cerulean slipstream arcs as you sprint.',
    visualTag: 'vanguard_wings',
  },
  {
    id: 'wings_imperial',
    slot: 'wings',
    tier: 4,
    tierLabel: 'Imperial',
    name: 'Imperial Celestia Seraph Wings',
    costCoins: 300,
    powerScore: 100,
    speedBonus: 0.25,
    coinBonus: 0.1,
    xpBonus: 0.1,
    description: 'Floating pure-white and gold-trimmed royal aero-pinions worthy of a Sky Sovereign.',
    visualTag: 'imperial_wings',
  },

  /* Slot 2: Headgear / Visor */
  {
    id: 'head_ragtag',
    slot: 'headgear',
    tier: 1,
    tierLabel: 'Ragtag',
    name: 'Cracked Scrapyard Goggles',
    costCoins: 0,
    powerScore: 10,
    speedBonus: 0,
    coinBonus: 0,
    xpBonus: 0,
    description: 'Scuffed wind-goggles held tight with spare bungee cord. Gets you through the dust.',
    visualTag: 'ragtag_goggles',
  },
  {
    id: 'head_academy',
    slot: 'headgear',
    tier: 2,
    tierLabel: 'Academy',
    name: 'Blueprint HUD Flight Visor',
    costCoins: 60,
    powerScore: 25,
    speedBonus: 0.03,
    coinBonus: 0.03,
    xpBonus: 0.04,
    description: 'Minimalist cobalt optical visor projecting clean Pitot-static vectors.',
    visualTag: 'academy_visor',
  },
  {
    id: 'head_vanguard',
    slot: 'headgear',
    tier: 3,
    tierLabel: 'Vanguard',
    name: 'Aether Telemetry Circlet',
    costCoins: 145,
    powerScore: 52,
    speedBonus: 0.06,
    coinBonus: 0.06,
    xpBonus: 0.08,
    description: 'Glowing cerulean telemetry crown synchronizing directly with campus relays.',
    visualTag: 'vanguard_circlet',
  },
  {
    id: 'head_imperial',
    slot: 'headgear',
    tier: 4,
    tierLabel: 'Imperial',
    name: 'Imperial Astrolabe Halo',
    costCoins: 260,
    powerScore: 95,
    speedBonus: 0.1,
    coinBonus: 0.1,
    xpBonus: 0.12,
    description: 'A radiant rotating gold-and-sapphire orbital halo signifying Grand Aero mastery.',
    visualTag: 'imperial_halo',
  },

  /* Slot 3: Flight Attire / Cloak */
  {
    id: 'attire_ragtag',
    slot: 'attire',
    tier: 1,
    tierLabel: 'Ragtag',
    name: 'Patchwork Hangar Jumpsuit',
    costCoins: 0,
    powerScore: 10,
    speedBonus: 0,
    coinBonus: 0,
    xpBonus: 0,
    description: 'Oil-stained beginner coveralls stitched from salvaged parachute nylon.',
    visualTag: 'ragtag_suit',
  },
  {
    id: 'attire_academy',
    slot: 'attire',
    tier: 2,
    tierLabel: 'Academy',
    name: 'Crisp BSAeE Cadet Tunic',
    costCoins: 75,
    powerScore: 28,
    speedBonus: 0.04,
    coinBonus: 0.04,
    xpBonus: 0.04,
    description: 'Tailored white flight tunic with deep aerospace navy epaulets and scarf.',
    visualTag: 'academy_tunic',
  },
  {
    id: 'attire_vanguard',
    slot: 'attire',
    tier: 3,
    tierLabel: 'Vanguard',
    name: 'Vanguard Sky-Runner Mantle',
    costCoins: 165,
    powerScore: 58,
    speedBonus: 0.08,
    coinBonus: 0.08,
    xpBonus: 0.08,
    description: 'Flowing cobalt-lined half-cape that billows dynamically across the runway.',
    visualTag: 'vanguard_mantle',
  },
  {
    id: 'attire_imperial',
    slot: 'attire',
    tier: 4,
    tierLabel: 'Imperial',
    name: 'Imperial Sky-Regent Regalia',
    costCoins: 320,
    powerScore: 105,
    speedBonus: 0.12,
    coinBonus: 0.12,
    xpBonus: 0.12,
    description: 'Ceremonial white & royal-navy sovereign coat with gilded aero-crest and long flowing cape.',
    visualTag: 'imperial_regalia',
  },

  /* Slot 4: Engineering Relic / Tool */
  {
    id: 'relic_ragtag',
    slot: 'relic',
    tier: 1,
    tierLabel: 'Ragtag',
    name: 'Bent Slide Rule & Wrench',
    costCoins: 0,
    powerScore: 10,
    speedBonus: 0,
    coinBonus: 0,
    xpBonus: 0,
    description: 'A scratched aluminum slide rule and trusty hex wrench. Every legend starts here.',
    visualTag: 'ragtag_wrench',
  },
  {
    id: 'relic_academy',
    slot: 'relic',
    tier: 2,
    tierLabel: 'Academy',
    name: 'Digital Pitot-Multimeter',
    costCoins: 65,
    powerScore: 26,
    speedBonus: 0,
    coinBonus: 0.05,
    xpBonus: 0.05,
    description: 'Precision pocket diagnostic wand for quick airfoil and 3.3V avionics checks.',
    visualTag: 'academy_meter',
  },
  {
    id: 'relic_vanguard',
    slot: 'relic',
    tier: 3,
    tierLabel: 'Vanguard',
    name: 'Holographic CFD Astrolabe',
    costCoins: 155,
    powerScore: 55,
    speedBonus: 0.04,
    coinBonus: 0.09,
    xpBonus: 0.09,
    description: 'Levitating cerulean wireframe orb projecting live lift/drag and PID matrices.',
    visualTag: 'vanguard_astrolabe',
  },
  {
    id: 'relic_imperial',
    slot: 'relic',
    tier: 4,
    tierLabel: 'Imperial',
    name: 'Imperial Aether-Core Scepter',
    costCoins: 290,
    powerScore: 100,
    speedBonus: 0.08,
    coinBonus: 0.15,
    xpBonus: 0.15,
    description: 'An orbiting royal starlight core harmonizing every restored spire in Aethelgard.',
    visualTag: 'imperial_scepter',
  },
] as const;

export const STARTER_GEAR_IDS: readonly string[] = [
  'wings_ragtag',
  'head_ragtag',
  'attire_ragtag',
  'relic_ragtag',
] as const;

export const DEFAULT_EQUIPPED_GEAR: EquippedGear = {
  wings: 'wings_ragtag',
  headgear: 'head_ragtag',
  attire: 'attire_ragtag',
  relic: 'relic_ragtag',
};

export const GEAR_SLOT_LABELS: Record<GearSlot, string> = {
  wings: 'Flight Rig / Wings',
  headgear: 'Headgear / Visor',
  attire: 'Flight Attire / Coat',
  relic: 'Engineering Relic',
};

/* World — Game Master Atmospheric Chronicles per Sector */
export const SECTOR_CHRONICLES: Record<SectorId, { corrupted: string; restored: string }> = {
  wind_tunnel: {
    corrupted: 'GM Chronicle: Howling static gusts rattle the tunnel vanes. Restore laminar flow to awaken the Western Wind Spire.',
    restored: 'GM Chronicle: Cerulean slipstreams sing cleanly through the annex — the first sky-seal is healed.',
  },
  avionics_bench: {
    corrupted: 'GM Chronicle: Stray voltage arcs flicker along the avionics bus. Tame the 5V BEC rail and 3.3V divider.',
    restored: 'GM Chronicle: Telemetry constellations pulse steady blue across every breadboard node.',
  },
  airframe_hangar: {
    corrupted: 'GM Chronicle: Grounded wings rest silent in the hangar. Rebalance CG and spar margins to lift the fleet.',
    restored: 'GM Chronicle: Every rib and spar stands certified — the hangar doors gleam open to the clouds.',
  },
  propulsion_cell: {
    corrupted: 'GM Chronicle: The test cell hums weak and starved of thrust. Rekindle high-efficiency climb power.',
    restored: 'GM Chronicle: Harmonized propulsion resonates across the runway — endurance for the farthest horizon.',
  },
  uav_ops: {
    corrupted: 'GM Chronicle: Rogue oscillations toss autonomous quadrotors off course. Damp the PID loop and arm RTL.',
    restored: 'GM Chronicle: Disciplined autonomous wingmen hover in crisp formation over the helipad.',
  },
  sky_spire: {
    corrupted: 'GM Chronicle: The Grand Sky Spire awaits all five restored seals to launch Aether-1 and banish the Static Drift.',
    restored: 'GM Chronicle: Starlight beacons pierce the cleared heavens — Aethelgard hails its Aeronautical Engineer Hero!',
  },
};

export function getArchetypeById(id: HeroArchetypeId | undefined): HeroArchetype {
  return HERO_ARCHETYPES.find((a) => a.id === id) ?? HERO_ARCHETYPES[0];
}

export function getGearById(id: string | undefined): GearItem | undefined {
  return GEAR_CATALOG.find((g) => g.id === id);
}

export function getGearBySlot(slot: GearSlot): GearItem[] {
  return GEAR_CATALOG.filter((g) => g.slot === slot);
}

/* Characters — Deterministic Student-ID Resonance Roll + Random Wish Selector */
export function selectArchetypeForStudentId(studentId: string): HeroArchetype {
  const clean = studentId.trim().toUpperCase();
  if (!clean) {
    return HERO_ARCHETYPES[0];
  }
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % HERO_ARCHETYPES.length;
  return HERO_ARCHETYPES[index];
}

export function rollRandomArchetype(
  excludeId?: HeroArchetypeId,
  randomFn: () => number = Math.random
): HeroArchetype {
  const pool = excludeId
    ? HERO_ARCHETYPES.filter((a) => a.id !== excludeId)
    : [...HERO_ARCHETYPES];
  const idx = Math.min(pool.length - 1, Math.floor(Math.max(0, randomFn()) * pool.length));
  return pool[idx];
}

export function computeBuildTier(equipped: EquippedGear): {
  gearPower: number;
  buildTierName: string;
  buildStars: number;
  speedBonus: number;
  coinBonus: number;
  xpBonus: number;
} {
  const items = [
    getGearById(equipped.wings),
    getGearById(equipped.headgear),
    getGearById(equipped.attire),
    getGearById(equipped.relic),
  ].filter((item): item is GearItem => Boolean(item));

  const gearPower = items.reduce((sum, g) => sum + g.powerScore, 0);
  const speedBonus = items.reduce((sum, g) => sum + g.speedBonus, 0);
  const coinBonus = items.reduce((sum, g) => sum + g.coinBonus, 0);
  const xpBonus = items.reduce((sum, g) => sum + g.xpBonus, 0);

  let buildTierName = 'Ragtag Scrapyard Beginner';
  let buildStars = 1;
  if (gearPower >= 360) {
    buildTierName = 'Imperial Sky Sovereign';
    buildStars = 5;
  } else if (gearPower >= 240) {
    buildTierName = 'Imperial Aspirant Build';
    buildStars = 4;
  } else if (gearPower >= 150) {
    buildTierName = 'Vanguard Aerospace Build';
    buildStars = 3;
  } else if (gearPower >= 70) {
    buildTierName = 'Academy Standard Build';
    buildStars = 2;
  }

  return {
    gearPower,
    buildTierName,
    buildStars,
    speedBonus: Math.round(speedBonus * 1000) / 1000,
    coinBonus: Math.round(coinBonus * 1000) / 1000,
    xpBonus: Math.round(xpBonus * 1000) / 1000,
  };
}
