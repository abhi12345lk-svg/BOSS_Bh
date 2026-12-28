import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Lock } from 'lucide-react';
import api from '../api/axios';
import ScheduleEventModal from '../components/ScheduleEventModal';
import { useAuth } from '../context/AuthContext';
import { formatISTTime, toISTDateKey } from '../utils/dateUtils';
import { userIdOf } from '../utils/taskUi';

const typeClass = (eventType) =>
  ({
    TASK: 'border-slate-200 bg-slate-50 text-slate-700',
    MEETING: 'border-blue-200 bg-blue-50 text-blue-700',
    CALL: 'border-violet-200 bg-violet-50 text-violet-700',
    FOLLOW_UP: 'border-amber-200 bg-amber-50 text-amber-700',
    PERSONAL: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  }[eventType] || 'border-slate-200 bg-slate-50 text-slate-700');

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
  const [view, setView] = useState('own');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const loadSchedule = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/schedule', { params: { date, view } });
      setEvents(data.events || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load schedule');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedule();
  }, [date, view]);

  const canManage = (event) => {
    if (userIdOf(event.userId) === userIdOf(user)) return true;
    return isBoss && !event.isPrivate;
  };

  const handleDelete = async (event) => {
    try {
      await api.delete(`/schedule/${event._id}`);
      toast.success('Schedule item deleted');
      await loadSchedule();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete schedule item');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Schedule</h1>
          <p className="mt-1 text-sm text-slate-500">
            {view === 'own' ? 'Your agenda for the selected day (IST).' : 'Non-private items from the other role.'}
          </p>
        </div>
        {view === 'own' && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Add Schedule Item
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
        <label className="block sm:w-56">
          <span className="mb-1.5 block text-sm text-slate-700">Date</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView('own')}
            className={`border px-3 py-1.5 text-sm ${
              view === 'own' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            My Schedule
          </button>
          <button
            type="button"
            onClick={() => setView('other')}
            className={`border px-3 py-1.5 text-sm ${
              view === 'other' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            Shared (non-private)
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {loading && <p className="text-sm text-slate-500">Loading schedule…</p>}
        {!loading && events.length === 0 && (
          <div className="border border-slate-200 bg-white p-6 text-sm text-slate-500">No schedule items for this day.</div>
        )}
        {!loading &&
          events.map((event) => (
            <article key={event._id} className="border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-4">
                  <div className="w-24 shrink-0">
                    <p className="text-sm font-semibold text-slate-900">{formatISTTime(event.startAt)}</p>
                    <p className="text-xs text-slate-500">{formatISTTime(event.endAt)}</p>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900">{event.title}</h2>
                      <span className={`border px-2 py-0.5 text-xs ${typeClass(event.eventType)}`}>
                        {typeLabel(event.eventType)}
                      </span>
                      {event.isPrivate && (
                        <span className="inline-flex items-center gap-1 border border-slate-200 px-2 py-0.5 text-xs text-slate-600">
                          <Lock size={12} />
                          Private
                        </span>
                      )}
                    </div>
                    {event.description && <p className="mt-2 text-sm text-slate-600">{event.description}</p>}
                    <p className="mt-2 text-xs text-slate-500">
                      {event.userId?.name || 'User'}
                      {event.location ? ` · ${event.location}` : ''}
                    </p>
                  </div>
                </div>
                {canManage(event) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                      onClick={() => {
                        setEditing(event);
                        setModalOpen(true);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                      onClick={() => handleDelete(event)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
      </div>

      <ScheduleEventModal
        open={modalOpen}
        event={editing}
        defaultDate={date}
        onClose={() => setModalOpen(false)}
        onSaved={loadSchedule}
      />
    </div>
  );
};

export default SchedulePage;
