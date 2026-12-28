import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildMonthCalendarCells,
  formatMonthTitle,
  shiftMonthKey,
  toISTDateKey,
} from '../utils/dateUtils';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ScheduleMonthCalendar = ({ monthKey, selectedDate, busyDates, onMonthChange, onSelectDate }) => {
  const busySet = new Set(busyDates || []);
  const todayKey = toISTDateKey();
  const cells = buildMonthCalendarCells(monthKey);

  return (
    <div className="ins-schedule-calendar ins-schedule-calendar-compact">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => onMonthChange(shiftMonthKey(monthKey, -1))}
          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
        >
          <ChevronLeft size={17} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">{formatMonthTitle(monthKey)}</h2>
          {selectedDate !== todayKey ? (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Today
            </button>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => onMonthChange(shiftMonthKey(monthKey, 1))}
          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
        >
          <ChevronRight size={17} />
        </button>
      </div>

      <p className="mt-1.5 text-center text-[11px] text-slate-500">IST · click a day for agenda</p>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
        {weekdays.map((label) => (
          <div key={label} className="py-0.5">
            {label.slice(0, 3)}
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

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => onSelectDate(cell.dateKey)}
              className={`ins-schedule-day ${isSelected ? 'ins-schedule-day-selected' : ''} ${
                isToday ? 'ins-schedule-day-today' : ''
              }`}
            >
              <span>{cell.day}</span>
              {hasEvents ? <span className="ins-schedule-day-dot" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ScheduleMonthCalendar;
