import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../utils/dateUtils';
import { displayTaskStatus, roleLabel, statusLabel } from '../utils/taskUi';

const periods = [
  { id: 'day', label: 'Today', short: 'Today' },
  { id: 'week', label: 'Weekly', short: '7 days' },
  { id: 'month', label: 'Monthly', short: '30 days' },
];

const TaskReportsPage = ({ embedded = false }) => {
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
      {!embedded && (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Task performance</h1>
          <p className="mt-1 text-sm text-slate-500">
            Assigned, completed, pending, overdue, and delay records from the task module.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          Period:{' '}
          <span className="font-medium text-slate-900">
            {data?.range ? `${data.range.start} → ${data.range.end}` : '—'}
          </span>
        </p>
        <div className="ins-tab-wrap !flex">
          {periods.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriod(item.id)}
              className={`border px-3 py-1.5 text-sm ${
                period === item.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="text-sm text-slate-500">Loading task reports…</p>}

      {!loading && data && (
        <>
          <section className="ins-table-scroll page-card p-0">
            <table className="min-w-[36rem] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Metric</th>
                  <th className="px-4 py-3 font-medium">Count</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Total tasks', data.summary.total],
                  ['Completed / approved', data.summary.completed],
                  ['Pending / active', data.summary.pending],
                  ['In progress', data.summary.inProgress],
                  ['Delayed', data.summary.delayed],
                  ['Overdue', data.summary.overdue],
                  ['Completion rate', `${data.summary.completionRate}%`],
                ].map(([label, value]) => (
                  <tr key={label} className="border-t border-slate-100">
                    <td className="px-4 py-2.5 text-slate-700">{label}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {isBoss && data.adminPersonal && (
            <article className="page-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Admin personal task tracking</h2>
              <div className="ins-table-scroll mt-4">
                <table className="w-full max-w-md text-left text-sm">
                  <tbody>
                    {[
                      ['Personal tasks', data.adminPersonal.total],
                      ['Completed', data.adminPersonal.completed],
                      ['Active', data.adminPersonal.pending],
                      ['Overdue', data.adminPersonal.overdue],
                    ].map(([label, value]) => (
                      <tr key={label} className="border-t border-slate-100 first:border-0">
                        <td className="py-2 pr-4 text-slate-600">{label}</td>
                        <td className="py-2 font-semibold text-slate-900">{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          {isBoss && (
            <article className="page-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Employee-wise task performance</h2>
              <div className="ins-table-scroll mt-4">
                <table className="min-w-[40rem] w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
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
                    {(data.byEmployee || []).length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4 text-slate-500">
                          No assigned tasks in this period.
                        </td>
                      </tr>
                    )}
                    {(data.byEmployee || []).map((row) => (
                      <tr key={row.user?._id || row.user?.id} className="border-t border-slate-100">
                        <td className="py-2.5 pr-4">
                          <span className="font-medium text-slate-900">{row.user?.name || '—'}</span>
                          <span className="mt-0.5 block text-xs text-slate-500">{roleLabel(row.user?.role)}</span>
                        </td>
                        <td className="py-2.5 pr-4">{row.total}</td>
                        <td className="py-2.5 pr-4">{row.completed}</td>
                        <td className="py-2.5 pr-4">{row.pending}</td>
                        <td className="py-2.5 pr-4">{row.delayed}</td>
                        <td className="py-2.5">{row.overdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          <article className="page-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Delays, revised deadlines & remarks</h2>
            <div className="ins-table-scroll mt-4">
              <table className="min-w-[44rem] w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Task</th>
                    <th className="pb-2 pr-3 font-medium">Employee</th>
                    <th className="pb-2 pr-3 font-medium">Status</th>
                    <th className="pb-2 pr-3 font-medium">Due</th>
                    <th className="pb-2 font-medium">Delay / revision note</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.delayRecords || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-slate-500">
                        No delay records in this period.
                      </td>
                    </tr>
                  )}
                  {(data.delayRecords || []).map((item) => (
                    <tr key={item.taskId} className="border-t border-slate-100 align-top">
                      <td className="py-2.5 pr-3">
                        <Link to={`/tasks/${item.taskId}`} className="font-medium text-slate-900 hover:underline">
                          {item.title}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3">{item.assignee?.name || '—'}</td>
                      <td className="py-2.5 pr-3">{statusLabel(item.status)}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600">
                        {formatISTDateTime(item.dueAt)}
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {item.revisedDueReason || '—'}
                        {item.revisedDueStatus === 'PENDING' && (
                          <span className="mt-1 block text-xs text-amber-700">Revision pending Admin approval</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <p className="text-xs text-slate-500">
            Task-level remarks and full history are on each task’s detail page. Status labels match the workflow:{' '}
            {displayTaskStatus({ status: 'PENDING' })}, in progress, delayed, awaiting approval, and completed.
          </p>
        </>
      )}
    </div>
  );
};

export default TaskReportsPage;