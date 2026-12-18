import { GitHubRepository } from '../models/GitHubRepository.js';
import { Project } from '../models/Project.js';
import { Workspace } from '../models/Workspace.js';
import { Task } from '../models/Task.js';
import { Activity } from '../models/Activity.js';
import { githubImportSchema, githubExtractSchema, convertIssueSchema } from '../validators/schemas.js';
import { getMemberRole, canManageProjects, canEditTasks } from '../utils/permissions.js';
import {
  parseGitHubRepoInput,
  fetchRepoMetadata,
  fetchUserRepos,
  fetchRepoIssues,
  fetchRepoIssue,
  fetchRepoPulls,
  fetchRepoCommits,
} from '../integrations/github/githubService.js';

async function findAuthorizedRepo(repoId, userId, { requireWrite = false } = {}) {
  const repo = await GitHubRepository.findById(repoId);
  if (!repo) return { error: { status: 404, message: 'Repository not found' } };

  const workspace = await Workspace.findOne({
    _id: repo.workspaceId,
    'members.user': userId,
  });
  if (!workspace) return { error: { status: 403, message: 'Access denied' } };
  if (requireWrite && !canEditTasks(getMemberRole(workspace, userId))) {
    return { error: { status: 403, message: 'Viewers have read-only access' } };
  }

  return { repo };
}

export async function extractRepository(req, res, next) {
  try {
    const { repoUrl } = githubExtractSchema.parse(req.body);
    const parsed = parseGitHubRepoInput(repoUrl);
    if (!parsed) {
      return res.status(400).json({
        success: false,
        message: 'Invalid GitHub URL or owner/repo format',
      });
    }

    const [repository, issues, pulls, commits] = await Promise.all([
      fetchRepoMetadata(parsed.owner, parsed.repo),
      fetchRepoIssues(parsed.owner, parsed.repo, 'all'),
      fetchRepoPulls(parsed.owner, parsed.repo, 'all'),
      fetchRepoCommits(parsed.owner, parsed.repo),
    ]);

    res.json({
      success: true,
      data: {
        repository,
        issues,
        pulls,
        commits,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function importRepository(req, res, next) {
  try {
    const { repoUrl, workspaceId, projectId } = githubImportSchema.parse(req.body);
    const parsed = parseGitHubRepoInput(repoUrl);
    if (!parsed) {
      return res.status(400).json({
        success: false,
        message: 'Invalid GitHub repository URL or owner/repo format',
      });
    }

    const workspace = await Workspace.findOne({
      _id: workspaceId,
      'members.user': req.user._id,
    });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
    }
    if (!canManageProjects(getMemberRole(workspace, req.user._id))) {
      return res.status(403).json({
        success: false,
        message: 'Only owners, admins, or maintainers can import repositories',
      });
    }

    const meta = await fetchRepoMetadata(parsed.owner, parsed.repo);

    const existingRepo = await GitHubRepository.findOne({
      workspaceId: workspace._id,
      fullName: meta.fullName,
    });
    if (existingRepo) {
      return res.status(409).json({
        success: false,
        message: `${meta.fullName} is already imported in this workspace`,
      });
    }

    let targetProject;
    if (projectId) {
      targetProject = await Project.findOne({ _id: projectId, workspaceId: workspace._id });
      if (!targetProject) {
        return res.status(404).json({ success: false, message: 'Project not found in workspace' });
      }
      targetProject.repoFullName = meta.fullName;
      await targetProject.save();
    } else {
      targetProject = await Project.create({
        name: meta.repo,
        description: meta.description || `Imported from ${meta.fullName}`,
        workspaceId: workspace._id,
        status: 'active',
        repoFullName: meta.fullName,
        createdBy: req.user._id,
      });
    }

    const repoDoc = await GitHubRepository.create({
      ...meta,
      projectId: targetProject._id,
      workspaceId: workspace._id,
      syncedAt: new Date(),
    });

    await Activity.create({
      workspaceId: workspace._id,
      projectId: targetProject._id,
      userId: req.user._id,
      type: 'github_import',
      message: `Imported repository: ${meta.fullName}`,
    });

    res.status(201).json({ success: true, data: { repository: repoDoc, project: targetProject } });
  } catch (err) {
    next(err);
  }
}

export async function listRepositories(req, res, next) {
  try {
    const { workspaceId } = req.query;
    const userWorkspaces = await Workspace.find({ 'members.user': req.user._id }).select('_id');
    const workspaceIds = userWorkspaces.map((w) => w._id);

    if (workspaceId) {
      const isMember = workspaceIds.some((id) => id.toString() === String(workspaceId));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
      }
    }

    const repos = await GitHubRepository.find({
      workspaceId: workspaceId ? workspaceId : { $in: workspaceIds },
    })
      .populate('projectId', 'name status')
      .sort('-syncedAt');
    res.json({ success: true, data: repos });
  } catch (err) {
    next(err);
  }
}

export async function getRepository(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    await repo.populate('projectId', 'name status');
    res.json({ success: true, data: repo });
  } catch (err) {
    next(err);
  }
}

export async function getRepositoryIssues(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    const issues = await fetchRepoIssues(repo.owner, repo.repo);
    res.json({ success: true, data: issues });
  } catch (err) {
    next(err);
  }
}

export async function getRepositoryPulls(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    const pulls = await fetchRepoPulls(repo.owner, repo.repo);
    res.json({ success: true, data: pulls });
  } catch (err) {
    next(err);
  }
}

