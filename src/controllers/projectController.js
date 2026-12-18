import { Project } from '../models/Project.js';
import { Workspace } from '../models/Workspace.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';
import { GitHubRepository } from '../models/GitHubRepository.js';
import { projectSchema } from '../validators/schemas.js';
import { escapeRegex } from '../utils/regex.js';
import { getMemberRole, canManageProjects, canDeleteProject } from '../utils/permissions.js';

export async function createProject(req, res, next) {
  try {
    const data = projectSchema.parse(req.body);
    const workspace = await Workspace.findOne({
      _id: data.workspaceId,
      'members.user': req.user._id,
    });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
    }
    const role = getMemberRole(workspace, req.user._id);
    if (!canManageProjects(role)) {
      return res.status(403).json({
        success: false,
        message: 'Only owners, admins, or maintainers can create projects',
      });
    }

    const project = await Project.create({
      ...data,
      createdBy: req.user._id,
    });

    await Activity.create({
      workspaceId: workspace._id,
      projectId: project._id,
      userId: req.user._id,
      type: 'project_created',
      message: `Created new project: ${project.name}`,
    });

    res.status(201).json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
}

export async function getProjects(req, res, next) {
  try {
    const { workspaceId, status, search } = req.query;
    const userWorkspaces = await Workspace.find({ 'members.user': req.user._id }).select('_id');
    const workspaceIds = userWorkspaces.map((w) => w._id);

    if (workspaceId) {
      const isMember = workspaceIds.some((id) => id.toString() === String(workspaceId));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
      }
    }

    const filter = {
      workspaceId: workspaceId ? workspaceId : { $in: workspaceIds },
    };
    if (status && status !== 'all') filter.status = status;
    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }

    const projects = await Project.find(filter).sort('-updatedAt').lean();

    const projectIds = projects.map((p) => p._id);
    const [tasks, repos] = await Promise.all([
      Task.find({ projectId: { $in: projectIds } }).select('projectId status').lean(),
      GitHubRepository.find({ projectId: { $in: projectIds } }).lean(),
    ]);

    const enriched = projects.map((p) => {
      const pTasks = tasks.filter((t) => t.projectId.toString() === p._id.toString());
      const doneCount = pTasks.filter((t) => t.status === 'done').length;
      const progress = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
      const githubRepo = repos.find((r) => r.projectId.toString() === p._id.toString()) || null;
      return {
        ...p,
        taskCount: pTasks.length,
        completedTaskCount: doneCount,
        progress,
        githubRepo,
      };
    });

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id).lean();
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const workspace = await Workspace.findOne({
      _id: project.workspaceId,
      'members.user': req.user._id,
    }).populate('members.user', 'name email roleTitle avatar');
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const [tasks, githubRepo] = await Promise.all([
      Task.find({ projectId: project._id }).populate('assigneeId', 'name email avatar').sort('order -createdAt'),
      GitHubRepository.findOne({ projectId: project._id }),
    ]);

    const members = workspace.members.map((m) => ({
      ...m.user.toObject(),
      role: m.role,
    }));

    res.json({ success: true, data: { ...project, tasks, githubRepo, members } });
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const data = projectSchema.partial().parse(req.body);
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const workspace = await Workspace.findOne({
      _id: project.workspaceId,
      'members.user': req.user._id,
    });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const role = getMemberRole(workspace, req.user._id);
    if (!canManageProjects(role)) {
      return res.status(403).json({
        success: false,
        message: 'Only workspace owners, admins, or maintainers can update projects',
      });
    }

    delete data.workspaceId;
    Object.assign(project, data);
    await project.save();
    res.json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
}

export async function deleteProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const workspace = await Workspace.findOne({
      _id: project.workspaceId,
      'members.user': req.user._id,
    });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const role = getMemberRole(workspace, req.user._id);
    if (!canDeleteProject(role)) {
      return res.status(403).json({ success: false, message: 'Only workspace owners or admins can delete projects' });
    }

    const tasks = await Task.find({ projectId: project._id }).select('_id');
    const taskIds = tasks.map((t) => t._id);

    await Promise.all([
      Comment.deleteMany({ taskId: { $in: taskIds } }),
      Task.deleteMany({ projectId: project._id }),
      GitHubRepository.deleteMany({ projectId: project._id }),
      Activity.deleteMany({ projectId: project._id }),
      Notification.deleteMany({ projectId: project._id }),
      project.deleteOne(),
    ]);

    res.json({ success: true, message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
}
