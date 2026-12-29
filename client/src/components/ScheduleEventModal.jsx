import { useEffect } from 'react';
import { X } from 'lucide-react';
import ScheduleEventForm from './ScheduleEventForm';
import { formatISTDate } from '../utils/dateUtils';

const ScheduleEventModal = ({
  open,
  event,
  defaultDate,
  prefill = null,
  existingEvents = [],
  canTogglePrivate = true,
  onClose,
  onSaved,
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="ins-modal-overlay bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={event ? 'Edit schedule item' : 'New schedule item'}
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget) onClose?.();
      }}
    >
      <div className="ins-modal-panel max-h-[92dvh] sm:max-w-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {event ? 'Edit schedule item' : 'New schedule item'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {defaultDate ? `${formatISTDate(defaultDate)} · ` : ''}All times are in IST.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4">
          <ScheduleEventForm
            event={event}
            defaultDate={defaultDate}
            prefill={prefill}
            existingEvents={existingEvents}
            canTogglePrivate={canTogglePrivate}
            onSaved={onSaved}
            onCancel={onClose}
            compact
          />
        </div>
      </div>
    </div>
  );
};

export default ScheduleEventModal;
