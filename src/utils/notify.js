import { Notification } from '../models/Notification.js';

function sanitizeInternalLink(link) {
  if (typeof link !== 'string') return '/';
  const trimmed = link.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  return trimmed.slice(0, 200);
}

/**
 * Create a single notification safely without breaking the caller's request flow.
 * Skips self-notifications (when recipient equals actor).
 */
export async function createNotification({
  recipientId,
  actorId = null,
  workspaceId = null,
  projectId = null,
  taskId = null,
  type,
  message,
  link = '/',
}) {
  if (!recipientId) return null;
  if (actorId && recipientId.toString() === actorId.toString()) return null;

  try {
    return await Notification.create({
      recipientId,
      actorId,
      workspaceId,
      projectId,
      taskId,
      type,
      message: String(message || '').trim().slice(0, 280),
      link: sanitizeInternalLink(link),
    });
  } catch {
    return null;
  }
}

/**
 * Send the same notification to multiple unique recipients, excluding the actor.
 */
export async function notifyMany(recipientIds, payload) {
  const actorStr = payload.actorId ? payload.actorId.toString() : null;
  const seen = new Set();
  const targets = [];

  for (const rawId of recipientIds || []) {
    if (!rawId) continue;
    const idStr = rawId.toString();
    if (actorStr && idStr === actorStr) continue;
    if (seen.has(idStr)) continue;
    seen.add(idStr);
    targets.push(idStr);
  }

  if (targets.length === 0) return [];

  try {
    const safeMsg = String(payload.message || '').trim().slice(0, 280);
    const safeLink = sanitizeInternalLink(payload.link);
    return await Notification.insertMany(
      targets.map((recipientId) => ({
        recipientId,
        actorId: payload.actorId || null,
        workspaceId: payload.workspaceId || null,
        projectId: payload.projectId || null,
        taskId: payload.taskId || null,
        type: payload.type,
        message: safeMsg,
        link: safeLink,
      }))
    );
  } catch {
    return [];
  }
}
