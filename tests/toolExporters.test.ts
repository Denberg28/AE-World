import { describe, expect, it } from 'vitest';
import { generateToolTemplate } from '../src/engine/toolExporters';
import type { HeroProfile, ToolExportId } from '../src/types/game';

const SAMPLE_HERO: HeroProfile = {
  name: 'Cadet Aero',
  studentId: 'AE-2026-204',
  track: 'avionics_uav',
  yearLevel: 3,
  suitTrim: 'navy_white',
  archetypeId: 'aether_tactician',
  createdAt: '2026-12-12T00:00:00.000Z',
};

describe('toolExporters — Freeware Companion Templates', () => {
  const exportIds: ToolExportId[] = [
    'openfoam_airfoil',
    'breadboard_arduino',
    'structures_checklist',
    'propulsion_sheet',
    'betaflight_cli',
    'ardupilot_param',
  ];

  it('generates stamped, non-empty offline starter files for every supported freeware tool', () => {
    for (const id of exportIds) {
      const file = generateToolTemplate(id, SAMPLE_HERO);
      expect(file.filename).toContain('AE-2026-204');
      expect(file.content.length).toBeGreaterThan(120);
      expect(file.content).toContain('AE-2026-204');
    }
  });

  it('includes explicit PROPS OFF / bench safety warnings on UAV and Arduino templates', () => {
    const bf = generateToolTemplate('betaflight_cli', SAMPLE_HERO);
    expect(bf.content).toContain('REMOVE ALL PROPELLERS');

    const ap = generateToolTemplate('ardupilot_param', SAMPLE_HERO);
    expect(ap.content).toContain('TEST IN ARDUPILOT SITL FIRST');
    expect(ap.content).toContain('FS_THR_ENABLE,1');

    const arduino = generateToolTemplate('breadboard_arduino', SAMPLE_HERO);
    expect(arduino.content).toContain('https://breadboardsimulator.com/');
    expect(arduino.content).toContain('void setup()');
  });
});
