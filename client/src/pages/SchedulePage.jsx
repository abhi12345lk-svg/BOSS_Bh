import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Bell,
  BellPlus,
  CalendarPlus,
  Lock,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import ScheduleEventModal from '../components/ScheduleEventModal';
import ScheduleMonthCalendar from '../components/ScheduleMonthCalendar';
import { useAuth } from '../context/AuthContext';
import {
  daysInMonthKey,
  formatISTDate,
  formatISTDateTime,
  formatISTTime,
  getIstMinutesFromMidnight,
  isoToIstLocal,
  monthKeyFromDateKey,
  toISTDateKey,
} from '../utils/dateUtils';
import { displayStatusClass, displayTaskStatus, priorityClass, userIdOf } from '../utils/taskUi';

const DEFAULT_START = 8 * 60;
const DEFAULT_END = 20 * 60;
const HOUR_HEIGHT = 44;

const typeClass = (eventType) =>
  ({
    TASK: 'border-l-slate-500 bg-slate-50 dark:border-l-slate-400 dark:bg-slate-800/80',
    MEETING: 'border-l-blue-600 bg-blue-50 dark:border-l-blue-400 dark:bg-blue-950/55',
    CALL: 'border-l-violet-600 bg-violet-50 dark:border-l-violet-400 dark:bg-violet-950/55',
    FOLLOW_UP: 'border-l-amber-600 bg-amber-50 dark:border-l-amber-400 dark:bg-amber-950/55',
    PERSONAL: 'border-l-emerald-600 bg-emerald-50 dark:border-l-emerald-400 dark:bg-emerald-950/55',
  }[eventType] || 'border-l-slate-500 bg-slate-50 dark:border-l-slate-400 dark:bg-slate-800/80');

