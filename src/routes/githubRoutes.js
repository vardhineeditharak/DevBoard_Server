import { Router } from 'express';
import {
  extractRepository,
  importRepository,
  listRepositories,
  getRepository,
  getRepositoryIssues,
  getRepositoryPulls,
  getRepositoryCommits,
  syncRepository,
  searchByUsername,
  convertIssueToTask,
} from '../controllers/githubController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.post('/extract', extractRepository);
router.post('/import', importRepository);
router.get('/repositories', listRepositories);
router.get('/users/:username/repos', searchByUsername);
router.get('/repositories/:id', getRepository);
router.get('/repositories/:id/issues', getRepositoryIssues);
router.get('/repositories/:id/pulls', getRepositoryPulls);
router.get('/repositories/:id/commits', getRepositoryCommits);
router.post('/repositories/:id/sync', syncRepository);
router.post('/repositories/:id/convert-issue', convertIssueToTask);

export default router;
