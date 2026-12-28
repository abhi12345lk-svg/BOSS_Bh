import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarPlus, Lock, Pencil, Trash2 } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import ScheduleEventForm from '../components/ScheduleEventForm';
import ScheduleEventModal from '../components/ScheduleEventModal';
import ScheduleMonthCalendar from '../components/ScheduleMonthCalendar';
import { useAuth } from '../context/AuthContext';
import {
  daysInMonthKey,
  formatISTDate,
  formatISTTime,
  getIstMinutesFromMidnight,
  monthKeyFromDateKey,
  toISTDateKey,
} from '../utils/dateUtils';
import { userIdOf } from '../utils/taskUi';

const DEFAULT_START = 8 * 60;
const DEFAULT_END = 20 * 60;
const HOUR_HEIGHT = 44;

const typeClass = (eventType) =>
  ({
    TASK: 'border-l-slate-500 bg-slate-50',
    MEETING: 'border-l-blue-600 bg-blue-50',
    CALL: 'border-l-violet-600 bg-violet-50',
    FOLLOW_UP: 'border-l-amber-600 bg-amber-50',
    PERSONAL: 'border-l-emerald-600 bg-emerald-50',
  }[eventType] || 'border-l-slate-500 bg-slate-50');

const typeLabel = (eventType) =>
  ({
    TASK: 'Task',
    MEETING: 'Meeting',
    CALL: 'Call',
    FOLLOW_UP: 'Follow up',
    PERSONAL: 'Personal',
  }[eventType] || eventType);

const isValidDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

const layoutOverlaps = (items) => {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const columns = [];
  const placed = sorted.map((item) => {
    let col = columns.findIndex((endMin) => endMin <= item.startMin);
    if (col === -1) {
      col = columns.length;
      columns.push(item.endMin);
    } else {
      columns[col] = item.endMin;
    }
    return { ...item, col };
  });
  const totalCols = Math.max(columns.length, 1);
  return placed.map((item) => ({ ...item, totalCols }));
};