export async function getRepositoryCommits(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    const commits = await fetchRepoCommits(repo.owner, repo.repo);
    res.json({ success: true, data: commits });
  } catch (err) {
    next(err);
  }
}

export async function syncRepository(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const meta = await fetchRepoMetadata(repo.owner, repo.repo);
    Object.assign(repo, meta, { syncedAt: new Date() });
    await repo.save();

    await Activity.create({
      workspaceId: repo.workspaceId,
      projectId: repo.projectId,
      userId: req.user._id,
      type: 'github_sync',
      message: `Synchronized repository: ${repo.fullName}`,
    });

    res.json({ success: true, data: repo });
  } catch (err) {
    next(err);
  }
}

export async function searchByUsername(req, res, next) {
  try {
    const { username } = req.params;
    const repos = await fetchUserRepos(username);
    res.json({ success: true, data: repos });
  } catch (err) {
    next(err);
  }
}

export async function convertIssueToTask(req, res, next) {
  try {
    const { repo, error } = await findAuthorizedRepo(req.params.id, req.user._id, { requireWrite: true });
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const { issueNumber, priority } = convertIssueSchema.parse(req.body);

    const existingTask = await Task.findOne({
      projectId: repo.projectId,
      githubIssueNumber: issueNumber,
    });
    if (existingTask) {
      return res.status(409).json({
        success: false,
        message: `GitHub issue #${issueNumber} is already linked to a task in this project`,
      });
    }

    // Fetch canonical issue details directly from GitHub API
    const canonical = await fetchRepoIssue(repo.owner, repo.repo, issueNumber);

    const task = await Task.create({
      title: String(canonical.title).slice(0, 160),
      description: String(canonical.body || `Imported from GitHub issue #${canonical.number}`).slice(0, 3000),
      projectId: repo.projectId,
      workspaceId: repo.workspaceId,
      status: 'todo',
      priority,
      githubIssueNumber: canonical.number,
      githubIssueUrl: canonical.url,
      createdBy: req.user._id,
    });

    await Activity.create({
      workspaceId: repo.workspaceId,
      projectId: repo.projectId,
      userId: req.user._id,
      type: 'task_created',
      message: `Converted GitHub issue #${canonical.number} into task "${task.title}"`,
    });

    res.status(201).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
}
