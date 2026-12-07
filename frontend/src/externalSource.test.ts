import { describe, expect, it } from 'vitest';
import { buildExternalPayload, isExternalDraftComplete, ZIMBRA_PLATFORM } from './externalSource';

const base = { title: '  Mon agenda ', color: '#112233', url: '', source: 'url' as const };

describe('externalSource', () => {
  it('flux ICS : adresse requise, jamais de plateforme', () => {
    expect(isExternalDraftComplete(base)).toBe(false);
    const draft = { ...base, url: ' https://exemple.fr/a.ics ' };
    expect(isExternalDraftComplete(draft)).toBe(true);
    expect(buildExternalPayload(draft)).toEqual({ title: 'Mon agenda', color: '#112233', icsLink: 'https://exemple.fr/a.ics' });
  });

  it('Zimbra : pas d’adresse requise, plateforme « Zimbra » sans icsLink', () => {
    const draft = { ...base, source: 'zimbra' as const, url: 'https://ignore.fr' };
    expect(isExternalDraftComplete(draft)).toBe(true);
    const payload = buildExternalPayload(draft);
    expect(payload).toEqual({ title: 'Mon agenda', color: '#112233', platform: ZIMBRA_PLATFORM });
    expect('icsLink' in payload).toBe(false);
  });

  it('un titre vide rend le formulaire incomplet, quelle que soit la source', () => {
    expect(isExternalDraftComplete({ ...base, title: '  ', source: 'zimbra' })).toBe(false);
  });
});
