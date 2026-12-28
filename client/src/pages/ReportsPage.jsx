import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import DailyReportsPage from './DailyReportsPage';
import TaskReportsPage from './TaskReportsPage';

const hubTabs = [
  { id: 'tasks', label: 'Task performance', short: 'Tasks' },
  { id: 'daily', label: 'Daily work log', short: 'Daily' },
];

const ReportsPage = () => {
  const { isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab = !isBoss && rawTab === 'tasks' ? 'daily' : rawTab || (isBoss ? 'tasks' : 'daily');
  const visibleTabs = isBoss ? hubTabs : hubTabs.filter((item) => item.id === 'daily');

  useEffect(() => {
    if (!isBoss && rawTab === 'tasks') {
      setSearchParams({ tab: 'daily' }, { replace: true });
    }
  }, [isBoss, rawTab, setSearchParams]);

  const setTab = (id) => {
    if (!isBoss && id === 'tasks') {
      return;
    }
    setSearchParams(id === 'tasks' ? {} : { tab: id }, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Reports & records</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isBoss
            ? 'Task completion, employee performance, delays, and daily work submissions.'
            : 'Your task performance and daily work summary for the Admin.'}
        </p>
      </div>

      <div className="ins-tab-wrap">
        {visibleTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border px-3 py-1.5 text-sm ${
              tab === item.id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="ins-tab-scroll -mx-1 px-1">
        {visibleTabs.map((item) => (
          <button
            key={`${item.id}-m`}
            type="button"
            onClick={() => setTab(item.id)}
            className={`ins-tab-pill ${tab === item.id ? 'ins-tab-pill-active' : ''}`}
          >
            {item.short}
          </button>
        ))}
      </div>

      {tab === 'tasks' ? <TaskReportsPage embedded /> : <DailyReportsPage embedded />}
    </div>
  );
};

export default ReportsPage;