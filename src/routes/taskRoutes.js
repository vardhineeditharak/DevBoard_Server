import { Router } from 'express';
import {
  createTask,
  getTasks,
  getTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  addComment,
} from '../controllers/taskController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.route('/').post(createTask).get(getTasks);
router.route('/:id').get(getTask).patch(updateTask).delete(deleteTask);
router.patch('/:id/status', updateTaskStatus);
router.post('/:id/comments', addComment);

export default router;
