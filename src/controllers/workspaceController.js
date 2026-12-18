import { Workspace } from '../models/Workspace.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { GitHubRepository } from '../models/GitHubRepository.js';
import { workspaceSchema, addMemberSchema } from '../validators/schemas.js';

export async function createWorkspace(req, res, next) {
  try {
    const data = workspaceSchema.parse(req.body);
    const workspace = await Workspace.create({
      ...data,
      owner: req.user._id,
      members: [{ user: req.user._id, role: 'owner' }],
    });

    await Activity.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      type: 'workspace_joined',
      message: `Created workspace: ${workspace.name}`,
    });

    res.status(201).json({ success: true, data: workspace });
  } catch (err) {
    next(err);
  }
}

export async function getWorkspaces(req, res, next) {
  try {
    const workspaces = await Workspace.find({ 'members.user': req.user._id })
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email roleTitle avatar')
      .sort('-createdAt');
    res.json({ success: true, data: workspaces });
  } catch (err) {
    next(err);
  }
}

export async function getWorkspace(req, res, next) {
  try {
    const workspace = await Workspace.findOne({
      _id: req.params.id,
      'members.user': req.user._id,
    })
      .populate('owner', 'name email')
      .populate('members.user', 'name email roleTitle');

    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }
    res.json({ success: true, data: workspace });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkspace(req, res, next) {
  try {
    const data = workspaceSchema.partial().parse(req.body);
    const workspace = await Workspace.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      data,
      { new: true }
    );
    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found or unauthorized' });
    }
    res.json({ success: true, data: workspace });
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkspace(req, res, next) {
  try {
    const workspace = await Workspace.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found or unauthorized' });
    }

    const tasks = await Task.find({ workspaceId: workspace._id }).select('_id');
    const taskIds = tasks.map((t) => t._id);

    await Promise.all([
      Comment.deleteMany({ taskId: { $in: taskIds } }),
      Task.deleteMany({ workspaceId: workspace._id }),
      Project.deleteMany({ workspaceId: workspace._id }),
      GitHubRepository.deleteMany({ workspaceId: workspace._id }),
      Activity.deleteMany({ workspaceId: workspace._id }),
    ]);

    res.json({ success: true, message: 'Workspace deleted' });
  } catch (err) {
    next(err);
  }
}

export async function addMember(req, res, next) {
  try {
    const { email, role } = addMemberSchema.parse(req.body);
    const workspace = await Workspace.findOne({
      _id: req.params.id,
      'members.user': req.user._id,
    });
    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const requesterMember = workspace.members.find(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!requesterMember || !['owner', 'admin'].includes(requesterMember.role)) {
      return res.status(403).json({ success: false, message: 'Only workspace owners or admins can invite members' });
    }

    const userToAdd = await User.findOne({ email: email.toLowerCase() });
    if (!userToAdd) {
      return res.status(404).json({ success: false, message: 'User with that email not found' });
    }

    const alreadyMember = workspace.members.some((m) => m.user.toString() === userToAdd._id.toString());
    if (alreadyMember) {
      return res.status(409).json({ success: false, message: 'User is already a member' });
    }

    workspace.members.push({ user: userToAdd._id, role });
    await workspace.save();

    await Activity.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      type: 'workspace_joined',
      message: `${userToAdd.name} joined the ${workspace.name} workspace`,
    });

    const populated = await workspace.populate('members.user', 'name email roleTitle');
    res.json({ success: true, data: populated });
  } catch (err) {
    next(err);
  }
}
