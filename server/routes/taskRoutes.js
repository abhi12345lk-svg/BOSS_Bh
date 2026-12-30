const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { uploadTaskFiles } = require('../middleware/uploadMiddleware');
const {
  listTasks,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  handleRevisedDue,
  cancelTask,
  deleteTask,
  addAttachments,
  addComment,
  updateCompletionNotes,
  addWorkLog,
  updateWorkLog,
  deleteWorkLog,
} = require('../controllers/taskController');

const { validateObjectIdParam } = require('../middleware/validateObjectId');

const router = express.Router();
const taskId = validateObjectIdParam('id');
const workLogId = validateObjectIdParam('logId');

router.use(authMiddleware);

router.get('/', listTasks);
router.post('/', createTask);
router.get('/:id', taskId, getTask);
router.put('/:id', taskId, updateTask);
router.post('/:id/attachments', taskId, uploadTaskFiles, addAttachments);
router.post('/:id/comments', taskId, addComment);
router.post('/:id/work-logs', taskId, addWorkLog);
router.patch('/:id/work-logs/:logId', taskId, workLogId, updateWorkLog);
router.delete('/:id/work-logs/:logId', taskId, workLogId, deleteWorkLog);
router.patch('/:id/completion-notes', taskId, updateCompletionNotes);
router.patch('/:id/status', taskId, updateTaskStatus);
router.patch('/:id/revised-due', taskId, authorizeRoles('BOSS'), handleRevisedDue);
router.patch('/:id/cancel', taskId, cancelTask);
router.delete('/:id', taskId, authorizeRoles('BOSS'), deleteTask);

module.exports = router;
