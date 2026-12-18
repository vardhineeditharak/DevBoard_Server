import { Router } from 'express';
import {
  createWorkspace,
  getWorkspaces,
  getWorkspace,
  updateWorkspace,
  deleteWorkspace,
  addMember,
} from '../controllers/workspaceController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.route('/').post(createWorkspace).get(getWorkspaces);
router.route('/:id').get(getWorkspace).patch(updateWorkspace).delete(deleteWorkspace);
router.post('/:id/members', addMember);

export default router;
