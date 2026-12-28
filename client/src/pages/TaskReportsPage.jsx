import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../utils/dateUtils';
import { roleLabel, statusLabel } from '../utils/taskUi';

const periods = [
  { id: 'day', label: 'Today' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'month', label: 'Last 30 days' },
];

const TaskReportsPage = () => {
  const { isBoss } = useAuth();
  const [period, setPeriod] = useState('week');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data: response } = await api.get('/reports/tasks', { params: { period } });
      setData(response);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load task reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [period]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Task reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isBoss
              ? 'Assigned, completed, delayed, and overdue work across employees.'
              : 'Your task performance for the selected period.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {periods.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriod(item.id)}
              className={`border px-3 py-1.5 text-sm ${
                period === item.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="text-sm text-slate-500">Loading reports…</p>}

      {!loading && data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="page-card p-4">
              <p className="text-xs text-slate-500">Total tasks</p>
              <p className="mt-2 text-2xl font-semibold">{data.summary.total}</p>
            </article>
            <article className="page-card p-4">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="mt-2 text-2xl font-semibold">{data.summary.completed}</p>
            </article>
            <article className="page-card p-4">
              <p className="text-xs text-slate-500">Pending / active</p>
              <p className="mt-2 text-2xl font-semibold">{data.summary.pending}</p>
            </article>
            <article className="page-card p-4">
              <p className="text-xs text-slate-500">Completion rate</p>
              <p className="mt-2 text-2xl font-semibold">{data.summary.completionRate}%</p>
            </article>
          </section>

          {isBoss && (
            <article className="page-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Employee-wise performance</h2>
              <div className="ins-table-scroll mt-4">
                <table className="min-w-[36rem] w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="pb-2 pr-4 font-medium">Employee</th>
                      <th className="pb-2 pr-4 font-medium">Total</th>
                      <th className="pb-2 pr-4 font-medium">Completed</th>
                      <th className="pb-2 pr-4 font-medium">Active</th>
                      <th className="pb-2 pr-4 font-medium">Delayed</th>
                      <th className="pb-2 font-medium">Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.byEmployee || []).map((row) => (
                      <tr key={row.user?._id || row.user?.id} className="border-t border-slate-100">
                        <td className="py-2 pr-4">
                          {row.user?.name || '—'}
                          <span className="ml-2 text-xs text-slate-500">{roleLabel(row.user?.role)}</span>
                        </td>
                        <td className="py-2 pr-4">{row.total}</td>
                        <td className="py-2 pr-4">{row.completed}</td>
                        <td className="py-2 pr-4">{row.pending}</td>
                        <td className="py-2 pr-4">{row.delayed}</td>
                        <td className="py-2">{row.overdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          <article className="page-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Delays & revised timelines</h2>
            <div className="mt-4 space-y-3">
              {(data.delayRecords || []).length === 0 && (
                <p className="text-sm text-slate-500">No delay records in this period.</p>
              )}
              {(data.delayRecords || []).map((item) => (
                <div key={item.taskId} className="border border-slate-100 p-3">
                  <Link to={`/tasks/${item.taskId}`} className="text-sm font-medium text-slate-900 hover:underline">
                    {item.title}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.assignee?.name || 'Assignee'} · {statusLabel(item.status)} · Due {formatISTDateTime(item.dueAt)}
                  </p>
                  {item.revisedDueReason && (
                    <p className="mt-2 text-sm text-slate-600">{item.revisedDueReason}</p>
                  )}
                </div>
              ))}
            </div>
          </article>
        </>
      )}
    </div>
  );
};

export default TaskReportsPage;