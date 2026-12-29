import { X } from 'lucide-react';
import ScheduleEventForm from './ScheduleEventForm';

const ScheduleEventModal = ({ open, event, defaultDate, prefill = null, canTogglePrivate = true, onClose, onSaved }) => {
  if (!open) return null;

  return (
    <div className="ins-modal-overlay bg-slate-900/40 lg:hidden">
      <div className="ins-modal-panel max-h-[90vh] max-w-xl overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {event ? 'Edit schedule item' : 'Add schedule item'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">Times are entered in IST.</p>
          </div>
          <button type="button" className="text-slate-500 hover:text-slate-900" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="mt-5">
          <ScheduleEventForm
            event={event}
            defaultDate={defaultDate}
            prefill={prefill}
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
