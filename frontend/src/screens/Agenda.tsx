import { AppHeader, Breadcrumb, Button, useEdificeClient, useHasWorkflow } from '@open-ent/react';
import { IconPlus } from '@open-ent/react/icons';
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { api, Calendar, CalendarEvent } from '../api';
import { isZimbraEnabled } from '../config';
import { buildExternalPayload, ExternalSource } from '../externalSource';
import { formatDuration, runExternalSync } from '../externalSync';
import { ConfirmModal } from '../components/ConfirmModal';
import { RecurrenceScope, RecurrenceScopeModal } from '../components/RecurrenceScopeModal';
import { AgendaToolbar } from '../features/AgendaToolbar';
import { DayView, FortnightView, ListView, MonthView, WeekView } from '../features/AgendaViews';
import { CalendarSidebar } from '../features/CalendarSidebar';
import { useCalendarVisibility } from '../hooks/useCalendarVisibility';
import {
  calendarRights,
  CalendarRights,
  CalendarType,
  eventRights,
  WORKFLOW,
} from '../rights';
import { holidaysWindow } from '../schoolHolidays';
import { AgendaView, calendarColor, periodLabel, shiftCursor } from '../utils';
import { CalendarDialog } from './CalendarDialog';
import { DeleteEventModal } from './DeleteEventModal';
import { AvailabilityDialog } from './AvailabilityDialog';
import { IcsImportDialog } from './IcsImportDialog';

// Le formulaire et la fiche d'un événement embarquent l'éditeur riche (tiptap, ~800 ko) : on
// diffère leur chargement pour garder l'ouverture de l'agenda légère. La frontière `Suspense`
// est posée ICI, hors de toute fenêtre modale : suspendre à l'intérieur d'une modale du socle,
// animée par react-spring, lève une erreur React #321 et la fenêtre ne s'affiche jamais.
const EventDialog = lazy(() => import('./EventDialog'));
const EventDetails = lazy(() => import('./EventDetails'));
import { PortalPublishDialog } from './PortalPublishDialog';
import { ShareDialog } from './ShareDialog';

/** Couleur attribuée d'office à un agenda externe ajouté par URL. */
const EXTERNAL_CALENDAR_COLOR = '#e63b3b';

type EventDialogState = {
  event?: CalendarEvent;
  defaultCalendarId?: string;
  defaultStart?: Date;
  scope?: RecurrenceScope;
} | null;
/** Édition en attente du choix « cette occurrence / toute la récurrence ». */
type ScopePromptState = { event: CalendarEvent } | null;
type CalendarDialogState = { mode: 'new' } | { mode: 'edit'; calendar: Calendar } | null;
type ShareDialogState = {
  resourceId: string;
  resourceName: string;
  title: string;
  kind: 'calendar' | 'event';
} | null;
type ConfirmState =
  | { kind: 'calendar'; calendar: Calendar }
  | { kind: 'external'; calendar: Calendar }
  | null;

