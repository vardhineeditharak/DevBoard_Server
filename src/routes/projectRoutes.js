import { Router } from 'express';
import {
  createProject,
  getProjects,
  getProject,
  updateProject,
  deleteProject,
} from '../controllers/projectController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.route('/').post(createProject).get(getProjects);
router.route('/:id').get(getProject).patch(updateProject).delete(deleteProject);

export default router;
