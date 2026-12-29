import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildMonthCalendarCells,
  formatMonthTitle,
  shiftMonthKey,
  toISTDateKey,
} from '../utils/dateUtils';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ScheduleMonthCalendar = ({
  monthKey,
  selectedDate,
  busyDates,
  busyTaskDates,
  onMonthChange,
  onSelectDate,
}) => {
  const busySet = new Set(busyDates || []);
  const busyTaskSet = new Set(busyTaskDates || []);
  const todayKey = toISTDateKey();
  const cells = buildMonthCalendarCells(monthKey);

  return (
    <div className="ins-schedule-calendar ins-schedule-calendar-compact">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => onMonthChange(shiftMonthKey(monthKey, -1))}
          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronLeft size={17} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {formatMonthTitle(monthKey)}
          </h2>
          {selectedDate !== todayKey ? (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Today
            </button>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => onMonthChange(shiftMonthKey(monthKey, 1))}
          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronRight size={17} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
        {weekdays.map((label) => (
          <div key={label} className="py-0.5">
            {label}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((cell) => {
          if (cell.type === 'pad') {
            return <div key={cell.key} className="ins-schedule-day-pad" aria-hidden />;
          }

          const isSelected = cell.dateKey === selectedDate;
          const isToday = cell.dateKey === todayKey;
          const hasEvents = busySet.has(cell.dateKey);
          const hasTasks = busyTaskSet.has(cell.dateKey);
          const titleParts = [cell.dateKey];
          if (hasEvents && hasTasks) titleParts.push('Has events and tasks due');
          else if (hasEvents) titleParts.push('Has events');
          else if (hasTasks) titleParts.push('Has tasks due');

          return (
            <button
              key={cell.dateKey}
              type="button"
              title={titleParts.join(' · ')}
              onClick={() => onSelectDate(cell.dateKey)}
              className={`ins-schedule-day ${isSelected ? 'ins-schedule-day-selected' : ''} ${
                isToday && !isSelected ? 'ins-schedule-day-today font-semibold' : ''
              }`}
            >
              <span>{cell.day}</span>
              {hasEvents || hasTasks ? (
                <span className="ins-schedule-day-dots" aria-hidden>
                  {hasEvents ? <span className="ins-schedule-day-dot" /> : null}
                  {hasTasks ? <span className="ins-schedule-day-task-dot" /> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ScheduleMonthCalendar;