/** Agenda : barre latérale des agendas + vues Jour / Semaine / Mois / Liste des événements. */
export function Agenda() {
  const { t } = useTranslation(['calendar', 'common']);
  const qc = useQueryClient();
  const { currentApp, user } = useEdificeClient();
  const me = user as { userId?: string; groupsIds?: string[] } | undefined;
  const myUserId = me?.userId ?? '';
  const myGroupIds = useMemo(() => me?.groupsIds ?? [], [me]);

  const canCreateCalendar = useHasWorkflow(WORKFLOW.createCalendar) === true;
  const canCreateStructure = useHasWorkflow(WORKFLOW.createStructureCalendar) === true;
  const canCreateGroup = useHasWorkflow(WORKFLOW.createGroupCalendar) === true;
  const canSyncExternal = useHasWorkflow(WORKFLOW.syncExternalCalendar) === true;
  const canAddExternal = useHasWorkflow(WORKFLOW.importExternalCalendar) === true;
  const allowedCalendarTypes = useMemo<CalendarType[]>(() => {
    const types: CalendarType[] = [];
    if (canCreateStructure) types.push('structure');
    if (canCreateGroup) types.push('group');
    return types;
  }, [canCreateStructure, canCreateGroup]);
  // Un agenda d'établissement se rattache à la structure de l'usager (la première, comme l'Angular).
  const myStructures = user as { structures?: string[]; structureNames?: string[] } | undefined;
  const myStructureId = myStructures?.structures?.[0];
  /** Pour le sélecteur du panneau Disponibilités — mêmes listes parallèles que l'Angular (`model.me.structures`/`structureNames`). */
  const availabilityStructures = useMemo(
    () =>
      (myStructures?.structures ?? []).map((id, i) => ({
        id,
        name: myStructures?.structureNames?.[i] ?? id,
      })),
    [myStructures],
  );

  const calendarsQuery = useQuery({ queryKey: ['calendar', 'calendars'], queryFn: api.getCalendars });
  const calendars = useMemo(() => calendarsQuery.data ?? [], [calendarsQuery.data]);

  const { isVisible, toggle, reveal } = useCalendarVisibility(calendars);

  // Lien profond `#/view/:calendarId` : l'agenda demandé est rendu visible ; inconnu → message « introuvable ».
  const { calendarId: deepLinkId } = useParams();
  const deepLinkMissing = !!deepLinkId && calendarsQuery.isSuccess && !calendars.some((c) => c._id === deepLinkId);
  useEffect(() => {
    if (deepLinkId && calendars.some((c) => c._id === deepLinkId)) reveal(deepLinkId);
    // `reveal` change à chaque rendu : seul le chargement des agendas ou l'identifiant déclenche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkId, calendars]);
  const visibleCalendars = useMemo(
    () => calendars.filter((c) => isVisible(c._id)),
    [calendars, isVisible],
  );

  const eventQueries = useQueries({
    queries: visibleCalendars.map((c) => ({
      queryKey: ['calendar', 'events', c._id],
      queryFn: () => api.getEvents(c._id),
    })),
  });
  const events: CalendarEvent[] = useMemo(
    () => eventQueries.flatMap((q) => (q.data as CalendarEvent[] | undefined) ?? []),
    [eventQueries],
  );

  const calendarsById = useMemo(() => {
    const m = new Map<string, Calendar>();
    calendars.forEach((c) => m.set(c._id, c));
    return m;
  }, [calendars]);

  // Droits de l'usager sur chaque agenda, calculés une fois (tableau `shared` entcore).
  const rightsById = useMemo(() => {
    const m = new Map<string, CalendarRights>();
    calendars.forEach((c) => m.set(c._id, calendarRights(c, myUserId, myGroupIds)));
    return m;
  }, [calendars, myUserId, myGroupIds]);

  const rightsOfCalendar = (c: Calendar) =>
    rightsById.get(c._id) ?? calendarRights(c, myUserId, myGroupIds);
  const rightsOfEvent = (e: CalendarEvent) =>
    eventRights(e, calendarsById, rightsById, myUserId, myGroupIds);

  const colorById = useMemo(() => {
    const m = new Map<string, string>();
    calendars.forEach((c) => m.set(c._id, calendarColor(c.color)));
    return m;
  }, [calendars]);
  const colorOf = (e: CalendarEvent) => colorById.get(e.calendar?.[0]) ?? calendarColor();

  /** Agendas dans lesquels l'usager peut écrire — seuls ceux-là acceptent un événement. */
  const writableCalendars = useMemo(
    () => calendars.filter((c) => !c.isExternal && rightsById.get(c._id)?.contrib),
    [calendars, rightsById],
  );
  const notExternal = useMemo(() => calendars.filter((c) => !c.isExternal), [calendars]);
  // Les agendas typés ont leur propre section (parité avec la barre latérale AngularJS) ;
  // « Mes agendas » ne garde donc que les agendas personnels dont je suis propriétaire.
  const structureCalendars = useMemo(
    () => notExternal.filter((c) => c.type === 'structure'),
    [notExternal],
  );
  const groupCalendars = useMemo(() => notExternal.filter((c) => c.type === 'group'), [notExternal]);
  const untyped = useMemo(
    () => notExternal.filter((c) => c.type !== 'structure' && c.type !== 'group'),
    [notExternal],
  );
  const myCalendars = useMemo(
    () => untyped.filter((c) => !myUserId || c.owner?.userId === myUserId),
    [untyped, myUserId],
  );
  const sharedCalendars = useMemo(
    () => untyped.filter((c) => myUserId && c.owner?.userId !== myUserId),
    [untyped, myUserId],
  );
  const externalCalendars = useMemo(() => calendars.filter((c) => c.isExternal), [calendars]);

  const [view, setView] = useState<AgendaView>('week');
  const [cursor, setCursor] = useState(() => new Date());

  // Vacances scolaires et jours fériés des établissements de l'usager (zone de chacun), en fond
  // des vues. Masquables depuis la barre latérale ; le choix suit l'usager (préférence).
  const holidaysPreference = useQuery({
    queryKey: ['calendar', 'holidaysPreference'],
    queryFn: api.getHolidaysPreference,
    staleTime: Infinity,
  });
  const showHolidays = holidaysPreference.data ?? true;
  const holidaysRange = useMemo(() => holidaysWindow(cursor, view), [cursor, view]);
  const holidaysQuery = useQuery({
    queryKey: ['calendar', 'holidays', holidaysRange.start, holidaysRange.end],
    queryFn: () => api.getSchoolHolidays(holidaysRange.start, holidaysRange.end),
    enabled: showHolidays,
    staleTime: 10 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
  const holidays = useMemo(() => (showHolidays ? holidaysQuery.data ?? [] : []), [showHolidays, holidaysQuery.data]);
  const toggleHolidays = () => {
    qc.setQueryData(['calendar', 'holidaysPreference'], !showHolidays);
    void api.saveHolidaysPreference(!showHolidays);
  };

  const [eventDialog, setEventDialog] = useState<EventDialogState>(null);
  const [eventDetails, setEventDetails] = useState<CalendarEvent | null>(null);
  const [calendarDialog, setCalendarDialog] = useState<CalendarDialogState>(null);
  const [shareDialog, setShareDialog] = useState<ShareDialogState>(null);
  const [portalPublishDialog, setPortalPublishDialog] = useState<Calendar | null>(null);
  const [icsImportDialog, setIcsImportDialog] = useState<Calendar | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [scopePrompt, setScopePrompt] = useState<ScopePromptState>(null);
  const [eventToDelete, setEventToDelete] = useState<CalendarEvent | null>(null);
  // Suppression groupée depuis la vue Liste (plusieurs événements cochés).
  const [bulkDelete, setBulkDelete] = useState<CalendarEvent[] | null>(null);

  // Ajout d'un agenda externe (flux ICS, URL sur liste blanche des plateformes).
  const [addingExternal, setAddingExternal] = useState(false);
  const [externalTitle, setExternalTitle] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalSource, setExternalSource] = useState<ExternalSource>('url');
  const [externalColor, setExternalColor] = useState(EXTERNAL_CALENDAR_COLOR);
  const externalMut = useMutation({
    mutationFn: () =>
      api.addExternalCalendar(
        buildExternalPayload({ title: externalTitle, color: externalColor, source: externalSource, url: externalUrl }),
      ),
    onSuccess: () => {
      setAddingExternal(false);
      setExternalTitle('');
      setExternalUrl('');
      setExternalSource('url');
      setExternalColor(EXTERNAL_CALENDAR_COLOR);
      qc.invalidateQueries({ queryKey: ['calendar'] });
    },
  });

  // Resynchronisation d'un agenda externe : suivi des agendas en cours et dernier message.
  const [syncingIds, setSyncingIds] = useState<Set<string>>(new Set());
  const [syncMessage, setSyncMessage] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);
  const syncExternal = async (calendar: Calendar) => {
    setSyncMessage(null);
    setSyncingIds((prev) => new Set(prev).add(calendar._id));
    const outcome = await runExternalSync({
      sync: () => api.syncExternalCalendar(calendar._id),
      isSyncing: () => api.isExternalSyncing(calendar._id),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    setSyncingIds((prev) => {
      const next = new Set(prev);
      next.delete(calendar._id);
      return next;
    });
    if (outcome.kind === 'updated') {
      setSyncMessage({
        kind: 'success',
        text: t('calendar.external.updated', {
          defaultValue: "L'agenda [[title]] a été mis à jour.",
          title: calendar.title,
        }),
      });
      qc.invalidateQueries({ queryKey: ['calendar'] });
    } else if (outcome.kind === 'already') {
      setSyncMessage({
        kind: 'info',
        text: outcome.retryAfter
          ? t('calendar.external.already.retry', {
              defaultValue: "L'agenda [[title]] a déjà été mis à jour. Il est possible de le mettre à jour toutes les [[duration]].",
              title: calendar.title,
              duration: formatDuration(outcome.retryAfter),
            })
          : t('calendar.external.already', {
              defaultValue: "L'agenda [[title]] a déjà été mis à jour.",
              title: calendar.title,
            }),
      });
    } else {
      setSyncMessage({
        kind: 'error',
        text: t('calendar.external.sync.failed', {
          defaultValue: "Erreur lors de la mise à jour des événements de l'agenda [[title]].",
          title: calendar.title,
        }),
      });
    }
  };

  const deleteCalMut = useMutation({
    mutationFn: (id: string) => api.deleteCalendar(id),
    onSuccess: () => {
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
  const deleteEventMut = useMutation({
    mutationFn: async ({
      event,
      scope,
      deleteBookings,
    }: {
      event: CalendarEvent;
      scope: RecurrenceScope;
      deleteBookings: boolean;
    }) => {
      const targets = scope === 'all' ? seriesOf(event) : [event];
      for (const target of targets) {
        await api.deleteEvent(target.calendar[0], target._id, { deleteBookings });
      }
    },
    onSuccess: () => {
      setEventToDelete(null);
      qc.invalidateQueries({ queryKey: ['calendar', 'events'] });
    },
    // L'événement est supprimé même si ses réservations ne l'ont pas été : on rafraîchit
    // dans tous les cas et on laisse le message d'erreur à l'écran.
    onError: () => qc.invalidateQueries({ queryKey: ['calendar', 'events'] }),
  });

  const bulkDeleteMut = useMutation({
    mutationFn: async (targets: CalendarEvent[]) => {
      for (const target of targets) await api.deleteEvent(target.calendar[0], target._id);
    },
    onSettled: () => {
      setBulkDelete(null);
      qc.invalidateQueries({ queryKey: ['calendar', 'events'] });
    },
  });

  /** Libellé de l'agenda d'un événement (colonne « Agenda » de la vue Liste). */
  const calendarTitleOf = useCallback(
    (e: CalendarEvent) => e.calendar.map((id) => calendarsById.get(id)?.title ?? '').filter(Boolean).join(', '),
    [calendarsById],
  );

  /** Toutes les occurrences d'une série, retrouvées par `parentId` parmi les événements chargés. */
  const seriesOf = (event: CalendarEvent): CalendarEvent[] =>
    event.parentId ? events.filter((e) => e.parentId === event.parentId) : [event];

  /** Un événement récurrent demande toujours à l'usager sur quoi porte l'action. */
  const isSeries = (event: CalendarEvent) => !!event.isRecurrent && !!event.parentId;

  const openShare = (kind: 'calendar' | 'event', id: string, name: string) =>
    setShareDialog({
      resourceId: id,
      resourceName: name,
      kind,
      title:
        kind === 'calendar'
          ? t('calendar.share.title', { defaultValue: "Partager l'agenda" })
          : t('calendar.event.share.title', { defaultValue: "Partager l'événement" }),
    });

  /**
   * Télécharge le flux iCalendar d'un agenda. La route est authentifiée par cookie de session :
   * une navigation suffit, le navigateur gère l'enregistrement du fichier.
   */
  const exportIcs = (calendar: Calendar) => {
    window.location.assign(api.icalExportUrl(calendar._id));
  };

  /** Ouvre le formulaire si l'usager peut modifier, la fiche en lecture seule sinon. */
  const openEvent = (event: CalendarEvent) => {
    if (!rightsOfEvent(event).edit) {
      setEventDetails(event);
      return;
    }
    if (isSeries(event)) setScopePrompt({ event });
    else setEventDialog({ event });
  };

  const viewProps = {
    cursor,
    events,
    holidays,
    colorOf,
    rightsOf: rightsOfEvent,
    onOpen: openEvent,
    // « +N autre(s) » d'une cellule : on ouvre ce jour-là en vue Jour (ex. 12 oct. surchargé).
    // Clic sur un créneau libre de la grille horaire : nouvel événement d'une heure à cette heure.
    onCreateAt: (start: Date) => {
      const target = writableCalendars.find((c) => isVisible(c._id)) ?? writableCalendars[0];
      if (target) setEventDialog({ defaultCalendarId: target._id, defaultStart: start });
    },
    onShowDay: (day: Date) => {
      setCursor(day);
      setView('day');
    },
    onShare: (event: CalendarEvent) => openShare('event', event._id, event.title),
    onDelete: (event: CalendarEvent) => {
      // Repart d'un état propre : sans cela, l'échec d'une suppression précédente afficherait
      // son message d'erreur dès l'ouverture de la fenêtre suivante.
      deleteEventMut.reset();
      setEventToDelete(event);
    },
  };

  const confirmTexts = () => {
    if (!confirm) return null;
    return {
      title:
        confirm.kind === 'external'
          ? t('calendar.external.delete.title', { defaultValue: "Supprimer l'agenda externe" })
          : t('calendar.delete.title', { defaultValue: "Supprimer l'agenda" }),
      text:
        confirm.kind === 'external'
          ? t('calendar.external.confirm.delete', { defaultValue: 'Supprimer cet agenda externe ?' })
          : t('calendar.confirm.delete', {
              defaultValue: 'Supprimer cet agenda et tous ses événements ?',
            }),
      isLoading: deleteCalMut.isPending,
      onConfirm: () => deleteCalMut.mutate(confirm.calendar._id),
    };
  };
  const confirmProps = confirmTexts();

  return (
    <>
      <AppHeader
        render={() => (
          <div className="d-flex align-items-center gap-8">
            {availabilityStructures.length > 0 && (
              <Button
                type="button"
                color="tertiary"
                variant="outline"
                onClick={() => setAvailabilityOpen(true)}
              >
                {t('calendar.availability.menu', { defaultValue: 'Disponibilité' })}
              </Button>
            )}
            <Button
              type="button"
              color="primary"
              variant="filled"
              leftIcon={<IconPlus />}
              disabled={writableCalendars.length === 0}
              onClick={() =>
                setEventDialog({
                  defaultCalendarId:
                    writableCalendars.find((c) => isVisible(c._id))?._id ?? writableCalendars[0]?._id,
                })
              }
            >
              {t('calendar.event.new', { defaultValue: 'Nouvel événement' })}
            </Button>
          </div>
        )}
      >
        {currentApp && <Breadcrumb app={currentApp} />}
      </AppHeader>

      <div className="d-flex flex-fill flex-column flex-lg-row">
        <CalendarSidebar
          myCalendars={myCalendars}
          structureCalendars={structureCalendars}
          groupCalendars={groupCalendars}
          sharedCalendars={sharedCalendars}
          externalCalendars={externalCalendars}
          onSyncExternal={syncExternal}
          syncingIds={syncingIds}
          syncMessage={syncMessage}
          canSyncExternal={canSyncExternal}
          isLoading={calendarsQuery.isLoading}
          isVisible={isVisible}
          onToggle={toggle}
          onCreate={() => setCalendarDialog({ mode: 'new' })}
          onEdit={(calendar) => setCalendarDialog({ mode: 'edit', calendar })}
          onShare={(calendar) => openShare('calendar', calendar._id, calendar.title)}
          onDelete={(calendar) =>
            setConfirm({ kind: calendar.isExternal ? 'external' : 'calendar', calendar })
          }
          onPortalPublish={setPortalPublishDialog}
          onImportIcs={setIcsImportDialog}
          onExportIcs={exportIcs}
          rightsOf={rightsOfCalendar}
          canCreateCalendar={canCreateCalendar}
          myOwnerId={myUserId}
          holidaysToggle={{
            show: showHolidays,
            available: (holidaysQuery.data?.length ?? 0) > 0 || !showHolidays,
            onToggle: toggleHolidays,
          }}
          externalForm={{
            isOpen: addingExternal,
            title: externalTitle,
            url: externalUrl,
            isPending: externalMut.isPending,
            isError: externalMut.isError,
            canAdd: canAddExternal,
            color: externalColor,
            source: externalSource,
            zimbraAvailable: isZimbraEnabled(),
            onSourceChange: setExternalSource,
            onColorChange: setExternalColor,
            onOpenChange: setAddingExternal,
            onTitleChange: setExternalTitle,
            onUrlChange: setExternalUrl,
            onSubmit: () => externalMut.mutate(),
          }}
        />

        <div className="agenda-print-area flex-fill py-16 ps-lg-16 d-flex flex-column overflow-hidden">
          <AgendaToolbar
            view={view}
            periodLabel={periodLabel(cursor, view)}
            onViewChange={setView}
            onShift={(direction) => setCursor(shiftCursor(cursor, view, direction))}
            onToday={() => setCursor(new Date())}
            onPrint={() => window.print()}
          />

          {deepLinkMissing && (
            <p className="alert alert-warning" role="alert" data-calendar-notfound>
              {t('calendar.notfound', { defaultValue: "Cet agenda est introuvable ou vous n'y avez plus accès." })}
            </p>
          )}

          {view === 'day' && <DayView {...viewProps} />}
          {view === 'week' && <WeekView {...viewProps} />}
          {view === 'fortnight' && <FortnightView {...viewProps} />}
          {view === 'month' && <MonthView {...viewProps} />}
          {view === 'list' && <ListView {...viewProps} calendarTitleOf={calendarTitleOf} onDeleteMany={setBulkDelete} />}
        </div>
      </div>

      <Suspense fallback={null}>
      {eventDialog && (
        <EventDialog
          calendars={writableCalendars}
          event={eventDialog.event}
          defaultCalendarId={eventDialog.defaultCalendarId}
          defaultStart={eventDialog.defaultStart}
          scope={eventDialog.scope}
          structureId={myStructureId}
          onClose={() => setEventDialog(null)}
        />
      )}
      {eventDetails && (
        <EventDetails
          event={eventDetails}
          calendars={calendars}
          onClose={() => setEventDetails(null)}
        />
      )}
      </Suspense>
      {calendarDialog && (
        <CalendarDialog
          calendar={calendarDialog.mode === 'edit' ? calendarDialog.calendar : undefined}
          allowedTypes={allowedCalendarTypes}
          structureId={myStructureId}
          onCreated={(created) => {
            reveal(created._id);
            if (created.type === 'structure' || created.type === 'group') {
              openShare('calendar', created._id, created.title);
            }
          }}
          onClose={() => setCalendarDialog(null)}
        />
      )}
      {shareDialog && (
        <ShareDialog
          resourceId={shareDialog.resourceId}
          resourceName={shareDialog.resourceName}
          title={shareDialog.title}
          getShare={shareDialog.kind === 'calendar' ? api.getCalendarShare : api.getEventShare}
          shareBatch={shareDialog.kind === 'calendar' ? api.shareCalendarBatch : api.shareEventBatch}
          showBookingRights={shareDialog.kind === 'calendar'}
          onClose={() => setShareDialog(null)}
        />
      )}
      {icsImportDialog && (
        <IcsImportDialog calendar={icsImportDialog} onClose={() => setIcsImportDialog(null)} />
      )}
      {availabilityOpen && (
        <AvailabilityDialog
          structures={availabilityStructures}
          defaultStructureId={myStructureId}
          onClose={() => setAvailabilityOpen(false)}
        />
      )}
      {portalPublishDialog && (
        <PortalPublishDialog
          calendar={portalPublishDialog}
          onClose={() => setPortalPublishDialog(null)}
        />
      )}
      {scopePrompt && (
        <RecurrenceScopeModal
          title={t('calendar.edit.recurrent.event', {
            defaultValue: 'Modifier un évènement récurrent',
          })}
          question={t('calendar.event.recurrence.edition', {
            defaultValue: 'Vous souhaitez modifier',
          })}
          confirmLabel={t('calendar.utils.edit', { defaultValue: 'Modifier' })}
          onConfirm={(scope) => {
            setEventDialog({ event: scopePrompt.event, scope });
            setScopePrompt(null);
          }}
          onCancel={() => setScopePrompt(null)}
        />
      )}
      {eventToDelete && (
        <DeleteEventModal
          event={eventToDelete}
          series={seriesOf(eventToDelete)}
          isRecurrent={isSeries(eventToDelete)}
          isLoading={deleteEventMut.isPending}
          error={
            deleteEventMut.isError
              ? t('calendar.rbs.sniplet.error.booking.deletion', {
                  defaultValue:
                    "Une erreur est survenue : toutes les réservations de ressources de l'évènement n'ont pas pu être supprimées.",
                })
              : undefined
          }
          onConfirm={({ scope, deleteBookings }) =>
            deleteEventMut.mutate({ event: eventToDelete, scope, deleteBookings })
          }
          onCancel={() => {
            deleteEventMut.reset();
            setEventToDelete(null);
          }}
        />
      )}
      {bulkDelete && bulkDelete.length > 0 && (
        <ConfirmModal
          title={t('calendar.delete.events.title', { defaultValue: 'Supprimer les événements' })}
          text={t('calendar.delete.events.confirm', {
            defaultValue: 'Supprimer les [[count]] événements sélectionnés ?',
            count: bulkDelete.length,
          })}
          isLoading={bulkDeleteMut.isPending}
          onConfirm={() => bulkDeleteMut.mutate(bulkDelete)}
          onCancel={() => setBulkDelete(null)}
        />
      )}
      {confirmProps && (
        <ConfirmModal
          title={confirmProps.title}
          text={confirmProps.text}
          isLoading={confirmProps.isLoading}
          onConfirm={confirmProps.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}

export default Agenda;
