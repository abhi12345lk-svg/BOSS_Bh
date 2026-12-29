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
  handleRequestAction,
  cancelTask,
  deleteTask,
  addAttachments,
  addComment,
  updateCompletionNotes,
} = require('../controllers/taskController');

const { validateObjectIdParam } = require('../middleware/validateObjectId');

const router = express.Router();
const taskId = validateObjectIdParam('id');

router.use(authMiddleware);

router.get('/', listTasks);
router.post('/', createTask);
router.get('/:id', taskId, getTask);
router.put('/:id', taskId, updateTask);
router.post('/:id/attachments', taskId, uploadTaskFiles, addAttachments);
router.post('/:id/comments', taskId, addComment);
router.patch('/:id/completion-notes', taskId, updateCompletionNotes);
router.patch('/:id/status', taskId, updateTaskStatus);
router.patch('/:id/revised-due', taskId, authorizeRoles('BOSS'), handleRevisedDue);
router.patch('/:id/request-action', taskId, authorizeRoles('BOSS'), handleRequestAction);
router.patch('/:id/cancel', taskId, cancelTask);
router.delete('/:id', taskId, authorizeRoles('BOSS'), deleteTask);

module.exports = router;