const SchedulePage = () => {
  const { user, isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayKey = toISTDateKey();
  const paramDate = searchParams.get('date');
  const paramView = searchParams.get('view');

  const initialDate = isValidDateKey(paramDate) ? paramDate : todayKey;
  const initialView = paramView === 'other' ? 'other' : 'own';

  const [date, setDate] = useState(initialDate);
  const [monthKey, setMonthKey] = useState(monthKeyFromDateKey(initialDate));
  const [view, setView] = useState(initialView);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [events, setEvents] = useState([]);
  const [busyDates, setBusyDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [desktopFormOpen, setDesktopFormOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState(null);

  const canAddOwn = view === 'own';
  const otherRoleLabel = isBoss ? 'Business Head' : 'Admin';

  const syncUrl = (nextDate, nextView) => {
    const params = {};
    if (nextDate && nextDate !== todayKey) params.date = nextDate;
    if (nextView === 'other') params.view = 'other';
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    if (isValidDateKey(paramDate) && paramDate !== date) {
      setDate(paramDate);
      setMonthKey(monthKeyFromDateKey(paramDate));
      setSelectedEventId(null);
    }
    const nextView = paramView === 'other' ? 'other' : 'own';
    if (nextView !== view) {
      setView(nextView);
      setSelectedEventId(null);
      setDesktopFormOpen(false);
      setEditing(null);
    }
  }, [paramDate, paramView]);

  const loadMonthMarkers = async () => {
    try {
      const { data } = await api.get('/schedule', { params: { month: monthKey, view } });
      setBusyDates(data.busyDates || []);
    } catch {
      setBusyDates([]);
    }
  };

  const loadDayEvents = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get('/schedule', { params: { date, view } });
      const loaded = data.events || [];
      setEvents(loaded);
      setSelectedEventId((current) =>
        current && loaded.some((item) => item._id === current)
          ? current
          : loaded[0]?._id || null
      );
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load schedule');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const refreshAll = async ({ silent = false } = {}) => {
    await Promise.all([loadMonthMarkers(), loadDayEvents({ silent })]);
  };

  useEffect(() => {
    loadMonthMarkers();
  }, [monthKey, view]);

  useEffect(() => {
    loadDayEvents();
  }, [date, view]);

  useLiveSync(() => {
    refreshAll({ silent: true });
  });

  const canManage = (event) => {
    if (userIdOf(event.userId) === userIdOf(user)) return true;
    return isBoss && !event.isPrivate;
  };

  const canTogglePrivateForForm = !editing || userIdOf(editing.userId) === userIdOf(user);

  const filteredEvents = useMemo(
    () => (typeFilter === 'ALL' ? events : events.filter((event) => event.eventType === typeFilter)),
    [events, typeFilter]
  );

  const handleDelete = async (event) => {
    if (!window.confirm(`Delete "${event.title}"?`)) return;
    try {
      await api.delete(`/schedule/${event._id}`);
      toast.success('Schedule item deleted');
      setSelectedEventId(null);
      emitSync();
      await refreshAll({ silent: true });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete schedule item');
    }
  };

  const openCreate = () => {
    setEditing(null);
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setDesktopFormOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  const openEdit = (event) => {
    setEditing(event);
    setSelectedEventId(event._id);
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setDesktopFormOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  const closeDesktopForm = () => {
    setDesktopFormOpen(false);
    setEditing(null);
  };

  const handleSelectDate = (nextDate) => {
    setDate(nextDate);
    setMonthKey(monthKeyFromDateKey(nextDate));
    setSelectedEventId(null);
    setDesktopFormOpen(false);
    setEditing(null);
    syncUrl(nextDate, view);
  };

  const handleMonthChange = (nextMonth) => {
    setMonthKey(nextMonth);
    const currentDay = Number(date.slice(8, 10));
    const maxDay = daysInMonthKey(nextMonth);
    const safeDay = Math.min(currentDay, maxDay);
    const nextDate = `${nextMonth}-${String(safeDay).padStart(2, '0')}`;
    setDate(nextDate);
    setSelectedEventId(null);
    setDesktopFormOpen(false);
    setEditing(null);
    syncUrl(nextDate, view);
  };

  const handleViewChange = (nextView) => {
    setView(nextView);
    setTypeFilter('ALL');
    setSelectedEventId(null);
    setDesktopFormOpen(false);
    setEditing(null);
    syncUrl(date, nextView);
  };

  const formatHourLabel = (minutesFromMidnight) => {
    const hour = Math.floor(minutesFromMidnight / 60);
    const suffix = hour >= 12 && hour < 24 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12} ${suffix}`;
  };

  const { timelineStart, timelineEnd, timelineHours, positionedEvents, timelineHeight } = useMemo(() => {
    let startBound = DEFAULT_START;
    let endBound = DEFAULT_END;

    const raw = filteredEvents.map((event) => {
      const startMin = getIstMinutesFromMidnight(event.startAt);
      const endMinRaw = getIstMinutesFromMidnight(event.endAt);
      const endMin = endMinRaw > startMin ? endMinRaw : Math.min(startMin + 30, 24 * 60);
      const eventStartDate = toISTDateKey(event.startAt);
      const eventEndDate = toISTDateKey(event.endAt);
      const effectiveStart = eventStartDate < date ? 0 : startMin;
      const effectiveEnd = eventEndDate > date ? 24 * 60 : Math.max(endMin, effectiveStart + 30);

      startBound = Math.min(startBound, Math.floor(effectiveStart / 60) * 60);
      endBound = Math.max(endBound, Math.ceil(effectiveEnd / 60) * 60);

      return { event, startMin: effectiveStart, endMin: effectiveEnd };
    });

    startBound = Math.max(0, startBound);
    endBound = Math.min(24 * 60, Math.max(startBound + 60, endBound));

    const hours = [];
    for (let minute = startBound; minute <= endBound; minute += 60) {
      hours.push(minute);
    }

    const laidOut = layoutOverlaps(raw).map((item) => {
      const top = ((item.startMin - startBound) / 60) * HOUR_HEIGHT;
      const height = Math.max(((item.endMin - item.startMin) / 60) * HOUR_HEIGHT, 28);
      return {
        event: item.event,
        top,
        height,
        col: item.col,
        totalCols: item.totalCols,
      };
    });

    return {
      timelineStart: startBound,
      timelineEnd: endBound,
      timelineHours: hours,
      positionedEvents: laidOut,
      timelineHeight: ((endBound - startBound) / 60) * HOUR_HEIGHT,
    };
  }, [filteredEvents, date]);

  const showFormOnDesktop = desktopFormOpen && (canAddOwn || Boolean(editing));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Schedule</h1>
          <p className="mt-0.5 hidden max-w-md text-xs text-slate-500 sm:block">
            IST calendar · {isBoss ? 'Admin' : 'Business Head'} · shared = non-private {otherRoleLabel} items
          </p>
        </div>
        {canAddOwn && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 sm:text-sm"
          >
            <CalendarPlus size={15} />
            Add item
          </button>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
        <section className="page-card p-4 lg:sticky lg:top-4 lg:self-start">
          <div className="mb-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleViewChange('own')}
              className={`rounded-md border px-2 py-1 text-xs ${
                view === 'own' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700'
              }`}
            >
              My calendar
            </button>
            <button
              type="button"
              onClick={() => handleViewChange('other')}
              className={`rounded-md border px-2 py-1 text-xs ${
                view === 'other' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700'
              }`}
            >
              {otherRoleLabel} shared
            </button>
          </div>

          <ScheduleMonthCalendar
            monthKey={monthKey}
            selectedDate={date}
            busyDates={busyDates}
            onMonthChange={handleMonthChange}
            onSelectDate={handleSelectDate}
          />

          <p className="mt-2 text-[10px] leading-snug text-slate-500">
            <span className="font-medium text-slate-700">{busyDates.length}</span> busy day(s) · blue dot = has events
          </p>
        </section>

        <section className="space-y-3 min-w-0">
          {showFormOnDesktop ? (
            <div className="page-card hidden p-4 lg:block">
              <PanelHeader
                title={editing ? 'Edit schedule item' : 'New schedule item'}
                subtitle={`${formatISTDate(date)} · IST`}
                onClose={closeDesktopForm}
              />
              <div className="mt-4">
                <ScheduleEventForm
                  event={editing}
                  defaultDate={date}
                  canTogglePrivate={canTogglePrivateForForm}
                  onSaved={async () => {
                    closeDesktopForm();
                    emitSync();
                    await refreshAll({ silent: true });
                  }}
                  onCancel={closeDesktopForm}
                />
              </div>
            </div>
          ) : null}

          <div className={`page-card p-3 sm:p-4 ${showFormOnDesktop ? 'lg:hidden' : ''}`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <PanelHeader
                title={formatISTDate(date)}
                subtitle={
                  view === 'own'
                    ? `Your day timeline (${formatHourLabel(timelineStart)} – ${formatHourLabel(timelineEnd)} IST)`
                    : `${otherRoleLabel} shared items · ${isBoss ? 'you can edit or delete shared items' : 'read-only'}`
                }
              />
              <select
                aria-label="Filter by event type"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="ALL">All types</option>
                <option value="MEETING">Meetings</option>
                <option value="CALL">Calls</option>
                <option value="FOLLOW_UP">Follow ups</option>
                <option value="TASK">Tasks</option>
                <option value="PERSONAL">Personal</option>
              </select>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Loading day agenda…</p>
            ) : filteredEvents.length === 0 ? (
              <EmptyDayState
                canManage={canAddOwn}
                hasTypeFilter={typeFilter !== 'ALL'}
                onClearFilter={() => setTypeFilter('ALL')}
                onAdd={openCreate}
              />
            ) : (
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,290px)]">
                <div className="ins-schedule-timeline-wrap overflow-auto">
                  <div className="ins-schedule-timeline" style={{ height: timelineHeight + 16 }}>
                    {timelineHours.map((minute) => (
                      <div
                        key={minute}
                        className="ins-schedule-hour-row"
                        style={{ height: HOUR_HEIGHT, top: ((minute - timelineStart) / 60) * HOUR_HEIGHT }}
                      >
                        <span className="ins-schedule-hour-label">{formatHourLabel(minute)}</span>
                        <span className="ins-schedule-hour-line" />
                      </div>
                    ))}
                    {positionedEvents.map(({ event, top, height, col, totalCols }) => {
                      const widthPercent = 100 / totalCols;
                      const leftPercent = col * widthPercent;
                      return (
                        <button
                          key={event._id}
                          type="button"
                          onClick={() => setSelectedEventId(event._id)}
                          className={`ins-schedule-event-block border-l-4 ${typeClass(event.eventType)} ${
                            selectedEventId === event._id ? 'ring-2 ring-slate-900' : ''
                          }`}
                          style={{
                            top,
                            height,
                            left: `calc(${leftPercent}% + 2px)`,
                            width: `calc(${widthPercent}% - 4px)`,
                            right: 'auto',
                          }}
                        >
                          <p className="truncate text-xs font-semibold text-slate-900">{event.title}</p>
                          <p className="truncate text-[11px] text-slate-600">
                            {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredEvents.map((event) => {
                    const isSelected = selectedEventId === event._id;
                    return (
                      <article
                        key={event._id}
                        className={`rounded-lg border p-3 transition ${
                          isSelected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button type="button" className="w-full text-left" onClick={() => setSelectedEventId(event._id)}>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">{event.title}</h3>
                            <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-600">
                              {typeLabel(event.eventType)}
                            </span>
                            {event.isPrivate ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                                <Lock size={11} /> Private
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                            {event.location ? ` · ${event.location}` : ''}
                            {view === 'other' && event.userId?.name ? ` · ${event.userId.name}` : ''}
                          </p>
                          {event.description ? (
                            <p className={`mt-2 text-xs text-slate-600 ${isSelected ? '' : 'line-clamp-2'}`}>
                              {event.description}
                            </p>
                          ) : null}
                        </button>
                        {canManage(event) ? (
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(event)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil size={12} />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(event)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50"
                            >
                              <Trash2 size={12} />
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <ScheduleEventModal
        open={modalOpen}
        event={editing}
        defaultDate={date}
        canTogglePrivate={canTogglePrivateForForm}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={async () => {
          setModalOpen(false);
          setEditing(null);
          emitSync();
          await refreshAll({ silent: true });
        }}
      />
    </div>
  );
};

const PanelHeader = ({ title, subtitle, onClose }) => (
  <div className="flex items-start justify-between gap-3">
    <div>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
    </div>
    {onClose ? (
      <button type="button" onClick={onClose} className="text-sm text-slate-600 underline">
        Back to agenda
      </button>
    ) : null}
  </div>
);

const EmptyDayState = ({ canManage, hasTypeFilter, onClearFilter, onAdd }) => (
  <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-6 text-center">
    <p className="text-sm font-medium text-slate-800">
      {hasTypeFilter ? 'No matching items for this filter' : 'No items on this day'}
    </p>
    <p className="mt-0.5 text-xs text-slate-500">
      {hasTypeFilter
        ? 'Switch back to all types to view the full agenda.'
        : canManage
          ? 'Select another date or add a block.'
          : 'No shared items scheduled for this day.'}
    </p>
    {hasTypeFilter ? (
      <button
        type="button"
        onClick={onClearFilter}
        className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
      >
        Show all types
      </button>
    ) : canManage ? (
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 sm:text-sm"
      >
        Add schedule item
      </button>
    ) : null}
  </div>
);

export default SchedulePage;