const typeBadgeClass = (eventType) =>
  ({
    TASK: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    MEETING: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
    CALL: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-300',
    FOLLOW_UP: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
    PERSONAL: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  }[eventType] || 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');

const typeLabel = (eventType) =>
  ({
    TASK: 'Task',
    MEETING: 'Meeting',
    CALL: 'Call',
    FOLLOW_UP: 'Follow up',
    PERSONAL: 'Personal',
  }[eventType] || eventType);

const isValidDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

const buildTaskPrefill = (task, fallbackDate) => {
  const anchorRaw = task?.startAt || task?.dueAt;
  const anchorDateKey = anchorRaw ? toISTDateKey(anchorRaw) : fallbackDate;
  const targetDateKey = isValidDateKey(anchorDateKey) ? anchorDateKey : fallbackDate;

  let startAt = '';
  let endAt = '';

  if (task?.startAt && task?.dueAt && new Date(task.dueAt) > new Date(task.startAt)) {
    startAt = isoToIstLocal(task.startAt);
    endAt = isoToIstLocal(task.dueAt);
  } else if (task?.dueAt) {
    const dueMs = new Date(task.dueAt).getTime();
    const startMs = dueMs - 60 * 60 * 1000;
    startAt = isoToIstLocal(new Date(startMs).toISOString());
    endAt = isoToIstLocal(task.dueAt);
  } else if (task?.startAt) {
    const startMs = new Date(task.startAt).getTime();
    startAt = isoToIstLocal(task.startAt);
    endAt = isoToIstLocal(new Date(startMs + 60 * 60 * 1000).toISOString());
  }

  return {
    dateKey: targetDateKey,
    prefill: {
      title: task.title,
      description: task.description || '',
      eventType: 'TASK',
      startAt,
      endAt,
    },
  };
};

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
  const paramUserId = searchParams.get('userId') || '';
  const paramTaskId = searchParams.get('taskId');

  const defaultView = isBoss ? 'all' : 'own';
  const resolveInitialView = (raw) => {
    if (isBoss) {
      if (raw === 'own' || raw === 'other' || raw === 'all') return raw;
      return 'all';
    }
    return raw === 'other' ? 'other' : 'own';
  };

  const initialDate = isValidDateKey(paramDate) ? paramDate : todayKey;
  const initialView = resolveInitialView(paramView);

  const [date, setDate] = useState(initialDate);
  const [monthKey, setMonthKey] = useState(monthKeyFromDateKey(initialDate));
  const [view, setView] = useState(initialView);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sharedUserFilter, setSharedUserFilter] = useState(isBoss ? paramUserId : '');
  const [bhUsers, setBhUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [dayTasks, setDayTasks] = useState([]);
  const [tasksVisible, setTasksVisible] = useState(true);
  const [busyDates, setBusyDates] = useState([]);
  const [busyTaskDates, setBusyTaskDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const currentUserId = userIdOf(user);
  const canAddOwn = view === 'own' || (isBoss && view === 'all');
  const otherRoleLabel = isBoss ? 'Employee' : 'Admin';
  const showTasksSection = isBoss || view === 'own' ? tasksVisible : false;

  const syncUrl = (nextDate, nextView, nextUserId = '') => {
    const params = {};
    if (nextDate && nextDate !== todayKey) params.date = nextDate;
    if (nextView && nextView !== defaultView) params.view = nextView;
    if (isBoss && (nextView === 'other' || nextView === 'all') && nextUserId) {
      params.userId = nextUserId;
    }
    setSearchParams(params, { replace: true });
  };

  const loadBhUsers = () => {
    if (!isBoss) return;
    api
      .get('/users')
      .then(({ data }) => {
        setBhUsers((data.users || []).filter((item) => item.role === 'BUSINESS_HEAD'));
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadBhUsers();
  }, [isBoss]);

  useEffect(() => {
    if (isValidDateKey(paramDate) && paramDate !== date) {
      setDate(paramDate);
      setMonthKey(monthKeyFromDateKey(paramDate));
      setSelectedEventId(null);
    }
    const nextView = resolveInitialView(paramView);
    if (nextView !== view) {
      setView(nextView);
      setSelectedEventId(null);
    }
    if (isBoss && paramUserId !== sharedUserFilter) {
      setSharedUserFilter(paramUserId);
    }
  }, [paramDate, paramView, paramUserId, isBoss]);

  useEffect(() => {
    if (!paramTaskId) return;
    api
      .get(`/tasks/${paramTaskId}`)
      .then(({ data }) => {
        const t = data.task;
        if (t) {
          const { dateKey: targetDateKey, prefill: taskPrefill } = buildTaskPrefill(t, date);
          const nextView = isBoss ? 'all' : 'own';
          setView(nextView);
          setDate(targetDateKey);
          setMonthKey(monthKeyFromDateKey(targetDateKey));
          setEditing(null);
          setPrefill(taskPrefill);
          setModalOpen(true);
          syncUrl(targetDateKey, nextView);
        }
      })
      .catch(() => {});
  }, [paramTaskId]);

  const loadMonthMarkers = async () => {
    try {
      const params = { month: monthKey, view };
      if (isBoss && (view === 'other' || view === 'all') && sharedUserFilter) {
        params.userId = sharedUserFilter;
      }
      const { data } = await api.get('/schedule', { params });
      setBusyDates(data.busyDates || []);
      setBusyTaskDates(data.busyTaskDates || []);
    } catch {
      setBusyDates([]);
      setBusyTaskDates([]);
    }
  };

  const loadDayEvents = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = { date, view };
      if (isBoss && (view === 'other' || view === 'all') && sharedUserFilter) {
        params.userId = sharedUserFilter;
      }
      const { data } = await api.get('/schedule', { params });
      const loaded = data.events || [];
      setEvents(loaded);
      setDayTasks(data.tasks || []);
      setTasksVisible(data.tasksVisible !== false);
      setSelectedEventId((current) =>
        current && loaded.some((item) => item._id === current) ? current : loaded[0]?._id || null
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
    if (!silent) setRefreshing(true);
    try {
      await Promise.all([loadMonthMarkers(), loadDayEvents({ silent })]);
    } finally {
      if (!silent) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadMonthMarkers();
  }, [monthKey, view, sharedUserFilter]);

  useEffect(() => {
    loadDayEvents();
  }, [date, view, sharedUserFilter]);

  useLiveSync(() => {
    refreshAll({ silent: true });
    loadBhUsers();
  });

  const canManage = (event) => {
    if (userIdOf(event.userId) === currentUserId) return true;
    return isBoss;
  };

  const myOverlapEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          userIdOf(ev.userId) === currentUserId ||
          (ev.participants || []).some((p) => userIdOf(p) === currentUserId)
      ),
    [events, currentUserId]
  );

  const canTogglePrivateForForm = !editing || userIdOf(editing.userId) === currentUserId;

  const filteredEvents = useMemo(
    () => (typeFilter === 'ALL' ? events : events.filter((event) => event.eventType === typeFilter)),
    [events, typeFilter]
  );

  const confirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      await api.delete(`/schedule/${deleteTarget._id}`);
      toast.success('Schedule item deleted');
      setSelectedEventId(null);
      setDeleteTarget(null);
      emitSync();
      await refreshAll({ silent: true });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete schedule item');
    } finally {
      setDeleting(false);
    }
  };

  const openCreate = (taskPrefill = null) => {
    setEditing(null);
    setPrefill(taskPrefill);
    setModalOpen(true);
  };

  const openCreateForTask = (task) => {
    const { dateKey: targetDateKey, prefill: taskPrefill } = buildTaskPrefill(task, date);
    const nextView = isBoss ? 'all' : 'own';
    setView(nextView);
    setDate(targetDateKey);
    setMonthKey(monthKeyFromDateKey(targetDateKey));
    setEditing(null);
    setPrefill(taskPrefill);
    setModalOpen(true);
    syncUrl(targetDateKey, nextView);
  };

  const openEdit = (event) => {
    setEditing(event);
    setPrefill(null);
    setSelectedEventId(event._id);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setPrefill(null);
  };

  const handleSelectDate = (nextDate) => {
    setDate(nextDate);
    setMonthKey(monthKeyFromDateKey(nextDate));
    setSelectedEventId(null);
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
    syncUrl(nextDate, view);
  };

  const handleViewChange = (nextView) => {
    setView(nextView);
    setTypeFilter('ALL');
    setSharedUserFilter('');
    setSelectedEventId(null);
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
      const eventStartDate = toISTDateKey(event.startAt);
      const eventEndDate = toISTDateKey(event.endAt);
      const effectiveStart = eventStartDate < date ? 0 : startMin;
      const effectiveEnd =
        eventEndDate > date ? 24 * 60 : Math.min(24 * 60, Math.max(endMinRaw, effectiveStart + 30));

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
      const height = Math.max(((item.endMin - item.startMin) / 60) * HOUR_HEIGHT, 30);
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

  const tasksSubtitle =
    view === 'other'
      ? 'Active Employee tasks due or starting on this day.'
      : view === 'all'
        ? 'All active team & personal tasks due or starting on this day.'
        : isBoss
          ? 'Your personal active tasks due or starting on this day.'
          : 'Your active tasks due or starting on this day.';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Schedule</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isBoss
              ? 'IST calendar · Admin · All Employee personal & shared schedules appear here automatically'
              : 'IST calendar · Employee · Your schedule is synced live with Admin (other Employees cannot see it)'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-emerald-600 sm:inline-flex dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Live synced
          </span>
          <button
            type="button"
            onClick={() => refreshAll({ silent: false })}
            disabled={refreshing}
            aria-label="Refresh schedule"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          {canAddOwn ? (
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 sm:text-sm"
            >
              <CalendarPlus size={15} />
              Add item
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start xl:grid-cols-[minmax(0,23.5rem)_minmax(0,1fr)]">
        <section className="page-card p-4 lg:sticky lg:top-4 lg:self-start">
          <div
            className={`mb-3 grid gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/70 ${
              isBoss ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {isBoss ? (
              <button
                type="button"
                onClick={() => handleViewChange('all')}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  view === 'all'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                All
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => handleViewChange('own')}
              className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                view === 'own'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {isBoss ? 'Mine' : 'My calendar'}
            </button>
            <button
              type="button"
              onClick={() => handleViewChange('other')}
              className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                view === 'other'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {isBoss ? 'Employees' : 'Admin shared'}
            </button>
          </div>

          <ScheduleMonthCalendar
            monthKey={monthKey}
            selectedDate={date}
            busyDates={busyDates}
            busyTaskDates={showTasksSection ? busyTaskDates : []}
            onMonthChange={handleMonthChange}
            onSelectDate={handleSelectDate}
          />

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              <strong className="font-medium text-slate-700 dark:text-slate-200">{busyDates.length}</strong> event day(s)
            </span>
            {showTasksSection ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-600" />
                <strong className="font-medium text-slate-700 dark:text-slate-200">{busyTaskDates.length}</strong> task day(s)
              </span>
            ) : null}
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          <div className="page-card p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {formatISTDate(date)}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {view === 'all'
                    ? `All team & personal timeline (${formatHourLabel(timelineStart)} – ${formatHourLabel(timelineEnd)} IST)`
                    : view === 'own'
                      ? `Your day timeline (${formatHourLabel(timelineStart)} – ${formatHourLabel(timelineEnd)} IST)`
                      : isBoss
                        ? 'All Employee items (including personal) · you can view, edit, or delete'
                        : `${otherRoleLabel} shared items · read-only`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isBoss && (view === 'other' || view === 'all') && bhUsers.length > 0 ? (
                  <select
                    aria-label="Filter calendar by person"
                    value={sharedUserFilter}
                    onChange={(event) => setSharedUserFilter(event.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="">{view === 'all' ? 'All people' : 'All Employees'}</option>
                    {view === 'all' && currentUserId ? (
                      <option value={currentUserId}>{user?.name || 'Admin'} (Admin)</option>
                    ) : null}
                    {bhUsers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                <select
                  aria-label="Filter by event type"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="ALL">All types</option>
                  <option value="MEETING">Meetings</option>
                  <option value="CALL">Calls</option>
                  <option value="FOLLOW_UP">Follow ups</option>
                  <option value="TASK">Tasks</option>
                  <option value="PERSONAL">Personal</option>
                </select>
              </div>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading day agenda…</p>
            ) : filteredEvents.length === 0 ? (
              <EmptyDayState
                canManage={canAddOwn}
                hasTypeFilter={typeFilter !== 'ALL'}
                onClearFilter={() => setTypeFilter('ALL')}
                onAdd={() => openCreate()}
              />
            ) : (
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,310px)]">
                <div className="ins-schedule-timeline-wrap overflow-auto">
                  <div className="ins-schedule-timeline pt-2" style={{ height: timelineHeight + 24 }}>
                    {timelineHours.map((minute) => (
                      <div
                        key={minute}
                        className="ins-schedule-hour-row"
                        style={{ height: HOUR_HEIGHT, top: ((minute - timelineStart) / 60) * HOUR_HEIGHT + 8 }}
                      >
                        <span className="ins-schedule-hour-label">{formatHourLabel(minute)}</span>
                        <span className="ins-schedule-hour-line" />
                      </div>
                    ))}
                    {positionedEvents.map(({ event, top, height, col, totalCols }) => {
                      const widthPercent = 100 / totalCols;
                      const leftPercent = col * widthPercent;
                      const isSelected = selectedEventId === event._id;
                      return (
                        <button
                          key={event._id}
                          type="button"
                          onClick={() => setSelectedEventId(event._id)}
                          className={`ins-schedule-event-block border-l-4 transition ${typeClass(event.eventType)} ${
                            isSelected ? 'ring-2 ring-blue-600 dark:ring-blue-400' : ''
                          }`}
                          style={{
                            top: top + 8,
                            height,
                            left: `calc(${leftPercent}% + 2px)`,
                            width: `calc(${widthPercent}% - 4px)`,
                            right: 'auto',
                          }}
                        >
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {event.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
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
                    const ownerId = userIdOf(event.userId);
                    const isOtherOwner = ownerId && ownerId !== currentUserId;
                    const isParticipant = (event.participants || []).some((p) => userIdOf(p) === currentUserId);
                    const invitedByOther = isOtherOwner && isParticipant;
                    const participantNames = (event.participants || []).map((p) => p.name).filter(Boolean);
                    const myReminder = event.myReminder || null;

                    return (
                      <article
                        key={event._id}
                        className={`rounded-xl border p-3.5 transition ${
                          isSelected
                            ? 'border-blue-500/70 bg-blue-50/40 dark:border-blue-500/60 dark:bg-blue-950/20'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60'
                        }`}
                      >
                        <button type="button" className="w-full text-left" onClick={() => setSelectedEventId(event._id)}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {event.title}
                            </h3>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${typeBadgeClass(
                                event.eventType
                              )}`}
                            >
                              {typeLabel(event.eventType)}
                            </span>
                            {invitedByOther ? (
                              <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                                Invited
                              </span>
                            ) : null}
                            {event.isPrivate ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                <Lock size={11} /> Private
                              </span>
                            ) : null}
                          </div>

                          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                            {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                            {event.location ? ` · ${event.location}` : ''}
                          </p>

                          {(view === 'other' || view === 'all' || invitedByOther) && event.userId?.name && isOtherOwner ? (
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              Created by{' '}
                              <span className="font-medium text-slate-700 dark:text-slate-200">
                                {event.userId.name}
                              </span>
                            </p>
                          ) : null}

                          {participantNames.length > 0 ? (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <Users size={11} /> With: {participantNames.join(', ')}
                            </p>
                          ) : null}

                          {myReminder ? (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <Bell size={11} />
                              Reminder: {formatISTDateTime(myReminder.remindAt)}
                            </p>
                          ) : null}

                          {event.description ? (
                            <p className={`mt-2 text-xs text-slate-600 dark:text-slate-300 ${isSelected ? '' : 'line-clamp-2'}`}>
                              {event.description}
                            </p>
                          ) : null}
                        </button>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {canManage(event) ? (
                            <button
                              type="button"
                              onClick={() => openEdit(event)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Pencil size={12} />
                              Edit
                            </button>
                          ) : null}
                          <Link
                            to={`/reminders?tab=reminders&eventId=${event._id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <BellPlus size={12} />
                            {myReminder ? 'Reminders' : 'Remind'}
                          </Link>
                          {canManage(event) ? (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(event)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                            >
                              <Trash2 size={12} />
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {showTasksSection ? (
            <div className="page-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tasks scheduled or due ({formatISTDate(date)})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tasksSubtitle}</p>
                </div>
                <Link
                  to="/tasks"
                  className="shrink-0 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Open tasks
                </Link>
              </div>

              {dayTasks.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No active tasks due or starting on this day.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {dayTasks.map((task) => (
                    <div
                      key={task._id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/tasks/${task._id}`}
                            className="text-sm font-medium text-slate-900 hover:underline dark:text-slate-100"
                          >
                            {task.title}
                          </Link>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] ${priorityClass(task.priority)}`}>
                            {task.priority}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] ${displayStatusClass(task)}`}>
                            {displayTaskStatus(task)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {task.assignedTo?.name || '—'} · Due {formatISTDateTime(task.dueAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => openCreateForTask(task)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Block time
                        </button>
                        <Link
                          to={`/tasks/${task._id}`}
                          className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>

      <ScheduleEventModal
        open={modalOpen}
        event={editing}
        defaultDate={date}
        prefill={prefill}
        existingEvents={myOverlapEvents}
        canTogglePrivate={canTogglePrivateForForm}
        onClose={closeModal}
        onSaved={async (savedDateKey) => {
          closeModal();
          if (savedDateKey && isValidDateKey(savedDateKey) && savedDateKey !== date) {
            setDate(savedDateKey);
            setMonthKey(monthKeyFromDateKey(savedDateKey));
            syncUrl(savedDateKey, view);
          }
          emitSync();
          await refreshAll({ silent: true });
        }}
      />

      {deleteTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete schedule item"
          onClick={(clickEvent) => {
            if (clickEvent.target === clickEvent.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="ins-modal-panel max-w-md rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Delete schedule item?
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium">&ldquo;{deleteTarget.title}&rdquo;</span> and any linked reminders will be permanently removed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const EmptyDayState = ({ canManage, hasTypeFilter, onClearFilter, onAdd }) => (
  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
      {hasTypeFilter ? 'No matching items for this filter' : 'No calendar items on this day'}
    </p>
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
      {hasTypeFilter
        ? 'Switch back to all types to view the full agenda.'
        : canManage
          ? 'Select another date or schedule an item.'
          : 'No shared items scheduled for this day.'}
    </p>
    {hasTypeFilter ? (
      <button
        type="button"
        onClick={onClearFilter}
        className="mt-3 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        Show all types
      </button>
    ) : canManage ? (
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 sm:text-sm"
      >
        Add schedule item
      </button>
    ) : null}
  </div>
);

export default SchedulePage;
