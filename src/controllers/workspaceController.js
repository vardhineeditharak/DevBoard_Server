import { Workspace } from '../models/Workspace.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';
import { GitHubRepository } from '../models/GitHubRepository.js';
import { createNotification } from '../utils/notify.js';
import {
  workspaceSchema,
  addMemberSchema,
  createMemberSchema,
  updateMemberRoleSchema,
} from '../validators/schemas.js';

function withMyRole(wsDoc, userId) {
  const obj = typeof wsDoc.toObject === 'function' ? wsDoc.toObject() : wsDoc;
  const self = (obj.members || []).find(
    (m) => (m.user?._id || m.user)?.toString() === userId.toString()
  );
  return {
    ...obj,
    myRole: self?.role || 'member',
  };
}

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

    const populated = await workspace.populate('members.user', 'name email roleTitle avatar');
    res.status(201).json({ success: true, data: withMyRole(populated, req.user._id) });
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
    res.json({
      success: true,
      data: workspaces.map((w) => withMyRole(w, req.user._id)),
    });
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
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email roleTitle avatar');

    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }
    res.json({ success: true, data: withMyRole(workspace, req.user._id) });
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
      return res.status(404).json({ success: false, message: 'Workspace not found or only the owner can delete it' });
    }

    const tasks = await Task.find({ workspaceId: workspace._id }).select('_id');
    const taskIds = tasks.map((t) => t._id);

    await Promise.all([
      Comment.deleteMany({ taskId: { $in: taskIds } }),
      Task.deleteMany({ workspaceId: workspace._id }),
      Project.deleteMany({ workspaceId: workspace._id }),
      GitHubRepository.deleteMany({ workspaceId: workspace._id }),
      Activity.deleteMany({ workspaceId: workspace._id }),
      Notification.deleteMany({ workspaceId: workspace._id }),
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
      return res.status(409).json({ success: false, message: 'User is already a member of this workspace' });
    }

    workspace.members.push({ user: userToAdd._id, role });
    await workspace.save();

    await Activity.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      type: 'workspace_joined',
      message: `${userToAdd.name} joined ${workspace.name} as ${role}`,
    });

    await createNotification({
      recipientId: userToAdd._id,
      actorId: req.user._id,
      workspaceId: workspace._id,
      type: 'workspace_added',
      message: `${req.user.name} added you to ${workspace.name} as ${role}`,
      link: '/workspaces',
    });

    const populated = await workspace.populate('members.user', 'name email roleTitle avatar');
    res.json({ success: true, data: withMyRole(populated, req.user._id) });
  } catch (err) {
    next(err);
  }
}

export async function createMember(req, res, next) {
  try {
    const data = createMemberSchema.parse(req.body);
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
      return res.status(403).json({ success: false, message: 'Only workspace owners or admins can create accounts' });
    }

    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with that email already exists. Use Invite Existing User instead.',
      });
    }

    const passwordHash = await User.hashPassword(data.password);
    const randomSeed = `${data.email.split('@')[0]}-${Math.random().toString(36).slice(2, 8)}`;
    const newUser = await User.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      avatar: randomSeed,
      roleTitle: data.roleTitle || 'Developer',
    });

    workspace.members.push({ user: newUser._id, role: data.role });
    await workspace.save();

    await Activity.create({
      workspaceId: workspace._id,
      userId: req.user._id,
      type: 'workspace_joined',
      message: `Created account for ${newUser.name} (${data.role}) in ${workspace.name}`,
    });

    const populated = await workspace.populate('members.user', 'name email roleTitle avatar');
    res.status(201).json({ success: true, data: withMyRole(populated, req.user._id) });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(req, res, next) {
  try {
    const { role } = updateMemberRoleSchema.parse(req.body);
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
      return res.status(403).json({ success: false, message: 'Only workspace owners or admins can update roles' });
    }

    const target = workspace.members.find(
      (m) => m.user.toString() === req.params.memberId
    );
    if (!target) {
      return res.status(404).json({ success: false, message: 'Member not found in workspace' });
    }
    if (target.role === 'owner' || workspace.owner.toString() === req.params.memberId) {
      return res.status(400).json({ success: false, message: 'Cannot change the workspace owner role' });
    }

    target.role = role;
    await workspace.save();

    await createNotification({
      recipientId: target.user,
      actorId: req.user._id,
      workspaceId: workspace._id,
      type: 'role_updated',
      message: `${req.user.name} updated your role in ${workspace.name} to ${role}`,
      link: '/workspaces',
    });

    const populated = await workspace.populate('members.user', 'name email roleTitle avatar');
    res.json({ success: true, data: withMyRole(populated, req.user._id) });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req, res, next) {
  try {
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
      return res.status(403).json({ success: false, message: 'Only workspace owners or admins can remove members' });
    }

    if (workspace.owner.toString() === req.params.memberId) {
      return res.status(400).json({ success: false, message: 'Cannot remove the workspace owner' });
    }

    workspace.members = workspace.members.filter(
      (m) => m.user.toString() !== req.params.memberId
    );
    await workspace.save();

    const populated = await workspace.populate('members.user', 'name email roleTitle avatar');
    res.json({ success: true, data: withMyRole(populated, req.user._id) });
  } catch (err) {
    next(err);
  }
}
