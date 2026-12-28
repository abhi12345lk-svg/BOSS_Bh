import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, toISTDateKey } from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const emptyForm = {
  completedWork: '',
  pendingWork: '',
  blockers: '',
  tomorrowPlan: '',
  additionalNotes: '',
};

const DailyReportsPage = ({ embedded = false }) => {
  const { user, isBoss } = useAuth();
  const todayKey = toISTDateKey();
  const [tab, setTab] = useState(isBoss ? 'monitoring' : 'today');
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
    setUsers((data.users || []).filter((item) => item.role === 'BUSINESS_HEAD'));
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
        await Promise.all([isBoss ? loadUsers() : Promise.resolve(), loadToday(), loadHistory()]);
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load reports');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [isBoss]);

  useEffect(() => {
    if (loading) return;
    loadHistory().catch((error) => {
      toast.error(error.response?.data?.message || 'Unable to load report history');
    });
  }, [historyDate, historyUser, loading]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/reports', { reportDate: todayKey, ...form });
      setTodayReport(data.report);
      toast.success(todayReport ? 'Today’s summary updated' : 'Today’s summary submitted');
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
      toast.success('Feedback added');
      await loadHistory();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to add feedback');
    }
  };

  const mySubmittedToday = Boolean(todayReport);

  const employeeRows = useMemo(
    () => submissionStatus?.employeeDaily || [],
    [submissionStatus]
  );

  if (loading) return <p className="text-sm text-slate-500">Loading daily reports…</p>;

  return (
    <div className="space-y-5">
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Daily work log</h1>
          <p className="mt-1 text-sm text-slate-500">IST date: {todayKey}</p>
        </div>
      )}

      {embedded && (
        <p className="text-sm text-slate-500">
          End-of-day summary from employees — separate from task status and remarks on assigned work.
        </p>
      )}

      {isBoss ? (
        <section className="grid gap-3 sm:grid-cols-3">
          <article className="page-card p-4">
            <p className="text-xs text-slate-500">Employees</p>
            <p className="mt-2 text-2xl font-semibold">{submissionStatus?.employeesTotal ?? 0}</p>
          </article>
          <article className="page-card p-4">
            <p className="text-xs text-slate-500">Submitted today</p>
            <p className="mt-2 text-2xl font-semibold text-emerald-700">{submissionStatus?.employeesSubmitted ?? 0}</p>
          </article>
          <article className="page-card p-4">
            <p className="text-xs text-slate-500">Pending today</p>
            <p className="mt-2 text-2xl font-semibold text-amber-700">{submissionStatus?.employeesPending ?? 0}</p>
          </article>
        </section>
      ) : (
        <span
          className={`inline-flex border px-2.5 py-1 text-xs ${
            mySubmittedToday
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          Your daily summary: {mySubmittedToday ? 'Submitted' : 'Pending'}
        </span>
      )}

      <div className="ins-tab-wrap">
        {isBoss ? (
          <>
            <button
              type="button"
              onClick={() => setTab('monitoring')}
              className={`border px-3 py-1.5 text-sm ${
                tab === 'monitoring' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Today’s employee status
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`border px-3 py-1.5 text-sm ${
                tab === 'history' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Report history
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setTab('today')}
              className={`border px-3 py-1.5 text-sm ${
                tab === 'today' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Submit today
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`border px-3 py-1.5 text-sm ${
                tab === 'history' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              My history
            </button>
          </>
        )}
      </div>

      {isBoss && tab === 'monitoring' && (
        <article className="page-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Employee daily submission — {todayKey}</h2>
          <div className="ins-table-scroll mt-4">
            <table className="min-w-[32rem] w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2 pr-4 font-medium">Employee</th>
                  <th className="pb-2 pr-4 font-medium">Role</th>
                  <th className="pb-2 pr-4 font-medium">Status</th>
                  <th className="pb-2 font-medium">Last updated</th>
                </tr>
              </thead>
              <tbody>
                {employeeRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-4 text-slate-500">
                      No employee accounts found.
                    </td>
                  </tr>
                )}
                {employeeRows.map((row) => (
                  <tr key={row.user?.id} className="border-t border-slate-100">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{row.user?.name || '—'}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{roleLabel(row.user?.role)}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`border px-2 py-0.5 text-xs ${
                          row.submitted
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {row.submitted ? 'Submitted' : 'Pending'}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {row.updatedAt ? formatISTDateTime(row.updatedAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      {!isBoss && tab === 'today' && (
        <form className="page-card space-y-4 p-5 sm:p-6" onSubmit={handleSubmit}>
          <p className="text-sm text-slate-600">
            Summarize what you completed, what is pending, and any blockers. This is for the Admin’s daily oversight.
          </p>
          {[
            ['completedWork', 'Completed work'],
            ['pendingWork', 'Pending work'],
            ['blockers', 'Blockers / reasons for delay'],
            ['tomorrowPlan', 'Plan for next working day'],
            ['additionalNotes', 'Additional notes'],
          ].map(([field, label]) => (
            <label key={field} className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
              <textarea
                value={form[field]}
                onChange={updateField(field)}
                rows={3}
                className="ins-field min-h-[5rem] resize-y"
              />
            </label>
          ))}
          <button type="submit" disabled={saving} className="ins-btn-primary ins-touch-btn max-w-sm disabled:opacity-60">
            {saving ? 'Saving…' : todayReport ? 'Update summary' : 'Submit summary'}
          </button>
        </form>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className={`page-card grid gap-3 p-4 ${isBoss ? 'sm:grid-cols-2' : ''}`}>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Filter by date</span>
              <input
                type="date"
                value={historyDate}
                onChange={(event) => setHistoryDate(event.target.value)}
                className="ins-field"
              />
            </label>
            {isBoss ? (
              <label className="block">
                <span className="mb-1.5 block text-sm text-slate-700">Employee</span>
                <select
                  value={historyUser}
                  onChange={(event) => setHistoryUser(event.target.value)}
                  className="ins-field"
                >
                  <option value="">All employees</option>
                  {users.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {isBoss && reports.length > 0 && (
            <div className="ins-table-scroll page-card p-4">
              <table className="min-w-[48rem] w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Date</th>
                    <th className="pb-2 pr-3 font-medium">Employee</th>
                    <th className="pb-2 pr-3 font-medium">Completed</th>
                    <th className="pb-2 pr-3 font-medium">Pending</th>
                    <th className="pb-2 font-medium">Blockers</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report._id} className="border-t border-slate-100 align-top">
                      <td className="py-2 pr-3 whitespace-nowrap">{report.reportDate}</td>
                      <td className="py-2 pr-3">{report.userId?.name || '—'}</td>
                      <td className="py-2 pr-3 max-w-[12rem] text-slate-700">{report.completedWork || '—'}</td>
                      <td className="py-2 pr-3 max-w-[12rem] text-slate-700">{report.pendingWork || '—'}</td>
                      <td className="py-2 text-slate-700">{report.blockers || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {reports.length === 0 && (
            <div className="page-card p-6 text-sm text-slate-500">No daily summaries found.</div>
          )}

          {!isBoss &&
            reports.map((report) => (
            <article key={`detail-${report._id}`} className="page-card p-5">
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
                  <dt className="text-xs text-slate-500">Next day plan</dt>
                  <dd className="mt-1 text-sm text-slate-700">{report.tomorrowPlan || '—'}</dd>
                </div>
              </dl>
              {report.additionalNotes && (
                <p className="mt-3 text-sm text-slate-600">{report.additionalNotes}</p>
              )}

              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Admin feedback</p>
                {(report.bossComments || []).length === 0 && (
                  <p className="text-sm text-slate-500">No feedback yet.</p>
                )}
                {(report.bossComments || []).map((item) => (
                  <div key={item._id} className="border border-slate-100 p-3">
                    <p className="text-sm text-slate-700">{item.comment}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.userId?.name || 'Admin'} · {formatISTDateTime(item.createdAt)}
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
                    placeholder="Add feedback or instructions for the employee"
                    className="ins-field min-h-[4rem] resize-y"
                  />
                  <button
                    type="button"
                    onClick={() => handleComment(report._id)}
                    className="ins-touch-btn border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                  >
                    Send feedback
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