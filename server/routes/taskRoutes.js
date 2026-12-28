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
  addAttachments,
  addComment,
  updateCompletionNotes,
} = require('../controllers/taskController');

const router = express.Router();

router.use(authMiddleware);

router.get('/', listTasks);
router.post('/', createTask);
router.get('/:id', getTask);
router.put('/:id', updateTask);
router.post('/:id/attachments', uploadTaskFiles, addAttachments);
router.post('/:id/comments', addComment);
router.patch('/:id/completion-notes', updateCompletionNotes);
router.patch('/:id/status', updateTaskStatus);
router.patch('/:id/revised-due', authorizeRoles('BOSS'), handleRevisedDue);
router.patch('/:id/request-action', authorizeRoles('BOSS'), handleRequestAction);
router.patch('/:id/cancel', cancelTask);

module.exports = router;
