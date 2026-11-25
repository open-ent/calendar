import { describe, expect, it } from 'vitest';

import {
  holidayLabel,
  holidaysInRange,
  holidaysOfDay,
  holidaysWindow,
  isMultiZone,
  SchoolHoliday,
  startsLabelOn,
} from './schoolHolidays';

const h = (description: string, startDate: string, endDate: string, zone: string | null = 'Zone B', kind: SchoolHoliday['kind'] = 'holiday'): SchoolHoliday => ({
  description,
  startDate,
  endDate,
  zone,
  kind,
  structureIds: ['s1'],
});

const noel = h('Vacances de Noël', '2026-12-19T00:00:00', '2027-01-03T23:59:59');
const hiverA = h("Vacances d'Hiver", '2027-02-13T00:00:00', '2027-02-28T23:59:59', 'Zone A');
const hiverB = h("Vacances d'Hiver", '2027-02-20T00:00:00', '2027-03-07T23:59:59', 'Zone B');

describe('holidaysOfDay', () => {
  it('garde les périodes qui couvrent le jour, bornes comprises', () => {
    expect(holidaysOfDay([noel], new Date(2026, 11, 25))).toEqual([noel]);
    expect(holidaysOfDay([noel], new Date(2026, 11, 19))).toEqual([noel]);
    expect(holidaysOfDay([noel], new Date(2027, 0, 3))).toEqual([noel]);
    expect(holidaysOfDay([noel], new Date(2027, 0, 4))).toEqual([]);
  });
});

describe('isMultiZone / holidayLabel', () => {
  it('précise la zone seulement quand plusieurs zones coexistent', () => {
    expect(isMultiZone([noel])).toBe(false);
    expect(isMultiZone([hiverA, hiverB])).toBe(true);
    expect(holidayLabel(hiverA, true)).toBe("Vacances d'Hiver – Zone A");
    expect(holidayLabel(hiverA, false)).toBe("Vacances d'Hiver");
  });

  it("n'ajoute pas de zone à une fermeture propre à l'établissement", () => {
    const closure = h('Journée pédagogique', '2027-03-01T00:00:00', '2027-03-01T23:59:59', 'Zone B', 'closure');
    expect(holidayLabel(closure, true)).toBe('Journée pédagogique');
  });
});

describe('startsLabelOn', () => {
  it('nomme la période à son début, en début de grille et chaque lundi', () => {
    expect(startsLabelOn(noel, new Date(2026, 11, 19))).toBe(true);
    expect(startsLabelOn(noel, new Date(2026, 11, 21))).toBe(true); // lundi
    expect(startsLabelOn(noel, new Date(2026, 11, 22))).toBe(false);
    expect(startsLabelOn(noel, new Date(2026, 11, 23), new Date(2026, 11, 23))).toBe(true);
  });
});

describe('holidaysWindow', () => {
  it('couvre deux mois de part et d’autre du curseur, un an en vue Liste', () => {
    expect(holidaysWindow(new Date(2026, 11, 15), 'month')).toEqual({ start: '2026-10-01', end: '2027-02-28' });
    expect(holidaysWindow(new Date(2026, 11, 15), 'list')).toEqual({ start: '2025-12-01', end: '2027-12-31' });
  });
});

describe('holidaysInRange', () => {
  it('garde les périodes qui recoupent le filtre', () => {
    expect(holidaysInRange([noel, hiverA], '2027-01-01', '2027-01-31')).toEqual([noel]);
    expect(holidaysInRange([noel, hiverA], '', '')).toEqual([noel, hiverA]);
  });
});
