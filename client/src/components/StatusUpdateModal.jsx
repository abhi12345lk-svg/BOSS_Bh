import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { istLocalToIso } from '../utils/dateUtils';

const titles = {
  IN_PROGRESS: 'Start task',
  COMPLETED: 'Submit for approval',
  DELAYED: 'Report delay',
  SEND_BACK: 'Send back for more work',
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
    if (status === 'SEND_BACK') {
      await onSubmit({ sendBack: true, adminFeedback: remark });
      return;
    }

    const payload = { status, remark };
    if (status === 'DELAYED') {
      const expectedIso = istLocalToIso(expectedAt);
      if (!expectedIso || new Date(expectedIso) <= new Date()) {
        toast.error('Expected completion date & time must be in the future (IST)');
        return;
      }
      payload.expectedCompletionAt = expectedIso;
    }
    if (status === 'COMPLETED') {
      payload.completionNotes = remark;
    }
    await onSubmit(payload);
  };

  return (
    <div className="ins-modal-overlay bg-slate-900/40">
      <div className="ins-modal-panel">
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
                className="ins-field"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">
              {status === 'COMPLETED'
                ? 'Completion remark'
                : status === 'DELAYED'
                  ? 'Reason for delay'
                  : status === 'SEND_BACK'
                    ? 'Feedback for Business Head'
                    : 'Progress remark'}
            </span>
            <textarea
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
              rows={4}
              required
              className="ins-field min-h-[6rem] resize-y"
              placeholder={
                status === 'SEND_BACK'
                  ? 'Explain what needs to be updated before approval'
                  : 'Explain what is done, blocked, or planned next'
              }
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="ins-btn-primary ins-touch-btn disabled:opacity-60"
          >
            {submitting ? 'Saving…' : status === 'SEND_BACK' ? 'Send back' : 'Save update'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default StatusUpdateModal;
