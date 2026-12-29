import { userIdOf } from '../utils/taskUi';

const TaskActions = ({
  task,
  user,
  isBoss,
  onStatusPrompt,
  onCancel,
  onRequestAction,
  compact = false,
  mobileGrid = false,
}) => {
  const currentUserId = userIdOf(user);
  const assignedToId = userIdOf(task.assignedTo);
  const assignedById = userIdOf(task.assignedBy);
  const isAssignee = assignedToId === currentUserId;
  const isSelfPersonal = assignedById === currentUserId && assignedToId === currentUserId;
  const pendingRequest = task.isRequest && task.requestStatus === 'PENDING';
  const isPendingOwnRequest = pendingRequest && assignedById === currentUserId && !isBoss;
  const buttonClass = compact
    ? `inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${
        mobileGrid ? 'w-full lg:w-auto' : ''
      }`
    : 'ins-touch-btn inline-flex w-full items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:w-auto';

  if (task.status === 'CANCELLED' || task.isArchived) {
    return null;
  }

  const employeeWorkflow = !isBoss || (isAssignee && !isSelfPersonal);

  return (
    <div
      className={
        mobileGrid
          ? 'grid grid-cols-2 gap-2 max-lg:grid lg:flex lg:flex-wrap'
          : 'flex flex-col gap-2 lg:flex-row lg:flex-wrap'
      }
    >
      {isBoss && pendingRequest && (
        <>
          <button type="button" className={buttonClass} onClick={() => onRequestAction(task, 'ACCEPT')}>
            Accept
          </button>
          <button type="button" className={buttonClass} onClick={() => onRequestAction(task, 'REJECT')}>
            Reject
          </button>
        </>
      )}

      {!pendingRequest && isAssignee && ['PENDING', 'DELAYED'].includes(task.status) && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'IN_PROGRESS')}>
          {task.status === 'DELAYED' ? 'Resume' : 'Start'}
        </button>
      )}

      {!pendingRequest && isAssignee && ['PENDING', 'IN_PROGRESS', 'DELAYED'].includes(task.status) && (
        <>
          {['IN_PROGRESS', 'DELAYED'].includes(task.status) && (
            <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'COMPLETED')}>
              {employeeWorkflow ? 'Submit' : 'Complete'}
            </button>
          )}
          {employeeWorkflow && task.status !== 'DELAYED' && (
            <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'DELAYED')}>
              Unable / delayed
            </button>
          )}
        </>
      )}

      {!pendingRequest && isBoss && isSelfPersonal && task.status === 'PENDING' && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'COMPLETED')}>
          Complete
        </button>
      )}

      {(isBoss || isSelfPersonal || isPendingOwnRequest) && task.status !== 'REVIEWED' && (
        <button type="button" className={buttonClass} onClick={() => onCancel(task)}>
          Cancel
        </button>
      )}
    </div>
  );
};

export default TaskActions;