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
    const activeKey = toISTDateKey();
    const { data } = await api.get('/reports', { params: { date: activeKey, userId: userIdOf(user) } });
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
        toast.error(error.response?.data?.message || 'Unable to load daily report');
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
      toast.error('Fill in at least one section before submitting today’s daily report');
      return;
    }

    setSaving(true);
    try {
      await api.post('/reports', { reportDate: todayKey, ...form });
      toast.success(report ? 'Daily report updated' : 'Daily report submitted');
      dirtyRef.current = false;
      await loadToday();
      emitSync();
      onSaved?.();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save daily report');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-card flex h-full items-center justify-center p-5">
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading daily report…</p>
      </div>
    );
  }

  const hasReport = Boolean(report);
  const comments = report?.bossComments || [];

  return (
    <form className="page-card flex h-full flex-col justify-between space-y-3 p-5" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Today’s daily report</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            IST {todayKey} · updates Admin&apos;s Daily report status live
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            hasReport
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
          }`}
        >
          {hasReport ? 'Submitted' : 'Not submitted'}
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {[
          ['completedWork', 'Completed work', 'What you finished today'],
          ['pendingWork', 'Pending work', 'Work carried forward'],
          ['blockers', 'Blockers', 'Issues or dependencies'],
          ['tomorrowPlan', 'Next day plan', 'Priorities for next working day'],
        ].map(([field, label, placeholder]) => (
          <label key={field} className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300">{label}</span>
            <textarea
              value={form[field]}
              onChange={updateField(field)}
              placeholder={placeholder}
              rows={2}
              className="ins-field min-h-[3.25rem] resize-y text-xs"
            />
          </label>
        ))}
      </div>

      {report?.updatedAt ? (
        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          Last updated {formatISTDateTime(report.updatedAt)}
        </p>
      ) : null}

      <button type="submit" disabled={saving} className="ins-btn-primary ins-touch-btn w-full text-xs disabled:opacity-60">
        {saving ? 'Saving…' : hasReport ? 'Update daily report' : 'Submit daily report'}
      </button>

      {comments.length > 0 ? (
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Admin feedback
          </p>
          {comments.map((item) => (
            <div
              key={item._id}
              className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <p className="text-xs text-slate-700 dark:text-slate-200">{item.comment}</p>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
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
