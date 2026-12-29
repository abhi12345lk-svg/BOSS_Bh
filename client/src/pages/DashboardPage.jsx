import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  ListTodo,
  Plus,
  RefreshCw,
  Send,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardDailySummary from '../components/DashboardDailySummary';
import { useLiveSync, emitSync } from '../hooks/useLiveSync';
import { formatISTDate, formatISTDateTime, formatISTTime } from '../utils/dateUtils';
import {
  displayStatusClass,
  displayTaskStatus,
  priorityClass,
  roleLabel,
  userIdOf,
} from '../utils/taskUi';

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

const formatActiveBreakdown = (counts = {}) => {
  const p = counts.PENDING || 0;
  const ip = counts.IN_PROGRESS || 0;
  const d = counts.DELAYED || 0;
  if (p + ip + d === 0) return 'No active tasks';
  const parts = [];
  if (p > 0) parts.push(`${p} pending`);
  if (ip > 0) parts.push(`${ip} active`);
  if (d > 0) parts.push(`${d} delayed`);
  return parts.join(' · ');
};

/** 7-day interactive SVG area chart driven directly by real IST `activity7Days`. */
function ActivityAreaChart({ series = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const safeSeries = series.length
    ? series
    : [{ dateKey: 'today', label: 'Today', created: 0, completed: 0 }];

  const width = 440;
  const height = 185;
  const padL = 28;
  const padR = 16;
  const padT = 14;
  const padB = 28;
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
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Created
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Submitted / Done
          </span>
        </div>
        {activePoint ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {activePoint.label}:{' '}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {activePoint.created}
            </span>{' '}
            /
            <span className="ml-1 font-semibold text-emerald-600 dark:text-emerald-400">
              {activePoint.completed}
            </span>
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">IST</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-44 w-full overflow-visible"
        role="img"
        aria-label="Task activity over the last 7 days"
      >
        <defs>
          <linearGradient id="areaCreated" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="areaCompleted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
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
                x={padL - 6}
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
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d={completedLine}
          fill="none"
          stroke="#10b981"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {safeSeries.map((day, idx) => {
          const [cx, cyCreated] = createdPts[idx];
          const [, cyCompleted] = completedPts[idx];
          const isHovered = hoveredIdx === idx;
          const isEdge = idx === 0 || idx === safeSeries.length - 1;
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
                r={isHovered ? 4.5 : 3}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={cx}
                cy={cyCompleted}
                r={isHovered ? 4.5 : 3}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[9.5px] font-medium dark:fill-slate-400"
              >
                {isEdge ? day.label : day.label.split(' ')[0]}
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

/** SVG ring donut breaking down real task statuses with clickable links into `/tasks`. */
function StatusDonutChart({ counts = {} }) {
  const segments = [
    { key: 'PENDING', label: 'Pending', color: '#64748b', count: counts.PENDING || 0, to: '/tasks?view=pending' },
    { key: 'IN_PROGRESS', label: 'In progress', color: '#2563eb', count: counts.IN_PROGRESS || 0, to: '/tasks?view=in_progress' },
    { key: 'DELAYED', label: 'Delayed', color: '#e11d48', count: counts.DELAYED || 0, to: '/tasks?view=delayed' },
    { key: 'COMPLETED', label: 'Awaiting approval', color: '#f59e0b', count: counts.COMPLETED || 0, to: '/tasks?view=awaiting_approval' },
    { key: 'REVIEWED', label: 'Completed', color: '#10b981', count: counts.REVIEWED || 0, to: '/tasks?view=completed' },
  ];

  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const radius = 38;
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
      <div className="relative flex h-26 w-26 shrink-0 items-center justify-center">
        <svg viewBox="0 0 100 100" className="h-26 w-26 -rotate-90">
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

      <div className="w-full space-y-1">
        {segments.map((seg) => (
          <Link
            key={seg.key}
            to={seg.to}
            className="flex items-center justify-between rounded-lg px-2 py-1 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800/70"
          >
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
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

/** Module-aligned Dashboard for Admin and Employee panels. */
export default function DashboardPage() {
  const { user, isBoss } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedReportRow, setSelectedReportRow] = useState(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [remindingId, setRemindingId] = useState(null);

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

  const handleRemindDailyReport = async (emp) => {
    const empId = userIdOf(emp);
    if (!empId) return;
    setRemindingId(empId);
    try {
      const res = await api.post(`/reports/remind/${empId}`);
      toast.success(res.data?.message || `Reminder sent to ${emp.name}`);
      emitSync();
      await loadDashboard({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send daily report reminder');
    } finally {
      setRemindingId(null);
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

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 xl:col-span-4" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 xl:col-span-8" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-7" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:col-span-5" />
        </div>
      </div>
    );
  }

  const bossOverview = data?.bossOverview || {};
  const statusCounts = isBoss
    ? bossOverview.allTasksSummary || {}
    : data?.myStatusCounts || {};

  const activeBreakdownText = formatActiveBreakdown(
    isBoss ? data?.teamStatusCounts : data?.myStatusCounts
  );

  const actionFeedItems = isBoss
    ? [
        ...(bossOverview.pendingReviews || []).map((t) => ({
          id: `rev-${t._id}`,
          kind: 'review',
          task: t,
          badge: 'Approve',
          badgeClass:
            'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
          title: t.title,
          meta: `Completed by ${t.assignedTo?.name || 'Employee'} · Waiting Admin review`,
        })),
        ...(bossOverview.pendingRevisions || []).map((t) => ({
          id: `chg-${t._id}`,
          kind: 'revision',
          task: t,
          badge: 'Revision',
          badgeClass:
            'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
          title: t.title,
          meta: `${t.assignedTo?.name || 'Employee'} requested due-date change`,
        })),
      ]
    : [];

  const totalActionCount = actionFeedItems.length;
  const employeeDailyRows = bossOverview.employeeDaily || [];
  const submittedLogsCount = employeeDailyRows.filter((r) => r.submitted).length;

  // Deduplicate nextScheduledEvent from todaySchedule list so no meeting displays twice
  const nextEventId = data?.nextScheduledEvent?._id ? String(data.nextScheduledEvent._id) : null;
  const otherTodaySchedule = (data?.todaySchedule || []).filter(
    (ev) => !nextEventId || String(ev._id) !== nextEventId
  );

  const reminderCount = data?.upcomingRemindersCount ?? (data?.upcomingReminders || []).length;
  const todayTasks = data?.todayTasks || [];
  const currentUserId = userIdOf(user);

  return (
    <div className="space-y-5">
      {/* Row 1: Role Workspace Hero + 4 Distinct Module-Aligned KPI Cards */}
      <div className="grid gap-4 xl:grid-cols-12">
        <section className="ins-bento-hero flex flex-col justify-between rounded-2xl p-5 text-white sm:p-6 xl:col-span-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-100/90">
                {isBoss ? 'Admin Panel' : 'Employee Panel'}
              </p>
              <h1 className="mt-1.5 truncate text-xl font-bold tracking-tight text-white">
                {user?.name || 'Workspace'}
              </h1>
              <p className="mt-1 text-xs text-blue-100/85">
                {formatISTDate(new Date())} · IST
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadDashboard({ silent: true })}
              title="Refresh dashboard"
              aria-label="Refresh dashboard"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-100/80">
                {isBoss ? 'Needs your action' : 'Tasks due / active today'}
              </p>
              <p className="mt-0.5 text-3xl font-bold tracking-tight">
                {isBoss ? totalActionCount : todayTasks.length}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                to={isBoss ? '/tasks?new=1' : '/tasks?view=today'}
                className="ins-hero-cta inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-blue-700 shadow-sm transition hover:bg-blue-50"
              >
                {isBoss ? (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    New Task
                  </>
                ) : (
                  <>
                    Today&apos;s Tasks
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </>
                )}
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
                  to="/tasks?new=1"
                  className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Task
                </Link>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 xl:col-span-8">
          <Link
            to={isBoss ? '/tasks?view=assigned' : '/tasks?view=my'}
            className="page-card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-blue-300 dark:hover:border-blue-700 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isBoss ? 'Team Active Tasks' : 'My Active Tasks'}
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.pendingTasksCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <ListTodo className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 group-hover:text-blue-600 dark:text-slate-400">
              {activeBreakdownText}
            </p>
          </Link>

          <Link
            to="/tasks?view=awaiting_approval"
            className="page-card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-amber-300 dark:hover:border-amber-700 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Awaiting Approval
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.awaitingApprovalCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 group-hover:text-amber-600 dark:text-slate-400">
              {isBoss ? 'Employee completions to review' : 'Sent for Admin sign-off'}
            </p>
          </Link>

          <Link
            to="/tasks?view=overdue"
            className="page-card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-rose-300 dark:hover:border-rose-700 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isBoss ? 'Team Overdue' : 'My Overdue'}
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.overdueTasksCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 group-hover:text-rose-600 dark:text-slate-400">
              {isBoss ? 'Active tasks past deadline' : 'Tasks past due date'}
            </p>
          </Link>

          <Link
            to="/tasks?view=completed"
            className="page-card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-emerald-300 dark:hover:border-emerald-700 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isBoss ? 'Team Completed' : 'My Completed'}
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {data?.completedTasksCount || 0}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 group-hover:text-emerald-600 dark:text-slate-400">
              {isBoss ? 'Approved & finished Employee tasks' : 'Finished tasks'}
            </p>
          </Link>
        </div>
      </div>

      {/* Row 2: Role-Specific Core Workflow Modules */}
      <div className="grid gap-4 lg:grid-cols-12">
        {isBoss ? (
          <>
            <section className="page-card overflow-hidden p-5 lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Employees &amp; Daily Reports
                    </h2>
                    {employeeDailyRows.length > 0 ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {submittedLogsCount}/{employeeDailyRows.length} submitted today
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Workload per Employee and today&apos;s daily report ({data?.todayKey} IST)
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
                  <p className="mt-1 text-xs text-slate-400">
                    Add your Employees to assign tasks and track their daily reports.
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
                <div className="max-h-[22rem] overflow-auto">
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead className="sticky top-0 bg-white dark:bg-[#111827]">
                      <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                        <th className="pb-2.5 font-semibold">Employee</th>
                        <th className="pb-2.5 font-semibold">Active</th>
                        <th className="pb-2.5 font-semibold">Done</th>
                        <th className="pb-2.5 font-semibold">Overdue</th>
                        <th className="pb-2.5 font-semibold">Daily Report</th>
                        <th className="pb-2.5 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {employeeDailyRows.map((row) => {
                        const empId = userIdOf(row.user);
                        const alreadyReminded = Boolean(row.remindedToday);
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
                            <td className="py-3 pr-3 font-semibold text-emerald-700 dark:text-emerald-400">
                              {row.completedTasks}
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
                                {row.submitted ? 'Submitted' : 'Not submitted'}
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
                                    Review Report
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={remindingId === empId || alreadyReminded}
                                    onClick={() => handleRemindDailyReport(row.user)}
                                    title={
                                      alreadyReminded
                                        ? 'Reminder already sent today'
                                        : "Send reminder to submit today's daily report"
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                  >
                                    <Bell className="h-3 w-3" />
                                    {remindingId === empId ? 'Sending…' : alreadyReminded ? 'Reminded' : 'Remind'}
                                  </button>
                                )}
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

            <section className="page-card p-5 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Needs Your Action
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Completions awaiting sign-off &amp; due-date revisions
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
                    No pending approvals or due-date revisions right now.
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
                        <button
                          type="button"
                          onClick={() => navigate(`/tasks/${item.task._id}`)}
                          className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                  {actionFeedItems.length > 5 ? (
                    <Link
                      to="/tasks?view=awaiting_approval"
                      className="block pt-1 text-right text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      View all ({actionFeedItems.length}) →
                    </Link>
                  ) : null}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <section className="page-card p-5 lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    My Tasks Today
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active tasks scheduled, due today, or overdue (IST)
                  </p>
                </div>
                <Link
                  to="/tasks?view=today"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  View all tasks →
                </Link>
              </div>

              {todayTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No tasks due or active today.
                  </p>
                  <Link
                    to="/tasks?new=1"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create New Task
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {todayTasks.slice(0, 6).map((task) => {
                    const isSelf =
                      userIdOf(task.assignedBy) === currentUserId &&
                      userIdOf(task.assignedTo) === currentUserId;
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
                            {isSelf ? 'My personal' : `From ${task.assignedBy?.name || 'Admin'}`} · Due{' '}
                            {task.dueAt ? formatISTDateTime(task.dueAt) : 'No deadline'}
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
                              task
                            )}`}
                          >
                            {displayTaskStatus(task)}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                  {todayTasks.length > 6 ? (
                    <Link
                      to="/tasks?view=today"
                      className="block pt-1 text-right text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      View all ({todayTasks.length}) →
                    </Link>
                  ) : null}
                </div>
              )}
            </section>

            <div className="lg:col-span-5">
              <DashboardDailySummary onSaved={() => loadDashboard({ silent: true })} />
            </div>
          </>
        )}
      </div>

      {/* Row 3: Analytics + Status Breakdown + Schedule, Personal Tasks & Reminders */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="page-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                7-Day Task Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBoss ? 'Team & personal tasks (IST)' : 'Your tasks (IST)'}
              </p>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <TrendingUp className="h-3 w-3 text-blue-600" />
              Tasks
            </Link>
          </div>
          <ActivityAreaChart series={activity7Days} />
        </section>

        <section className="page-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Task Status Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBoss
                  ? 'All active & finished tasks (incl. personal)'
                  : 'Click any status to filter in Tasks'}
              </p>
            </div>
          </div>
          <StatusDonutChart counts={statusCounts} />
        </section>

        <section className="page-card flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isBoss ? 'My Day & Reminders' : 'Schedule & Reminders'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBoss
                    ? 'Your schedule, personal tasks & reminders (IST)'
                    : "Today's blocks & upcoming follow-ups (IST)"}
                </p>
              </div>
              <Link
                to="/schedule"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Calendar →
              </Link>
            </div>

            {data?.nextScheduledEvent ? (
              <Link
                to="/schedule"
                className="mb-2.5 block rounded-xl border border-blue-200/80 bg-blue-50/70 p-2.5 transition hover:border-blue-300 dark:border-blue-900 dark:bg-blue-950/30"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Up Next · {data.nextScheduledEvent.eventType || 'EVENT'}
                </p>
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {data.nextScheduledEvent.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {formatISTDateTime(data.nextScheduledEvent.startAt)}
                </p>
              </Link>
            ) : null}

            <div className="space-y-2">
              {otherTodaySchedule.slice(0, 2).map((ev) => (
                <Link
                  key={ev._id}
                  to="/schedule"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs transition hover:border-blue-300 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatISTTime(ev.startAt)} – {formatISTTime(ev.endAt)} · {ev.eventType || 'EVENT'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    Today
                  </span>
                </Link>
              ))}

              {isBoss && todayTasks.length > 0
                ? todayTasks.slice(0, 2).map((task) => (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs transition hover:border-blue-300 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {task.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Personal · Due {task.dueAt ? formatISTTime(task.dueAt) : 'No deadline'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${displayStatusClass(
                          task
                        )}`}
                      >
                        {displayTaskStatus(task)}
                      </span>
                    </Link>
                  ))
                : null}

              {(data?.upcomingReminders || []).slice(0, 2).map((rem) => (
                <Link
                  key={rem._id}
                  to="/reminders?tab=reminders"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs transition hover:border-amber-300 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {rem.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatISTDateTime(rem.remindAt)}
                    </p>
                  </div>
                  <Bell className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                </Link>
              ))}

              {otherTodaySchedule.length === 0 &&
              (!isBoss || todayTasks.length === 0) &&
              (data?.upcomingReminders || []).length === 0 &&
              !data?.nextScheduledEvent ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
                  <Calendar className="mx-auto h-5 w-5 text-slate-400" />
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    No schedule items or reminders right now.
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            {isBoss ? (
              <Link
                to="/tasks?view=personal"
                className="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300"
              >
                My personal ({data?.personalPendingCount || 0})
              </Link>
            ) : (
              <Link
                to="/schedule"
                className="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300"
              >
                Open Schedule →
              </Link>
            )}
            <Link
              to="/reminders?tab=reminders"
              className="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300"
            >
              My reminders ({reminderCount})
            </Link>
          </div>
        </section>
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
                    {selectedReportRow.user?.name} — Daily Report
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
