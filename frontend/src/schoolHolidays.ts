import { toDateOnly } from './utils';

/**
 * Période de fermeture d'un établissement de l'usager, servie par `GET /calendar/holidays` :
 * vacances scolaires et jours fériés importés par l'EDT selon la zone de l'établissement,
 * ou exclusion saisie par l'établissement. Dates civiles locales `YYYY-MM-DDTHH:mm:ss`.
 */
export interface SchoolHoliday {
  startDate: string;
  endDate: string;
  description: string;
  zone: string | null;
  kind: 'holiday' | 'public-holiday' | 'closure';
  structureIds: string[];
}

/** Périodes qui couvrent ce jour. Ex. « Vacances de Noël » du 19/12 au 03/01 couvre le 25/12. */
export function holidaysOfDay(holidays: SchoolHoliday[], day: Date): SchoolHoliday[] {
  const d = toDateOnly(day);
  return holidays.filter((h) => h.startDate.slice(0, 10) <= d && d <= h.endDate.slice(0, 10));
}

/** Plusieurs zones parmi les périodes : il faut alors préciser la zone dans chaque libellé. */
export function isMultiZone(holidays: SchoolHoliday[]): boolean {
  return new Set(holidays.map((h) => h.zone).filter(Boolean)).size > 1;
}

/** Libellé affiché. Ex. « Vacances d'Hiver – Zone A » quand les enfants relèvent de deux zones. */
export function holidayLabel(holiday: SchoolHoliday, multiZone: boolean): string {
  return multiZone && holiday.zone && holiday.kind !== 'closure'
    ? `${holiday.description} – ${holiday.zone}`
    : holiday.description;
}

/**
 * Le libellé d'une période s'écrit sur son premier jour, et le reprend en début de ligne (lundi)
 * ou de grille, pour qu'une période à cheval sur deux semaines reste nommée sur chacune.
 */
export function startsLabelOn(holiday: SchoolHoliday, day: Date, firstVisibleDay?: Date): boolean {
  const d = toDateOnly(day);
  if (holiday.startDate.slice(0, 10) === d) return true;
  if (firstVisibleDay && toDateOnly(firstVisibleDay) === d) return true;
  return day.getDay() === 1;
}

/**
 * Fenêtre à demander au serveur pour la vue affichée : large (six semaines de part et d'autre
 * du curseur) pour que changer de semaine ou de mois ne relance pas de requête à chaque fois.
 * La vue Liste filtre sur ses propres dates : on y prend un an de part et d'autre.
 */
export function holidaysWindow(cursor: Date, view: string): { start: string; end: string } {
  const months = view === 'list' ? 12 : 2;
  const start = new Date(cursor.getFullYear(), cursor.getMonth() - months, 1);
  const end = new Date(cursor.getFullYear(), cursor.getMonth() + months + 1, 0);
  return { start: toDateOnly(start), end: toDateOnly(end) };
}

/** Périodes qui recoupent [from, to] (jours `YYYY-MM-DD`, bornes incluses, vides = sans borne). */
export function holidaysInRange(holidays: SchoolHoliday[], from: string, to: string): SchoolHoliday[] {
  return holidays.filter((h) => (!from || h.endDate.slice(0, 10) >= from) && (!to || h.startDate.slice(0, 10) <= to));
}
