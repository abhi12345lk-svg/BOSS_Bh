import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarPlus, Lock, Pencil, Trash2 } from 'lucide-react';
import api from '../api/axios';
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

const TIMELINE_START = 8 * 60;
const TIMELINE_END = 20 * 60;
const HOUR_HEIGHT = 52;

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

const SchedulePage = () => {
  const { user, isBoss } = useAuth();
  const [date, setDate] = useState(toISTDateKey());
  const [monthKey, setMonthKey] = useState(monthKeyFromDateKey(toISTDateKey()));
  const [view, setView] = useState('own');
  const [events, setEvents] = useState([]);
  const [busyDates, setBusyDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [desktopFormOpen, setDesktopFormOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState(null);

  const canManageOwn = view === 'own';
  const otherRoleLabel = isBoss ? 'Employee' : 'Admin';

  const loadMonthMarkers = async () => {
    try {
      const { data } = await api.get('/schedule', { params: { month: monthKey, view } });
      setBusyDates(data.busyDates || []);
    } catch {
      setBusyDates([]);
    }
  };

  const loadDayEvents = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/schedule', { params: { date, view } });
      setEvents(data.events || []);
      if (!selectedEventId && data.events?.length) {
        setSelectedEventId(data.events[0]._id);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load schedule');
    } finally {
      setLoading(false);
    }
  };

  const refreshAll = async () => {
    await Promise.all([loadMonthMarkers(), loadDayEvents()]);
  };

  useEffect(() => {
    loadMonthMarkers();
  }, [monthKey, view]);

  useEffect(() => {
    loadDayEvents();
  }, [date, view]);

  const canManage = (event) => {
    if (userIdOf(event.userId) === userIdOf(user)) return true;
    return isBoss && !event.isPrivate;
  };

  const handleDelete = async (event) => {
    if (!window.confirm(`Delete "${event.title}"?`)) return;
    try {
      await api.delete(`/schedule/${event._id}`);
      toast.success('Schedule item deleted');
      setSelectedEventId(null);
      await refreshAll();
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
  };

  const handleMonthChange = (nextMonth) => {
    setMonthKey(nextMonth);
    const currentDay = Number(date.slice(8, 10));
    const maxDay = daysInMonthKey(nextMonth);
    const safeDay = Math.min(currentDay, maxDay);
    setDate(`${nextMonth}-${String(safeDay).padStart(2, '0')}`);
  };

  const formatHourLabel = (minutesFromMidnight) => {
    const hour = Math.floor(minutesFromMidnight / 60);
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12} ${suffix}`;
  };

  const timelineHours = useMemo(() => {
    const hours = [];
    for (let minute = TIMELINE_START; minute <= TIMELINE_END; minute += 60) {
      hours.push(minute);
    }
    return hours;
  }, []);

  const positionedEvents = useMemo(
    () =>
      events.map((event) => {
        const startMin = getIstMinutesFromMidnight(event.startAt);
        const endMin = getIstMinutesFromMidnight(event.endAt);
        const clampedStart = Math.max(startMin, TIMELINE_START);
        const clampedEnd = Math.min(Math.max(endMin, clampedStart + 30), TIMELINE_END);
        const top = ((clampedStart - TIMELINE_START) / 60) * HOUR_HEIGHT;
        const height = Math.max(((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT, 28);
        return { event, top, height };
      }),
    [events]
  );

  const selectedEvent = events.find((item) => item._id === selectedEventId) || null;
  const timelineHeight = ((TIMELINE_END - TIMELINE_START) / 60) * HOUR_HEIGHT;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Schedule</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Calendar and day agenda for {isBoss ? 'Admin' : 'Employee'} — add meetings, calls, and personal blocks in
            IST. Shared view shows only non-private items from {otherRoleLabel}.
          </p>
        </div>
        {canManageOwn && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            <CalendarPlus size={16} />
            Add item
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className="page-card p-4 lg:sticky lg:top-4">
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setView('own')}
              className={`rounded-lg border px-3 py-1.5 text-sm ${
                view === 'own' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700'
              }`}
            >
              My calendar
            </button>
            <button
              type="button"
              onClick={() => setView('other')}
              className={`rounded-lg border px-3 py-1.5 text-sm ${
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

          <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
            <p>
              <span className="font-medium text-slate-800">{busyDates.length}</span> day(s) with items this month.
            </p>
            <p className="mt-1">Dots mark days with events. Select a day to edit on the right panel.</p>
          </div>
        </section>

        <section className="space-y-4">
          {desktopFormOpen && canManageOwn ? (
            <div className="page-card hidden p-5 lg:block">
              <PanelHeader
                title={editing ? 'Edit schedule item' : 'New schedule item'}
                subtitle={`${formatISTDate(date)} · IST`}
                onClose={closeDesktopForm}
              />
              <div className="mt-4">
                <ScheduleEventForm
                  event={editing}
                  defaultDate={date}
                  onSaved={async () => {
                    closeDesktopForm();
                    await refreshAll();
                  }}
                  onCancel={closeDesktopForm}
                />
              </div>
            </div>
          ) : null}

          <div className={`page-card p-4 ${desktopFormOpen ? 'lg:hidden' : ''}`}>
            <PanelHeader
              title={formatISTDate(date)}
              subtitle={
                view === 'own'
                  ? 'Your day timeline (8:00 AM – 8:00 PM IST)'
                  : `${otherRoleLabel} shared items · read-only unless you manage them`
              }
            />

            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Loading day agenda…</p>
            ) : events.length === 0 ? (
              <EmptyDayState canManage={canManageOwn} onAdd={openCreate} />
            ) : (
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
                <div className="ins-schedule-timeline-wrap overflow-auto">
                  <div className="ins-schedule-timeline" style={{ height: timelineHeight }}>
                    {timelineHours.map((minute) => (
                      <div
                        key={minute}
                        className="ins-schedule-hour-row"
                        style={{ height: HOUR_HEIGHT, top: ((minute - TIMELINE_START) / 60) * HOUR_HEIGHT }}
                      >
                        <span className="ins-schedule-hour-label">{formatHourLabel(minute)}</span>
                        <span className="ins-schedule-hour-line" />
                      </div>
                    ))}
                    {positionedEvents.map(({ event, top, height }) => (
                      <button
                        key={event._id}
                        type="button"
                        onClick={() => setSelectedEventId(event._id)}
                        className={`ins-schedule-event-block border-l-4 ${typeClass(event.eventType)} ${
                          selectedEventId === event._id ? 'ring-2 ring-slate-900' : ''
                        }`}
                        style={{ top, height }}
                      >
                        <p className="truncate text-xs font-semibold text-slate-900">{event.title}</p>
                        <p className="truncate text-[11px] text-slate-600">
                          {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {events.map((event) => (
                    <article
                      key={event._id}
                      className={`rounded-lg border p-3 transition ${
                        selectedEventId === event._id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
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
                        </p>
                        {event.description ? (
                          <p className="mt-2 line-clamp-2 text-xs text-slate-600">{event.description}</p>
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
                  ))}
                </div>
              </div>
            )}
          </div>

          {selectedEvent && !desktopFormOpen ? (
            <MobileDetailCard
              event={selectedEvent}
              canManage={canManage(selectedEvent)}
              onEdit={() => openEdit(selectedEvent)}
              onDelete={() => handleDelete(selectedEvent)}
            />
          ) : null}
        </section>
      </div>

      <ScheduleEventModal
        open={modalOpen}
        event={editing}
        defaultDate={date}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={async () => {
          setModalOpen(false);
          setEditing(null);
          await refreshAll();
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

const EmptyDayState = ({ canManage, onAdd }) => (
  <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
    <p className="text-sm font-medium text-slate-800">No items on this day</p>
    <p className="mt-1 text-xs text-slate-500">Pick another date or add a meeting, call, or task block.</p>
    {canManage ? (
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Add schedule item
      </button>
    ) : null}
  </div>
);

const MobileDetailCard = ({ event, canManage, onEdit, onDelete }) => (
  <div className="page-card p-4 lg:hidden">
    <h3 className="text-sm font-semibold text-slate-900">{event.title}</h3>
    <p className="mt-1 text-xs text-slate-500">
      {typeLabel(event.eventType)} · {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
    </p>
    {canManage ? (
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onEdit} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs">
          Edit
        </button>
        <button type="button" onClick={onDelete} className="rounded-md border border-red-200 px-3 py-1.5 text-xs text-red-700">
          Delete
        </button>
      </div>
    ) : null}
  </div>
);

export default SchedulePage;