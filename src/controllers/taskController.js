import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Workspace } from '../models/Workspace.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { taskSchema, commentSchema } from '../validators/schemas.js';
import { escapeRegex } from '../utils/regex.js';
import { getMemberRole, canEditTasks } from '../utils/permissions.js';

async function verifyWorkspaceAccess(workspaceId, userId, { requireWrite = false } = {}) {
  const workspace = await Workspace.findOne({ _id: workspaceId, 'members.user': userId });
  if (!workspace) return null;
  if (requireWrite && !canEditTasks(getMemberRole(workspace, userId))) {
    return 'READ_ONLY';
  }
  return workspace;
}

export async function createTask(req, res, next) {
  try {
    const data = taskSchema.parse(req.body);
    const project = await Project.findById(data.projectId);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const workspace = await verifyWorkspaceAccess(project.workspaceId, req.user._id, { requireWrite: true });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (workspace === 'READ_ONLY') {
      return res.status(403).json({ success: false, message: 'Viewers have read-only access' });
    }

    if (data.assigneeId) {
      const isAssigneeMember = workspace.members.some(
        (m) => m.user.toString() === data.assigneeId
      );
      if (!isAssigneeMember) {
        return res.status(400).json({ success: false, message: 'Assignee must be a workspace member' });
      }
    }

    const task = await Task.create({
      ...data,
      workspaceId: project.workspaceId,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      createdBy: req.user._id,
    });

    await Activity.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      userId: req.user._id,
      type: 'task_created',
      message: `Created task "${task.title}"`,
    });

    const populated = await task.populate('assigneeId', 'name email');
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}

export async function getTasks(req, res, next) {
  try {
    const { projectId, workspaceId, status, priority, search, assigneeId } = req.query;
    const userWorkspaces = await Workspace.find({ 'members.user': req.user._id }).select('_id');
    const workspaceIds = userWorkspaces.map((w) => w._id);

    if (workspaceId) {
      const isMember = workspaceIds.some((id) => id.toString() === String(workspaceId));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
      }
    }

    const filter = { workspaceId: workspaceId ? workspaceId : { $in: workspaceIds } };
    if (projectId) filter.projectId = projectId;
    if (status && status !== 'all') filter.status = status;
    if (priority && priority !== 'all') filter.priority = priority;
    if (assigneeId === 'me') filter.assigneeId = req.user._id;
    else if (assigneeId) filter.assigneeId = assigneeId;

    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { title: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }

    const tasks = await Task.find(filter)
      .populate('projectId', 'name color')
      .populate('assigneeId', 'name email avatar')
      .sort('order -createdAt');

    res.json({ success: true, data: tasks });
  } catch (err) {
    next(err);
  }
}

export async function getTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id)
      .populate('projectId', 'name color')
      .populate('assigneeId', 'name email')
      .populate('createdBy', 'name email');

    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const workspace = await verifyWorkspaceAccess(task.workspaceId, req.user._id);
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const comments = await Comment.find({ taskId: task._id })
      .populate('userId', 'name email avatar')
      .sort('createdAt');

    res.json({ success: true, data: { ...task.toObject(), comments } });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const data = taskSchema.partial().parse(req.body);
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const workspace = await verifyWorkspaceAccess(task.workspaceId, req.user._id, { requireWrite: true });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (workspace === 'READ_ONLY') {
      return res.status(403).json({ success: false, message: 'Viewers have read-only access' });
    }

    if (data.assigneeId) {
      const isAssigneeMember = workspace.members.some(
        (m) => m.user.toString() === data.assigneeId
      );
      if (!isAssigneeMember) {
        return res.status(400).json({ success: false, message: 'Assignee must be a workspace member' });
      }
    }

    delete data.projectId;
    const prevStatus = task.status;
    Object.assign(task, data);
    if (data.dueDate !== undefined) {
      task.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    }
    await task.save();

    if (prevStatus !== 'done' && task.status === 'done') {
      await Activity.create({
        workspaceId: task.workspaceId,
        projectId: task.projectId,
        userId: req.user._id,
        type: 'task_completed',
        message: `Task "${task.title}" completed`,
      });
    }

    const populated = await task.populate('assigneeId', 'name email');
    res.json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskStatus(req, res, next) {
  try {
    const { status, order } = req.body;
    if (!['todo', 'in-progress', 'review', 'done'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const workspace = await verifyWorkspaceAccess(task.workspaceId, req.user._id, { requireWrite: true });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (workspace === 'READ_ONLY') {
      return res.status(403).json({ success: false, message: 'Viewers have read-only access' });
    }

    const prevStatus = task.status;
    task.status = status;
    if (typeof order === 'number' && Number.isFinite(order) && order >= 0 && order <= 10000) {
      task.order = Math.floor(order);
    }
    await task.save();

    if (prevStatus !== 'done' && status === 'done') {
      await Activity.create({
        workspaceId: task.workspaceId,
        projectId: task.projectId,
        userId: req.user._id,
        type: 'task_completed',
        message: `Task "${task.title}" completed`,
      });
    }

    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const workspace = await verifyWorkspaceAccess(task.workspaceId, req.user._id);
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const member = workspace.members.find((m) => m.user.toString() === req.user._id.toString());
    const isPrivileged = member && ['owner', 'admin'].includes(member.role);
    const isCreator = task.createdBy?.toString() === req.user._id.toString();
    if (!isPrivileged && !isCreator) {
      return res.status(403).json({ success: false, message: 'Only task creators, admins, or owners can delete tasks' });
    }

    await Promise.all([task.deleteOne(), Comment.deleteMany({ taskId: task._id })]);
    res.json({ success: true, message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
}

export async function addComment(req, res, next) {
  try {
    const { content } = commentSchema.parse(req.body);
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const workspace = await verifyWorkspaceAccess(task.workspaceId, req.user._id, { requireWrite: true });
    if (!workspace) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (workspace === 'READ_ONLY') {
      return res.status(403).json({ success: false, message: 'Viewers have read-only access' });
    }

    const comment = await Comment.create({
      taskId: task._id,
      userId: req.user._id,
      content,
    });

    await Activity.create({
      workspaceId: task.workspaceId,
      projectId: task.projectId,
      userId: req.user._id,
      type: 'comment_added',
      message: `New comment on "${task.title}"`,
    });

    const populated = await comment.populate('userId', 'name email');
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}
