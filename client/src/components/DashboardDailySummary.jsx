import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, toISTDateKey } from '../utils/dateUtils';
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
  const [report, setReport] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const dirtyRef = useRef(false);

  const loadToday = async ({ preserveDraft = false } = {}) => {
    const { data } = await api.get('/reports', { params: { date: todayKey, userId: userIdOf(user) } });
    const found = (data.reports || [])[0] || null;
    setReport(found);
    if (!preserveDraft || !dirtyRef.current) {
      setForm(
        found
          ? {
              completedWork: found.completedWork || '',
              pendingWork: found.pendingWork || '',
              blockers: found.blockers || '',
              tomorrowPlan: found.tomorrowPlan || '',
              additionalNotes: found.additionalNotes || '',
            }
          : emptyForm
      );
      dirtyRef.current = false;
    }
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

  useLiveSync(() => {
    loadToday({ preserveDraft: true }).catch(() => {});
  });

  const updateField = (field) => (event) => {
    dirtyRef.current = true;
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const hasContent = Object.values(form).some((value) => String(value || '').trim().length > 0);
    if (!hasContent) {
      toast.error('Fill in at least one section before submitting today’s summary');
      return;
    }

    setSaving(true);
    try {
      await api.post('/reports', { reportDate: todayKey, ...form });
      toast.success(report ? 'Summary updated' : 'Summary submitted');
      dirtyRef.current = false;
      await loadToday();
      emitSync();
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

  const hasReport = Boolean(report);
  const comments = report?.bossComments || [];

  return (
    <form className="page-card space-y-4 p-4 sm:p-5" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Today’s work summary</h2>
          <p className="mt-1 text-xs text-slate-500">
            IST date {todayKey} · shared with Admin (separate from task status).
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            hasReport
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          {hasReport ? 'Submitted' : 'Pending'}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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
              className="ins-field min-h-[3.75rem] resize-y text-sm"
            />
          </label>
        ))}
      </div>

      {report?.updatedAt ? (
        <p className="text-xs text-slate-400">Last updated {formatISTDateTime(report.updatedAt)}</p>
      ) : null}

      <button type="submit" disabled={saving} className="ins-btn-primary ins-touch-btn max-w-xs text-sm disabled:opacity-60">
        {saving ? 'Saving…' : hasReport ? 'Update summary' : 'Submit summary'}
      </button>

      {comments.length > 0 ? (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Admin feedback</p>
          {comments.map((item) => (
            <div key={item._id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <p className="text-sm text-slate-700">{item.comment}</p>
              <p className="mt-1 text-xs text-slate-500">
                {item.userId?.name || 'Admin'} · {formatISTDateTime(item.createdAt)}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </form>
  );
};

export default DashboardDailySummary;
