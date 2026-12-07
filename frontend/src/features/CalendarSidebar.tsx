import {
  Button,
  Checkbox,
  Dropdown,
  FormControl,
  Heading,
  Input,
  Label,
} from '@open-ent/react';
import {
  IconDelete,
  IconDownload,
  IconEdit,
  IconGlobe,
  IconOptions,
  IconPlus,
  IconRefresh,
  IconShare,
  IconUpload,
} from '@open-ent/react/icons';
import { CSSProperties, FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalSource, ZIMBRA_PLATFORM, isExternalDraftComplete } from '../externalSource';

import { Calendar } from '../api';
import { dateLocale } from '../locale';
import { CalendarRights } from '../rights';
import { calendarLabel } from '../calendarLabel';
import { calendarColor } from '../utils';

/** Une action du menu d'un agenda. */
interface RowAction {
  key: string;
  label: string;
  icon: JSX.Element;
  onClick: () => void;
}

/** Une ligne d'agenda : case à cocher (visibilité), pastille de couleur, titre, menu d'actions. */
function CalendarRow({
  calendar,
  checked,
  onToggle,
  subtitle,
  actions,
}: {
  calendar: Calendar;
  checked: boolean;
  onToggle: () => void;
  subtitle?: string;
  actions: RowAction[];
}) {
  const { t } = useTranslation(['calendar', 'common']);

  return (
    <li className="d-flex align-items-center justify-content-between gap-4 py-4">
      <label className="agenda-calendar-label d-flex align-items-center gap-8 overflow-hidden m-0">
        <Checkbox checked={checked} onChange={onToggle} aria-label={calendarLabel(calendar, t)} />
        <span
          aria-hidden="true"
          className="agenda-swatch"
          style={{ '--agenda-color': calendarColor(calendar.color) } as CSSProperties}
        />
        {/* Passage à la ligne plutôt que troncature : le nom de l'établissement doit rester lisible. */}
        <span className="text-break" title={calendarLabel(calendar, t)}>
          {calendarLabel(calendar, t)}
          {subtitle && <span className="small text-gray-700"> ({subtitle})</span>}
        </span>
      </label>
      {actions.length > 0 && (
        <div className="flex-shrink-0">
          <Dropdown placement="bottom-end">
            <Dropdown.Trigger
              variant="ghost"
              size="sm"
              hideCarret
              icon={<IconOptions />}
              aria-label={`${t('calendar.actions', { defaultValue: 'Actions' })} : ${calendarLabel(calendar, t)}`}
            />
            <Dropdown.Menu>
              {actions.map((a) => (
                <Dropdown.Item key={a.key} icon={a.icon} onClick={a.onClick}>
                  {a.label}
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown>
        </div>
      )}
    </li>
  );
}

/** Titre de section de la barre latérale, avec son action d'ajout optionnelle. */
function SidebarSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-24">
      <Heading level="h2" headingStyle="h5" className="mb-8">
        {title}
      </Heading>
      {children}
      {action && <div className="mt-8">{action}</div>}
    </section>
  );
}

export interface CalendarSidebarProps {
  myCalendars: Calendar[];
  /** Agendas d'établissement, section dédiée comme dans l'IHM AngularJS. */
  structureCalendars: Calendar[];
  /** Agendas de groupe, section dédiée comme dans l'IHM AngularJS. */
  groupCalendars: Calendar[];
  sharedCalendars: Calendar[];
  externalCalendars: Calendar[];
  /** Resynchronise un agenda externe ; `syncingIds` = ceux dont la mise à jour est en cours. */
  onSyncExternal: (calendar: Calendar) => void;
  syncingIds: Set<string>;
  /** Dernier résultat d'une resynchronisation (message de l'usager). */
  syncMessage: { kind: 'success' | 'info' | 'error'; text: string } | null;
  canSyncExternal: boolean;
  isLoading: boolean;
  isVisible: (id: string) => boolean;
  onToggle: (id: string) => void;
  onCreate: () => void;
  onEdit: (calendar: Calendar) => void;
  onShare: (calendar: Calendar) => void;
  onDelete: (calendar: Calendar) => void;
  onPortalPublish: (calendar: Calendar) => void;
  /** Ouvre l'import d'un fichier iCalendar dans cet agenda. */
  onImportIcs: (calendar: Calendar) => void;
  /** Télécharge le flux iCalendar de cet agenda. */
  onExportIcs: (calendar: Calendar) => void;
  /** Droits de l'usager sur un agenda : seules les actions permises sont proposées. */
  rightsOf: (calendar: Calendar) => CalendarRights;
  /** L'usager a-t-il le droit de workflow « créer un agenda » ? */
  canCreateCalendar: boolean;
  /** Identifiant de l'usager, pour ne pas répéter son nom sur ses propres agendas. */
  myOwnerId: string;
  /**
   * Afficher ou masquer les vacances scolaires en fond de l'agenda. `available` est faux quand
   * l'usager n'a aucun établissement dont l'EDT fournit les vacances : la case est alors omise.
   */
  holidaysToggle?: { show: boolean; available: boolean; onToggle: () => void };
  /** Formulaire d'ajout d'un agenda externe (flux ICS). */
  externalForm: {
    isOpen: boolean;
    title: string;
    url: string;
    color: string;
    /** Source choisie : flux ICS ou agenda Zimbra de l'usager. */
    source: ExternalSource;
    /** Zimbra est-il proposé (réglage de la plateforme) ? Sinon seul le flux ICS l'est. */
    zimbraAvailable: boolean;
    onSourceChange: (source: ExternalSource) => void;
    isPending: boolean;
    isError: boolean;
    /** Droit d'ajouter un flux externe (même droit de workflow que créer un agenda). */
    canAdd: boolean;
    onOpenChange: (open: boolean) => void;
    onTitleChange: (value: string) => void;
    onUrlChange: (value: string) => void;
    onColorChange: (value: string) => void;
    onSubmit: () => void;
  };
}

/** Barre latérale : mes agendas, ceux partagés avec moi, et les flux externes. */
export function CalendarSidebar({
  myCalendars,
  structureCalendars,
  groupCalendars,
  sharedCalendars,
  externalCalendars,
  onSyncExternal,
  syncingIds,
  syncMessage,
  canSyncExternal,
  isLoading,
  isVisible,
  onToggle,
  onCreate,
  onEdit,
  onShare,
  onDelete,
  onPortalPublish,
  onImportIcs,
  onExportIcs,
  rightsOf,
  canCreateCalendar,
  myOwnerId,
  holidaysToggle,
  externalForm,
}: CalendarSidebarProps) {
  const { t } = useTranslation(['calendar', 'common']);

  const emptyLabel = t('calendar.shared.none', { defaultValue: "Pas d'agenda" });
  const publishLabel = t('calendar.portalpublish.title', {
    defaultValue: 'Publier sur le portail public',
  });

  /** Publier sur le portail : réservé aux agendas d'établissement qu'on peut gérer. */
  const publishAction = (c: Calendar, rights: CalendarRights): RowAction[] =>
    c.type === 'structure' && rights.manage
      ? [{ key: 'publish', label: publishLabel, icon: <IconGlobe />, onClick: () => onPortalPublish(c) }]
      : [];

  const actionsFor = (c: Calendar): RowAction[] => {
    const rights = rightsOf(c);
    const actions: RowAction[] = [...publishAction(c, rights)];
    // L'agenda par défaut n'est ni partageable ni supprimable (parité AngularJS `!is_default`).
    if (rights.share && !c.is_default) {
      actions.push({
        key: 'share',
        label: t('calendar.share', { defaultValue: 'Partager' }),
        icon: <IconShare />,
        onClick: () => onShare(c),
      });
    }
    if (c.isExternal && canSyncExternal) {
      actions.push({
        key: 'sync',
        label: syncingIds.has(c._id)
          ? t('calendar.external.syncing', { defaultValue: 'Mise à jour en cours…' })
          : t('calendar.external.sync', { defaultValue: 'Mettre à jour' }),
        icon: <IconRefresh />,
        onClick: () => !syncingIds.has(c._id) && onSyncExternal(c),
      });
    }
    if (!c.isExternal) {
      actions.push({
        key: 'export',
        label: t('calendar.export', { defaultValue: 'Exporter' }),
        icon: <IconDownload />,
        onClick: () => onExportIcs(c),
      });
    }
    // L'import écrit dans l'agenda : le serveur l'exige en « manager », et le refuse
    // sur un agenda externe (alimenté par son flux).
    if (rights.manage && !c.isExternal) {
      actions.push({
        key: 'import',
        label: t('calendar.import', { defaultValue: 'Importer' }),
        icon: <IconUpload />,
        onClick: () => onImportIcs(c),
      });
    }
    if (rights.manage) {
      actions.push({
        key: 'edit',
        label: t('calendar.edit', { defaultValue: 'Éditer un agenda' }),
        icon: <IconEdit />,
        onClick: () => onEdit(c),
      });
    }
    if (rights.remove && !c.is_default) {
      actions.push({
        key: 'delete',
        label: t('calendar.delete', { defaultValue: 'Supprimer' }),
        icon: <IconDelete />,
        onClick: () => onDelete(c),
      });
    }
    return actions;
  };

  /** « dernière mise à jour : 12/10/2026 08:30 » sous le nom d'un agenda externe synchronisé. */
  const lastUpdateLabel = (c: Calendar): string | undefined => {
    if (!c.updated) return undefined;
    const d = new Date(c.updated);
    if (Number.isNaN(d.getTime())) return undefined;
    return `${t('calendar.last.update', { defaultValue: 'Dernière mise à jour' })} : ${d.toLocaleString(dateLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  };

  const externalDraft = {
    title: externalForm.title,
    color: externalForm.color,
    source: externalForm.source,
    url: externalForm.url,
  };

  const submitExternal = (e: FormEvent) => {
    e.preventDefault();
    if (isExternalDraftComplete(externalDraft)) externalForm.onSubmit();
  };

  return (
    <aside className="agenda-sidebar col-12 col-lg-3 py-16 pe-lg-16">
      <SidebarSection
        title={t('calendar.mycalendars', { defaultValue: 'Mes agendas' })}
        action={
          canCreateCalendar && (
            <Button
              type="button"
              color="tertiary"
              variant="ghost"
              size="sm"
              leftIcon={<IconPlus />}
              onClick={onCreate}
            >
              {t('calendar.new', { defaultValue: 'Créer un agenda' })}
            </Button>
          )
        }
      >
        {isLoading ? (
          <p className="small text-gray-700 m-0">
            {t('calendar.loading', { defaultValue: 'Chargement…' })}
          </p>
        ) : (
          <ul className="list-unstyled m-0">
            {myCalendars.length === 0 && <li className="small text-gray-700">{emptyLabel}</li>}
            {myCalendars.map((c) => (
              <CalendarRow
                key={c._id}
                calendar={c}
                checked={isVisible(c._id)}
                onToggle={() => onToggle(c._id)}
                actions={actionsFor(c)}
              />
            ))}
          </ul>
        )}
      </SidebarSection>

      {/*
        Sections toujours visibles, même vides (état "Pas d'agenda") — comme les sections
        sœurs ci-dessous. Les masquer via une condition sur le count est le piège déjà vécu côté
        AngularJS (cf. mémoire calendar-agendas-etablissement-groupe) : sans section visible, rien
        n'indique à l'usager que la fonctionnalité existe.
      */}
      <SidebarSection
        title={t('calendar.structure.calendars', { defaultValue: "Agendas de l'établissement" })}
      >
        <ul className="list-unstyled m-0">
          {structureCalendars.length === 0 && <li className="small text-gray-700">{emptyLabel}</li>}
          {structureCalendars.map((c) => (
            <CalendarRow
              key={c._id}
              calendar={c}
              checked={isVisible(c._id)}
              onToggle={() => onToggle(c._id)}
              subtitle={c.owner?.userId === myOwnerId ? undefined : c.owner?.displayName}
              actions={actionsFor(c)}
            />
          ))}
        </ul>
      </SidebarSection>

      <SidebarSection title={t('calendar.group.calendars', { defaultValue: 'Agendas de groupe' })}>
        <ul className="list-unstyled m-0">
          {groupCalendars.length === 0 && <li className="small text-gray-700">{emptyLabel}</li>}
          {groupCalendars.map((c) => (
            <CalendarRow
              key={c._id}
              calendar={c}
              checked={isVisible(c._id)}
              onToggle={() => onToggle(c._id)}
              subtitle={c.owner?.userId === myOwnerId ? undefined : c.owner?.displayName}
              actions={actionsFor(c)}
            />
          ))}
        </ul>
      </SidebarSection>

      <SidebarSection title={t('calendar.sharedcalendars', { defaultValue: 'Agendas partagés' })}>
        <ul className="list-unstyled m-0">
          {sharedCalendars.length === 0 && <li className="small text-gray-700">{emptyLabel}</li>}
          {sharedCalendars.map((c) => (
            <CalendarRow
              key={c._id}
              calendar={c}
              checked={isVisible(c._id)}
              onToggle={() => onToggle(c._id)}
              subtitle={c.owner?.displayName}
              actions={actionsFor(c)}
            />
          ))}
        </ul>
      </SidebarSection>

      <SidebarSection
        title={t('calendar.externalcalendars', { defaultValue: 'Agendas externes' })}
        action={
          externalForm.canAdd && !externalForm.isOpen && (
            <Button
              type="button"
              color="tertiary"
              variant="ghost"
              size="sm"
              leftIcon={<IconPlus />}
              onClick={() => externalForm.onOpenChange(true)}
            >
              {t('calendar.add.external.calendar', { defaultValue: 'Ajouter un agenda externe' })}
            </Button>
          )
        }
      >
        <ul className="list-unstyled m-0">
          {externalCalendars.length === 0 && <li className="small text-gray-700">{emptyLabel}</li>}
          {externalCalendars.map((c) => (
            <CalendarRow
              key={c._id}
              calendar={c}
              checked={isVisible(c._id)}
              onToggle={() => onToggle(c._id)}
              subtitle={lastUpdateLabel(c)}
              actions={actionsFor(c)}
            />
          ))}
        </ul>
        {syncMessage && (
          <p
            className={`small mt-8 mb-0 ${syncMessage.kind === 'error' ? 'text-danger' : 'text-gray-700'}`}
            role="status"
            data-calendar-sync-message
          >
            {syncMessage.text}
          </p>
        )}

        {externalForm.isOpen && (
          <form className="mt-12 d-flex flex-column gap-8" onSubmit={submitExternal}>
            <FormControl id="external-title">
              <Label>{t('calendar.external.title', { defaultValue: "Titre de l'agenda" })}</Label>
              <Input
                type="text"
                size="sm"
                value={externalForm.title}
                onChange={(e) => externalForm.onTitleChange(e.target.value)}
              />
            </FormControl>
            {externalForm.zimbraAvailable && (
              <fieldset className="d-flex flex-column gap-4 m-0 p-0 border-0" data-external-source>
                <legend className="small fw-bold mb-4">
                  {t('calendar.addition.choice', { defaultValue: "Origine de l'agenda" })}
                </legend>
                <label className="d-flex align-items-center gap-8 small">
                  <input
                    type="radio"
                    name="external-source"
                    className="form-check-input m-0"
                    checked={externalForm.source === 'url'}
                    onChange={() => externalForm.onSourceChange('url')}
                  />
                  {t('calendar.external.from.url', { defaultValue: 'Un calendrier à partir d’une URL' })}
                </label>
                <label className="d-flex align-items-center gap-8 small">
                  <input
                    type="radio"
                    name="external-source"
                    className="form-check-input m-0"
                    checked={externalForm.source === 'zimbra'}
                    onChange={() => externalForm.onSourceChange('zimbra')}
                  />
                  {t('calendar.your.calendar', { defaultValue: 'Votre calendrier {0}' }).replace('{0}', ZIMBRA_PLATFORM)}
                </label>
              </fieldset>
            )}
            {externalForm.source === 'url' && (
              <FormControl id="external-url">
                <Label>{t('calendar.external.url', { defaultValue: 'URL du flux ICS' })}</Label>
                <Input
                  type="url"
                  size="sm"
                  value={externalForm.url}
                  onChange={(e) => externalForm.onUrlChange(e.target.value)}
                />
              </FormControl>
            )}
            <FormControl id="external-color">
              <Label>{t('calendar.color', { defaultValue: "Couleur de l'agenda" })}</Label>
              <input
                type="color"
                className="form-control form-control-color"
                value={externalForm.color}
                onChange={(e) => externalForm.onColorChange(e.target.value)}
              />
            </FormControl>
            {externalForm.isError && (
              <p className="small text-danger m-0" role="alert">
                {t('calendar.external.error', {
                  defaultValue: 'Ajout refusé (URL non autorisée par la plateforme ?).',
                })}
              </p>
            )}
            <div className="d-flex gap-8">
              <Button
                type="submit"
                color="primary"
                variant="filled"
                size="sm"
                isLoading={externalForm.isPending}
                disabled={!isExternalDraftComplete(externalDraft)}
              >
                {t('calendar.add', { defaultValue: "Ajouter l'agenda" })}
              </Button>
              <Button
                type="button"
                color="tertiary"
                variant="ghost"
                size="sm"
                onClick={() => externalForm.onOpenChange(false)}
              >
                {t('calendar.cancel', { defaultValue: 'Annuler' })}
              </Button>
            </div>
          </form>
        )}
      </SidebarSection>

      {holidaysToggle?.available && (
        <SidebarSection title={t('calendar.holidays.title', { defaultValue: 'Vacances scolaires' })}>
          <label className="d-flex align-items-center gap-8 small" data-calendar-holidays-toggle>
            <input type="checkbox" className="form-check-input m-0" checked={holidaysToggle.show} onChange={holidaysToggle.onToggle} />
            {t('calendar.holidays.show', { defaultValue: 'Afficher les vacances et jours fériés de mon établissement' })}
          </label>
        </SidebarSection>
      )}
    </aside>
  );
}

export default CalendarSidebar;
