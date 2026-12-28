import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { toISTDateKey } from '../utils/dateUtils';
import { userIdOf } from '../utils/taskUi';

const emptyForm = {
  completedWork: '',
  pendingWork: '',
  blockers: '',
  tomorrowPlan: '',
  additionalNotes: '',
};

const DashboardDailySummary = ({ onSaved }) => {
  const { user } = useAuth();
  const todayKey = toISTDateKey();
  const [form, setForm] = useState(emptyForm);
  const [hasReport, setHasReport] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadToday = async () => {
    const { data } = await api.get('/reports', { params: { date: todayKey, userId: userIdOf(user) } });
    const report = (data.reports || [])[0] || null;
    setHasReport(Boolean(report));
    setForm(
      report
        ? {
            completedWork: report.completedWork || '',
            pendingWork: report.pendingWork || '',
            blockers: report.blockers || '',
            tomorrowPlan: report.tomorrowPlan || '',
            additionalNotes: report.additionalNotes || '',
          }
        : emptyForm
    );
  };

  useEffect(() => {
    const load = async () => {
      try {
        await loadToday();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load daily summary');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post('/reports', { reportDate: todayKey, ...form });
      toast.success(hasReport ? 'Summary updated' : 'Summary submitted');
      await loadToday();
      onSaved?.();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save summary');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading daily summary…</p>;
  }

  return (
    <form className="page-card space-y-3 p-4 sm:p-5" onSubmit={handleSubmit}>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Today’s work summary</h2>
        <p className="mt-1 text-xs text-slate-500">IST date {todayKey} · sent to Admin (separate from task status).</p>
      </div>
      {[
        ['completedWork', 'Completed work'],
        ['pendingWork', 'Pending work'],
        ['blockers', 'Blockers'],
        ['tomorrowPlan', 'Next working day plan'],
      ].map(([field, label]) => (
        <label key={field} className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700">{label}</span>
          <textarea
            value={form[field]}
            onChange={updateField(field)}
            rows={2}
            className="ins-field min-h-[3.5rem] resize-y text-sm"
          />
        </label>
      ))}
      <button type="submit" disabled={saving} className="ins-btn-primary ins-touch-btn max-w-xs text-sm disabled:opacity-60">
        {saving ? 'Saving…' : hasReport ? 'Update summary' : 'Submit summary'}
      </button>
    </form>
  );
};

export default DashboardDailySummary;