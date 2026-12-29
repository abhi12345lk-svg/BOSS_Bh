import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  ListTodo,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardDailySummary from '../components/DashboardDailySummary';
import { useLiveSync, emitSync } from '../hooks/useLiveSync';
import { formatISTDate, formatISTTime, formatISTDateTime } from '../utils/dateUtils';
import {
  displayStatusClass,
  displayTaskStatus,
  priorityClass,
  roleLabel,
  userIdOf,
} from '../utils/taskUi';

/** Smooth SVG mini sparkline rendered strictly from real numeric series. */
function MiniSparkline({ values = [], stroke = '#2563eb', id = 'spark' }) {
  const safe = values.length > 1 ? values : [0, ...(values.length ? values : [0])];
  const width = 112;
  const height = 34;
  const padY = 4;
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = max - min || 1;

  const points = safe.map((val, idx) => {
    const x = (idx / (safe.length - 1)) * width;
    const y = height - padY - ((val - min) / span) * (height - padY * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  const linePath = points
    .map(([x, y], idx) => (idx === 0 ? `M ${x} ${y}` : `L ${x} ${y}`))
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-24 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${id})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const cx = Number(((x0 + x1) / 2).toFixed(1));
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

/** 7-day interactive SVG area chart driven by dashboard `activity7Days`. */
function ActivityAreaChart({ series = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const safeSeries = series.length
    ? series
    : [{ dateKey: 'today', label: 'Today', created: 0, completed: 0 }];

  const width = 620;
  const height = 210;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    4,
    ...safeSeries.map((d) => Math.max(d.created || 0, d.completed || 0))
  );
  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  const toXY = (val, idx) => {
    const x =
      safeSeries.length === 1
        ? padL + innerW / 2
        : padL + (idx / (safeSeries.length - 1)) * innerW;
    const y = padT + innerH - (val / maxVal) * innerH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  };

  const createdPts = safeSeries.map((d, i) => toXY(d.created || 0, i));
  const completedPts = safeSeries.map((d, i) => toXY(d.completed || 0, i));

  const createdLine = buildSmoothPath(createdPts);
  const completedLine = buildSmoothPath(completedPts);
  const baseLineY = padT + innerH;
  const createdArea = `${createdLine} L ${createdPts[createdPts.length - 1][0]} ${baseLineY} L ${createdPts[0][0]} ${baseLineY} Z`;
  const completedArea = `${completedLine} L ${completedPts[completedPts.length - 1][0]} ${baseLineY} L ${completedPts[0][0]} ${baseLineY} Z`;

  const activePoint = hoveredIdx !== null ? safeSeries[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Created / Assigned
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Completed
          </span>
        </div>
        {activePoint ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {activePoint.label}:{' '}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {activePoint.created} created
            </span>{' '}
            ·{' '}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {activePoint.completed} completed
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Hover points for daily counts (IST)
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full overflow-visible"
        role="img"
        aria-label="Task activity over the last 7 days"
      >
        <defs>
          <linearGradient id="areaCreated" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="areaCompleted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = padT + innerH - (tick / maxVal) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeDasharray="4 4"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] dark:fill-slate-500"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={createdArea} fill="url(#areaCreated)" />
        <path d={completedArea} fill="url(#areaCompleted)" />
        <path
          d={createdLine}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d={completedLine}
          fill="none"
          stroke="#10b981"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {safeSeries.map((day, idx) => {
          const [cx, cyCreated] = createdPts[idx];
          const [, cyCompleted] = completedPts[idx];
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={day.dateKey}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {isHovered ? (
                <line
                  x1={cx}
                  x2={cx}
                  y1={padT}
                  y2={baseLineY}
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              ) : null}
              <circle
                cx={cx}
                cy={cyCreated}
                r={isHovered ? 5 : 3.2}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={cx}
                cy={cyCompleted}
                r={isHovered ? 5 : 3.2}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-medium dark:fill-slate-400"
              >
                {day.label}
              </text>
              <rect
                x={cx - innerW / Math.max(safeSeries.length * 2, 2)}
                y={padT}
                width={innerW / Math.max(safeSeries.length, 1)}
                height={innerH + padB}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Vertical rounded bar overview for 7-day completed tasks. */
function CompletionBarChart({ series = [] }) {
  const safe = series.length ? series : [];
  const totalCompleted7d = safe.reduce((acc, d) => acc + (d.completed || 0), 0);
  const totalCreated7d = safe.reduce((acc, d) => acc + (d.created || 0), 0);
  const maxBar = Math.max(1, ...safe.map((d) => d.completed || 0));

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <div>
          <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {totalCompleted7d}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tasks completed in last 7 days
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
          {totalCreated7d} created
        </span>
      </div>

      <div className="grid h-28 grid-cols-7 items-end gap-2 pt-2">
        {safe.map((day) => {
          const pct = day.completed > 0 ? Math.max(16, Math.round((day.completed / maxBar) * 100)) : 8;
          return (
            <div key={day.dateKey} className="flex h-full flex-col items-center justify-end gap-1.5">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {day.completed}
              </span>
              <div className="flex h-16 w-full items-end justify-center">
                <div
                  title={`${day.label}: ${day.completed} completed, ${day.created} created`}
                  style={{ height: `${pct}%` }}
                  className={`w-3.5 rounded-t-md transition-all ${
                    day.completed > 0
                      ? 'bg-gradient-to-t from-blue-600 to-sky-400'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              </div>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                {day.label.split(' ')[0]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** SVG ring donut breaking down live status counts with clickable legend links. */
function StatusDonutChart({ counts = {} }) {
  const segments = [
    { key: 'PENDING', label: 'Pending', color: '#64748b', count: counts.PENDING || 0, to: '/tasks?view=pending' },
    { key: 'IN_PROGRESS', label: 'In progress', color: '#2563eb', count: counts.IN_PROGRESS || 0, to: '/tasks?view=in_progress' },
    { key: 'DELAYED', label: 'Delayed', color: '#e11d48', count: counts.DELAYED || 0, to: '/tasks?view=delayed' },
    { key: 'COMPLETED', label: 'Awaiting approval', color: '#f59e0b', count: counts.COMPLETED || 0, to: '/tasks?view=awaiting_approval' },
    { key: 'REVIEWED', label: 'Completed', color: '#10b981', count: counts.REVIEWED || 0, to: '/tasks?view=completed' },
  ];

  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const arcs = segments
    .filter((s) => s.count > 0)
    .map((s) => {
      const length = (s.count / total) * circumference;
      const arc = {
        ...s,
        dashArray: `${Math.max(0, length - 2)} ${circumference}`,
        dashOffset: -cumulativeOffset,
      };
      cumulativeOffset += length;
      return arc;
    });

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
        <svg viewBox="0 0 100 100" className="h-28 w-28 -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            className="text-slate-100 dark:text-slate-800"
          />
          {arcs.map((arc) => (
            <circle
              key={arc.key}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth="12"
              strokeDasharray={arc.dashArray}
              strokeDashoffset={arc.dashOffset}
              strokeLinecap="round"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{total}</span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Tasks
          </span>
        </div>
      </div>

      <div className="w-full space-y-1.5">
        {segments.map((seg) => (
          <Link
            key={seg.key}
            to={seg.to}
            className="flex items-center justify-between rounded-lg px-2 py-1 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
          >
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              {seg.label}
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {seg.count}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Light/Dark Bento Grid Dashboard for both Admin and Employee panels. */
export default function DashboardPage() {
  const { user, isBoss } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedReportRow, setSelectedReportRow] = useState(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [actingRequestId, setActingRequestId] = useState(null);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await api.get('/dashboard');
      setData(res.data);
      setSelectedReportRow((current) => {
        if (!current) return null;
        const list = res.data?.bossOverview?.employeeDaily || [];
        const targetId = userIdOf(current.user);
        return list.find((r) => userIdOf(r.user) === targetId) || current;
      });
    } catch {
      if (!silent) toast.error('Could not load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useLiveSync(() => {
    loadDashboard({ silent: true });
  });

  const handleRequestAction = async (taskId, action) => {
    setActingRequestId(taskId);
    try {
      await api.patch(`/tasks/${taskId}/request-action`, { action });
      toast.success(action === 'ACCEPT' ? 'Request accepted' : 'Request declined');
      emitSync();
      await loadDashboard({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    } finally {
      setActingRequestId(null);
    }
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    const reportId = selectedReportRow?.report?._id;
    const text = feedbackDraft.trim();
    if (!reportId || !text) return;

    setSendingFeedback(true);
    try {
      await api.post(`/reports/${reportId}/comment`, { comment: text });
      setFeedbackDraft('');
      toast.success('Feedback sent to Employee');
      emitSync();
      await loadDashboard({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send feedback');
    } finally {
      setSendingFeedback(false);
    }
  };

  const activity7Days = useMemo(() => data?.activity7Days || [], [data]);
  const createdSpark = useMemo(() => activity7Days.map((d) => d.created || 0), [activity7Days]);
  const completedSpark = useMemo(() => activity7Days.map((d) => d.completed || 0), [activity7Days]);
  const backlogSpark = useMemo(
    () => activity7Days.map((d) => Math.max(0, (d.created || 0) - (d.completed || 0))),
    [activity7Days]
  );

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-4" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-8" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-4" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-8" />
        </div>
      </div>
    );
  }

  const bossOverview = data?.bossOverview || {};
  const statusCounts = isBoss
    ? bossOverview.allTasksSummary || {}
    : data?.myStatusCounts || {};

  const actionFeedItems = isBoss
    ? [
        ...(bossOverview.pendingTaskRequests || []).map((t) => ({
          id: `req-${t._id}`,
          kind: 'request',
          task: t,
          badge: 'Request',
          badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
          title: t.title,
          meta: `From ${t.assignedBy?.name || 'Employee'} · Due ${t.dueDate ? formatISTDateTime(t.dueDate) : 'No deadline'}`,
        })),
        ...(bossOverview.pendingReviews || []).map((t) => ({
          id: `rev-${t._id}`,
          kind: 'review',
          task: t,
          badge: 'Approve',
          badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
          title: t.title,
          meta: `Completed by ${t.assignedTo?.name || 'Employee'} · Needs Admin review`,
        })),
        ...(bossOverview.pendingRevisions || []).map((t) => ({
          id: `chg-${t._id}`,
          kind: 'revision',
          task: t,
          badge: 'Revision',
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
          title: t.title,
          meta: `${t.assignedTo?.name || 'Employee'} requested due-date change`,
        })),
      ]
    : [];

  const totalActionCount = actionFeedItems.length;
  const employeeDailyRows = bossOverview.employeeDaily || [];
  const submittedLogsCount = employeeDailyRows.filter((r) => r.submitted).length;

  return (
    <div className="space-y-5">
      {/* Row 1: Featured Hero Card + 3 KPI Sparkline Cards */}
      <div className="grid gap-4 xl:grid-cols-12">
        <section className="ins-bento-hero flex flex-col justify-between rounded-2xl p-6 text-white xl:col-span-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-blue-50 backdrop-blur">
                <Sparkles className="h-3 w-3" />
                {isBoss ? 'Admin Workspace' : 'Employee Workspace'}
              </span>
              <h1 className="mt-3 text-xl font-bold tracking-tight text-white">
                {user?.name || 'Workspace'}
              </h1>
              <p className="mt-1 text-xs text-blue-100/90">
                {formatISTDate(new Date())} · Live IST Sync
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadDashboard({ silent: true })}
              title="Refresh live dashboard"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-6 flex items-end justify-between gap-4 border-t border-white/15 pt-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-100/80">
                {isBoss ? 'Pending across team' : 'Tasks due today'}
              </p>
              <p className="mt-0.5 text-3xl font-bold tracking-tight">
                {isBoss ? data?.pendingTasksCount || 0 : (data?.todayTasks || []).length}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Link
                to={isBoss ? '/tasks?view=assigned' : '/tasks?view=today'}
                className="ins-hero-cta inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-blue-700 shadow-sm transition hover:bg-blue-50"
              >
                {isBoss ? 'All tasks' : 'My tasks'}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              {isBoss ? (
                <Link
                  to="/employees?add=1"
                  className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Employee
                </Link>
              ) : (
                <Link
                  to="/schedule"
                  className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Schedule
                </Link>
              )}
            </div>
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-3 xl:col-span-8">
          <Link
            to={isBoss ? '/tasks?view=assigned' : '/tasks?view=my'}
            className="page-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-blue-300 dark:hover:border-blue-700"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isBoss ? 'Team Active Tasks' : 'My Pending Tasks'}
                </p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.pendingTasksCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <ListTodo className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 group-hover:text-blue-600 dark:text-slate-400">
                {isBoss
                  ? `${data?.personalPendingCount || 0} personal active`
                  : `${(data?.todayTasks || []).length} lined up today`}
              </span>
              <MiniSparkline values={createdSpark} stroke="#2563eb" id="spark-active" />
            </div>
          </Link>

          <Link
            to="/tasks?view=awaiting_approval"
            className="page-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-amber-300 dark:hover:border-amber-700"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Awaiting Approval
                </p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.awaitingApprovalCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 group-hover:text-amber-600 dark:text-slate-400">
                {isBoss ? 'Waiting for Admin review' : 'Sent for Admin sign-off'}
              </span>
              <MiniSparkline values={backlogSpark} stroke="#f59e0b" id="spark-approval" />
            </div>
          </Link>

          <Link
            to="/tasks?view=completed"
            className="page-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 dark:hover:border-emerald-700"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isBoss ? 'Team Completed' : 'My Completed'}
                </p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.completedTasksCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 group-hover:text-emerald-600 dark:text-slate-400">
                Approved & closed tasks
              </span>
              <MiniSparkline values={completedSpark} stroke="#10b981" id="spark-done" />
            </div>
          </Link>
        </div>
      </div>

      {/* Row 2: 2 Stacked Quick Cards (left) + 7-Day Task Activity Area Chart (right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
          <Link
            to="/tasks?view=overdue"
            className="page-card flex items-center justify-between gap-4 p-5 transition hover:border-rose-300 dark:hover:border-rose-800"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                Overdue Alert
              </span>
              <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {data?.overdueTasksCount || 0}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isBoss ? 'Overdue across Employees' : 'Your overdue tasks'}
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </span>
          </Link>

          <Link
            to={isBoss ? '/employees' : '/reminders?tab=reminders'}
            className="page-card flex items-center justify-between gap-4 p-5 transition hover:border-sky-300 dark:hover:border-sky-800"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                {isBoss ? 'Daily Summaries' : 'Reminders & EOD'}
              </span>
              <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {isBoss
                  ? `${submittedLogsCount}/${employeeDailyRows.length}`
                  : (data?.upcomingReminders || []).length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isBoss
                  ? 'Employees submitted log today'
                  : `Today EOD: ${data?.todayReportStatus === 'submitted' ? 'Submitted' : 'Pending'}`}
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400">
              {isBoss ? <Users className="h-6 w-6" /> : <Bell className="h-6 w-6" />}
            </span>
          </Link>
        </div>

        <section className="page-card p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Task Activity — Last 7 Days
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBoss
                  ? 'Live workspace throughput created vs. completed (IST)'
                  : 'Your daily assigned and completed task rhythm (IST)'}
              </p>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
              Open Tasks
            </Link>
          </div>
          <ActivityAreaChart series={activity7Days} />
        </section>
      </div>

      {/* Row 3: Primary Data Table (left) + Action / Schedule Feed (right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {isBoss ? (
          <section className="page-card overflow-hidden p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Employees & Daily Summaries
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Workload status and today&apos;s EOD summary per Employee
                </p>
              </div>
              <Link
                to="/employees"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Manage Employees →
              </Link>
            </div>

            {employeeDailyRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No Employees added yet.
                </p>
                <Link
                  to="/employees?add=1"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add First Employee
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                      <th className="pb-2.5 font-semibold">Employee</th>
                      <th className="pb-2.5 font-semibold">Active</th>
                      <th className="pb-2.5 font-semibold">Overdue</th>
                      <th className="pb-2.5 font-semibold">Today&apos;s Log</th>
                      <th className="pb-2.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {employeeDailyRows.map((row) => {
                      const empId = userIdOf(row.user);
                      return (
                        <tr
                          key={empId}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.user?.name}
                            </p>
                            <p className="text-[11px] text-slate-400">{row.user?.email}</p>
                          </td>
                          <td className="py-3 pr-3 font-semibold text-slate-700 dark:text-slate-200">
                            {row.activeTasks}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                row.overdueTasks > 0
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {row.overdueTasks}
                            </span>
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                row.submitted
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {row.submitted ? 'Submitted' : 'Pending'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                to={`/tasks?view=assigned&assignedTo=${empId}`}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Tasks
                              </Link>
                              {row.report ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedReportRow(row)}
                                  className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                                >
                                  Review Log
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="page-card p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  My Tasks Today
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Active tasks scheduled or due today (IST)
                </p>
              </div>
              <Link
                to="/tasks?view=today"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                View all tasks →
              </Link>
            </div>

            {(data?.todayTasks || []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No tasks lined up for today.
                </p>
                <Link
                  to="/tasks"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Open Tasks Workspace
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(data?.todayTasks || []).slice(0, 6).map((task) => {
                  const shownStatus = displayTaskStatus(task);
                  return (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3.5 py-2.5 transition hover:border-blue-300 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Due {task.dueDate ? formatISTDateTime(task.dueDate) : 'No deadline'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${priorityClass(
                            task.priority
                          )}`}
                        >
                          {task.priority}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${displayStatusClass(
                            shownStatus
                          )}`}
                        >
                          {shownStatus}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Right Feed: Needs Your Action (Admin) or Schedule & Reminders (Employee) */}
        {isBoss ? (
          <section className="page-card p-5 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Needs Your Action
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Requests, completions awaiting sign-off, and due-date revisions
                </p>
              </div>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-blue-600">
                {totalActionCount}
              </span>
            </div>

            {actionFeedItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  All caught up
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  No pending requests, approvals, or date revisions right now.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {actionFeedItems.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200/80 p-3 transition hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.badgeClass}`}
                        >
                          {item.badge}
                        </span>
                        <Link
                          to={`/tasks/${item.task._id}`}
                          className="mt-1 block truncate text-xs font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                        >
                          {item.title}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.meta}
                        </p>
                      </div>
                      {item.kind === 'request' ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={actingRequestId === item.task._id}
                            onClick={() => handleRequestAction(item.task._id, 'ACCEPT')}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                            title="Accept request"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={actingRequestId === item.task._id}
                            onClick={() => handleRequestAction(item.task._id, 'REJECT')}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
                            title="Decline request"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/tasks/${item.task._id}`)}
                          className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="page-card p-5 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Schedule & Reminders
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Today&apos;s timeline and upcoming follow-ups (IST)
                </p>
              </div>
              <Link
                to="/schedule"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Calendar →
              </Link>
            </div>

            {(data?.todaySchedule || []).length === 0 && (data?.upcomingReminders || []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                <Calendar className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  No schedule blocks or active reminders
                </p>
                <Link
                  to="/reminders?tab=reminders"
                  className="mt-2 inline-block text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Create a reminder →
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(data?.todaySchedule || []).slice(0, 3).map((ev) => (
                  <Link
                    key={ev._id}
                    to="/schedule"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2.5 text-xs transition hover:border-blue-300 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatISTTime(ev.startAt)} – {formatISTTime(ev.endAt)} · {ev.type}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      Today
                    </span>
                  </Link>
                ))}
                {(data?.upcomingReminders || []).slice(0, 3).map((rem) => (
                  <Link
                    key={rem._id}
                    to="/reminders?tab=reminders"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2.5 text-xs transition hover:border-amber-300 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {rem.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatISTDateTime(rem.remindAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      Reminder
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Row 4: 3 Bottom Overview Cards */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="page-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              7-Day Completion Overview
            </h2>
            <ClipboardList className="h-4 w-4 text-slate-400" />
          </div>
          <CompletionBarChart series={activity7Days} />
        </section>

        <section className="page-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Task Status Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click a status to filter tasks
              </p>
            </div>
          </div>
          <StatusDonutChart counts={statusCounts} />
        </section>

        <div className="lg:col-span-4">
          {isBoss ? (
            <section className="page-card flex h-full flex-col justify-between p-5">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      My Day & Schedule
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Meetings, next block & personal tasks
                    </p>
                  </div>
                  <Link
                    to="/schedule"
                    className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Open →
                  </Link>
                </div>

                {data?.nextScheduledEvent ? (
                  <div className="mb-3 rounded-xl border border-blue-200/80 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/30">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                      Up Next
                    </p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {data.nextScheduledEvent.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {formatISTDateTime(data.nextScheduledEvent.startAt)}
                    </p>
                  </div>
                ) : null}

                <div className="space-y-2">
                  {(data?.todayTasks || []).slice(0, 3).map((t) => (
                    <Link
                      key={t._id}
                      to={`/tasks/${t._id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 px-3 py-2 text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {t.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {t.dueDate ? formatISTTime(t.dueDate) : 'Today'}
                      </span>
                    </Link>
                  ))}
                  {(data?.todayTasks || []).length === 0 && !data?.nextScheduledEvent ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                      No meetings or personal tasks due today.
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <Link
                  to="/tasks?view=personal"
                  className="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300"
                >
                  Personal tasks ({data?.personalPendingCount || 0})
                </Link>
                <Link
                  to="/reminders?tab=reminders"
                  className="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300"
                >
                  Reminders ({(data?.upcomingReminders || []).length})
                </Link>
              </div>
            </section>
          ) : (
            <DashboardDailySummary onSaved={() => loadDashboard({ silent: true })} />
          )}
        </div>
      </div>

      {/* Admin Daily Summary Review & Feedback Modal */}
      {isBoss && selectedReportRow?.report ? (
        <div
          className="ins-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedReportRow(null)}
        >
          <div
            className="ins-modal-panel w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {selectedReportRow.user?.name} — Daily Work Summary
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {roleLabel(selectedReportRow.user?.role)} · Updated{' '}
                  {formatISTDateTime(selectedReportRow.report.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReportRow(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] space-y-3 overflow-y-auto pr-1 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Completed today</p>
                <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                  {selectedReportRow.report.completedWork || '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Pending / carry-forward</p>
                <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                  {selectedReportRow.report.pendingWork || '—'}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Blockers</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {selectedReportRow.report.blockers || 'None reported'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Plan for next working day</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {selectedReportRow.report.tomorrowPlan || '—'}
                  </p>
                </div>
              </div>
              {selectedReportRow.report.additionalNotes ? (
                <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Additional notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {selectedReportRow.report.additionalNotes}
                  </p>
                </div>
              ) : null}

              {(selectedReportRow.report.bossComments || []).length > 0 ? (
                <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Admin Feedback</p>
                  {selectedReportRow.report.bossComments.map((c, idx) => (
                    <div
                      key={c._id || idx}
                      className="rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 dark:border-blue-900 dark:bg-blue-950/40"
                    >
                      <p className="text-slate-800 dark:text-slate-200">{c.comment}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {formatISTDateTime(c.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <form onSubmit={handleSendFeedback} className="mt-4 flex gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <input
                type="text"
                value={feedbackDraft}
                onChange={(e) => setFeedbackDraft(e.target.value)}
                placeholder="Write Admin feedback on today's work..."
                className="ins-field"
              />
              <button
                type="submit"
                disabled={sendingFeedback || !feedbackDraft.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
