// Source d'un agenda externe : un flux ICS (adresse saisie) OU l'agenda Zimbra de l'usager, jamais les deux
// (même règle que l'ancienne interface, qui refuse un formulaire portant à la fois `icsLink` et `platform`).

export type ExternalSource = 'url' | 'zimbra';

/** Nom de plateforme attendu par le serveur (`Field.ZIMBRA`, sensible à la casse). */
export const ZIMBRA_PLATFORM = 'Zimbra';

export interface ExternalDraft {
  title: string;
  color: string;
  source: ExternalSource;
  url: string;
}

/**
 * Le formulaire est-il complet ? Un titre est toujours requis ; l'adresse seulement pour un flux ICS.
 * Exemple : source « zimbra » + titre « Mon Zimbra » → complet sans adresse.
 */
export const isExternalDraftComplete = (draft: ExternalDraft): boolean =>
  draft.title.trim() !== '' && (draft.source === 'zimbra' || draft.url.trim() !== '');

/**
 * Corps envoyé à `POST /calendar/url`.
 * Exemple : source « zimbra » → { title, color, platform: 'Zimbra' } (aucun `icsLink`).
 */
export const buildExternalPayload = (
  draft: ExternalDraft,
): { title: string; color: string; icsLink?: string; platform?: string } => {
  const base = { title: draft.title.trim(), color: draft.color };
  return draft.source === 'zimbra'
    ? { ...base, platform: ZIMBRA_PLATFORM }
    : { ...base, icsLink: draft.url.trim() };
};
