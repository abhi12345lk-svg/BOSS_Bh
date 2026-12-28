import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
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

const DailyReportsPage = () => {
  const { user, isBoss } = useAuth();
  const todayKey = toISTDateKey();
  const [tab, setTab] = useState('today');
  const [form, setForm] = useState(emptyForm);
  const [todayReport, setTodayReport] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [submissionStatus, setSubmissionStatus] = useState(null);
  const [historyDate, setHistoryDate] = useState('');
  const [historyUser, setHistoryUser] = useState('');
  const [commentDrafts, setCommentDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUsers = async () => {
    const { data } = await api.get('/users');
    setUsers(data.users || []);
  };

  const loadToday = async () => {
    const { data } = await api.get('/reports', { params: { date: todayKey, userId: userIdOf(user) } });
    const report = (data.reports || [])[0] || null;
    setTodayReport(report);
    setSubmissionStatus(data.submissionStatus);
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

  const loadHistory = async () => {
    const params = {};
    if (historyDate) params.date = historyDate;
    if (historyUser) params.userId = historyUser;
    const { data } = await api.get('/reports', { params });
    setReports(data.reports || []);
    setSubmissionStatus(data.submissionStatus);
  };

  useEffect(() => {
    const load = async () => {
      try {
        await Promise.all([loadUsers(), loadToday(), loadHistory()]);
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load reports');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  useEffect(() => {
    if (loading) return;
    loadHistory().catch((error) => {
      toast.error(error.response?.data?.message || 'Unable to load report history');
    });
  }, [historyDate, historyUser]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/reports', { reportDate: todayKey, ...form });
      setTodayReport(data.report);
      toast.success(todayReport ? 'Today’s report updated' : 'Today’s report submitted');
      await Promise.all([loadToday(), loadHistory()]);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save report');
    } finally {
      setSaving(false);
    }
  };

  const handleComment = async (reportId) => {
    const comment = String(commentDrafts[reportId] || '').trim();
    if (!comment) return;

    try {
      await api.post(`/reports/${reportId}/comment`, { comment });
      setCommentDrafts((current) => ({ ...current, [reportId]: '' }));
      toast.success('Comment added');
      await loadHistory();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to add comment');
    }
  };

  const bhStatusLabel = useMemo(() => {
    if (!submissionStatus) return 'Unknown';
    return submissionStatus.businessHeadSubmitted ? 'Submitted' : 'Pending';
  }, [submissionStatus]);

  if (loading) return <p className="text-sm text-slate-500">Loading reports…</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Daily Reports</h1>
          <p className="mt-1 text-sm text-slate-500">Today’s IST date: {todayKey}</p>
        </div>
        <span
          className={`border px-2.5 py-1 text-xs ${
            submissionStatus?.businessHeadSubmitted
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          Business Head: {bhStatusLabel}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('today')}
          className={`border px-3 py-1.5 text-sm ${
            tab === 'today' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          Today’s Report Form
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`border px-3 py-1.5 text-sm ${
            tab === 'history' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          Report History
        </button>
      </div>

      {tab === 'today' && (
        <form className="space-y-4 border border-slate-200 bg-white p-6" onSubmit={handleSubmit}>
          <p className="text-sm text-slate-500">
            {todayReport ? 'You already submitted today. You can edit this report.' : 'Submit today’s report.'}
          </p>
          {[
            ['completedWork', 'Completed work'],
            ['pendingWork', 'Pending work'],
            ['blockers', 'Blockers'],
            ['tomorrowPlan', 'Tomorrow plan'],
            ['additionalNotes', 'Additional notes'],
          ].map(([field, label]) => (
            <label key={field} className="block">
              <span className="mb-1.5 block text-sm text-slate-700">{label}</span>
              <textarea
                value={form[field]}
                onChange={updateField(field)}
                rows={3}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
          ))}
          <button
            type="submit"
            disabled={saving}
            className="bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving…' : todayReport ? 'Update report' : 'Submit report'}
          </button>
        </form>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className={`grid gap-3 border border-slate-200 bg-white p-4 ${isBoss ? 'sm:grid-cols-2' : ''}`}>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Date</span>
              <input
                type="date"
                value={historyDate}
                onChange={(event) => setHistoryDate(event.target.value)}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
            {isBoss ? (
              <label className="block">
                <span className="mb-1.5 block text-sm text-slate-700">User</span>
                <select
                  value={historyUser}
                  onChange={(event) => setHistoryUser(event.target.value)}
                  className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                >
                  <option value="">All users</option>
                  {users.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {reports.length === 0 && (
            <div className="border border-slate-200 bg-white p-6 text-sm text-slate-500">No reports found.</div>
          )}

          {reports.map((report) => (
            <article key={report._id} className="border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{report.userId?.name || 'User'}</p>
                  <p className="text-xs text-slate-500">{report.reportDate}</p>
                </div>
                <span className="border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                  Submitted
                </span>
              </div>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">Completed work</dt>
                  <dd className="mt-1 text-sm text-slate-700">{report.completedWork || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Pending work</dt>
                  <dd className="mt-1 text-sm text-slate-700">{report.pendingWork || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Blockers</dt>
                  <dd className="mt-1 text-sm text-slate-700">{report.blockers || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Tomorrow plan</dt>
                  <dd className="mt-1 text-sm text-slate-700">{report.tomorrowPlan || '—'}</dd>
                </div>
              </dl>
              {report.additionalNotes && (
                <p className="mt-3 text-sm text-slate-600">{report.additionalNotes}</p>
              )}

              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Boss comments</p>
                {(report.bossComments || []).length === 0 && (
                  <p className="text-sm text-slate-500">No comments yet.</p>
                )}
                {(report.bossComments || []).map((item) => (
                  <div key={item._id} className="border border-slate-100 p-3">
                    <p className="text-sm text-slate-700">{item.comment}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.userId?.name || 'Boss'} · {formatISTDateTime(item.createdAt)}
                    </p>
                  </div>
                ))}
              </div>

              {isBoss && (
                <div className="mt-4 space-y-2">
                  <textarea
                    value={commentDrafts[report._id] || ''}
                    onChange={(event) =>
                      setCommentDrafts((current) => ({ ...current, [report._id]: event.target.value }))
                    }
                    rows={2}
                    placeholder="Add a Boss comment"
                    className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleComment(report._id)}
                    className="border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    Add comment
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default DailyReportsPage;
