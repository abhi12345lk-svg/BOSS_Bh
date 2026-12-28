import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { istLocalToIso } from '../utils/dateUtils';

const titles = {
  IN_PROGRESS: 'Start task',
  COMPLETED: 'Submit for approval',
  DELAYED: 'Report delay',
};

const StatusUpdateModal = ({ open, status, onClose, onSubmit, submitting }) => {
  const [remark, setRemark] = useState('');
  const [expectedAt, setExpectedAt] = useState('');

  useEffect(() => {
    if (open) {
      setRemark('');
      setExpectedAt('');
    }
  }, [open, status]);

  if (!open || !status) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const payload = { status, remark };
    if (status === 'DELAYED') {
      payload.expectedCompletionAt = istLocalToIso(expectedAt);
    }
    if (status === 'COMPLETED') {
      payload.completionNotes = remark;
    }
    await onSubmit(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4 py-6">
      <div className="w-full max-w-md border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{titles[status] || 'Update status'}</h2>
            <p className="mt-1 text-sm text-slate-500">Remarks are saved in task history.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-500 hover:text-slate-900">
            <X size={18} />
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          {status === 'DELAYED' && (
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Expected completion (IST)</span>
              <input
                type="datetime-local"
                value={expectedAt}
                onChange={(event) => setExpectedAt(event.target.value)}
                required
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">
              {status === 'COMPLETED' ? 'Completion remark' : status === 'DELAYED' ? 'Reason for delay' : 'Progress remark'}
            </span>
            <textarea
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
              rows={4}
              required
              className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              placeholder="Explain what is done, blocked, or planned next"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? 'Saving…' : 'Save update'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default StatusUpdateModal;