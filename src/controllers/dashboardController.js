import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Activity } from '../models/Activity.js';
import { GitHubRepository } from '../models/GitHubRepository.js';

function buildChartSeries(tasks, range) {
  const numBuckets = range === '90D' ? 12 : range === '30D' ? 10 : 7;
  const daysPerBucket = range === '90D' ? 7 : range === '30D' ? 3 : 1;
  const now = new Date();
  now.setHours(23, 59, 59, 999);

  const buckets = [];
  for (let i = numBuckets - 1; i >= 0; i--) {
    const end = new Date(now.getTime() - i * daysPerBucket * 24 * 60 * 60 * 1000);
    const start = new Date(end.getTime() - daysPerBucket * 24 * 60 * 60 * 1000);

    const label =
      range === '7D'
        ? end.toLocaleDateString('en-US', { weekday: 'short' })
        : end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    const created = tasks.filter((t) => {
      const d = new Date(t.createdAt);
      return d > start && d <= end;
    }).length;

    const completed = tasks.filter((t) => {
      if (t.status !== 'done') return false;
      const d = new Date(t.updatedAt || t.createdAt);
      return d > start && d <= end;
    }).length;

    buckets.push({ name: label, completed, created });
  }
  return buckets;
}

export async function getDashboardStats(req, res, next) {
  try {
    const range = ['7D', '30D', '90D'].includes(req.query.range) ? req.query.range : '7D';
    const { workspaceId } = req.query;
    const userWorkspaces = await Workspace.find({ 'members.user': req.user._id }).select('_id');
    const allWorkspaceIds = userWorkspaces.map((w) => w._id);

    if (workspaceId) {
      const isMember = allWorkspaceIds.some((id) => id.toString() === String(workspaceId));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
      }
    }

    const scopeQuery = workspaceId ? workspaceId : { $in: allWorkspaceIds };

    const [projects, tasks, repos, activities] = await Promise.all([
      Project.find({ workspaceId: scopeQuery }).sort('-updatedAt').lean(),
      Task.find({ workspaceId: scopeQuery })
        .populate('projectId', 'name')
        .populate('assigneeId', 'name avatar email')
        .lean(),
      GitHubRepository.find({ workspaceId: scopeQuery }).lean(),
      Activity.find({ workspaceId: scopeQuery })
        .populate('userId', 'name')
        .sort('-createdAt')
        .limit(8)
        .lean(),
    ]);

    const now = new Date();
    const completedTasks = tasks.filter((t) => t.status === 'done').length;
    const pendingTasks = tasks.filter((t) => t.status !== 'done').length;
    const overdueCount = tasks.filter(
      (t) => t.status !== 'done' && t.dueDate && new Date(t.dueDate) < now
    ).length;

    const statusBreakdown = {
      todo: 0,
      'in-progress': 0,
      review: 0,
      done: 0,
    };
    const priorityBreakdown = {
      high: { total: 0, open: 0 },
      medium: { total: 0, open: 0 },
      low: { total: 0, open: 0 },
    };
    const subtaskStats = { total: 0, completed: 0 };
    const labelMap = new Map();
    const workloadMap = new Map();

    for (const task of tasks) {
      if (Object.prototype.hasOwnProperty.call(statusBreakdown, task.status)) {
        statusBreakdown[task.status] += 1;
      }
      if (Object.prototype.hasOwnProperty.call(priorityBreakdown, task.priority)) {
        priorityBreakdown[task.priority].total += 1;
        if (task.status !== 'done') {
          priorityBreakdown[task.priority].open += 1;
        }
      }

      if (Array.isArray(task.subtasks)) {
        subtaskStats.total += task.subtasks.length;
        subtaskStats.completed += task.subtasks.filter((s) => s.completed).length;
      }

      if (Array.isArray(task.labels)) {
        for (const label of task.labels) {
          if (!label) continue;
          labelMap.set(label, (labelMap.get(label) || 0) + 1);
        }
      }

      if (task.assigneeId && task.assigneeId._id) {
        const uid = task.assigneeId._id.toString();
        const current = workloadMap.get(uid) || {
          userId: uid,
          name: task.assigneeId.name || 'Developer',
          avatar: task.assigneeId.avatar || '',
          assigned: 0,
          completed: 0,
          inProgress: 0,
        };
        current.assigned += 1;
        if (task.status === 'done') current.completed += 1;
        if (task.status === 'in-progress' || task.status === 'review') current.inProgress += 1;
        workloadMap.set(uid, current);
      }
    }

    const memberWorkload = Array.from(workloadMap.values()).sort(
      (a, b) => b.assigned - a.assigned
    );
    const labelCounts = Array.from(labelMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const upcomingDeadlines = tasks
      .filter((t) => t.status !== 'done' && t.dueDate)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 5);

    const recentProjects = projects.slice(0, 3).map((p) => {
      const pTasks = tasks.filter((t) => t.projectId?._id?.toString() === p._id.toString());
      const done = pTasks.filter((t) => t.status === 'done').length;
      const progress = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
      const repo = repos.find((r) => r.projectId.toString() === p._id.toString()) || null;
      return {
        ...p,
        taskCount: pTasks.length,
        progress,
        githubRepo: repo,
      };
    });

    const chartData = buildChartSeries(tasks, range);

    res.json({
      success: true,
      data: {
        stats: {
          totalProjects: projects.length,
          completedTasks,
          pendingTasks,
          overdueCount,
          githubRepos: repos.length,
        },
        statusBreakdown,
        priorityBreakdown,
        memberWorkload,
        subtaskStats,
        labelCounts,
        recentProjects,
        recentActivity: activities,
        upcomingDeadlines,
        chartData,
      },
    });
  } catch (err) {
    next(err);
  }
}
