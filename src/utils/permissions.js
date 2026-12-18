export const WORKSPACE_ROLES = ['owner', 'admin', 'maintainer', 'developer', 'member', 'viewer'];
export const ASSIGNABLE_ROLES = ['admin', 'maintainer', 'developer', 'viewer'];

export function getMemberRole(workspace, userId) {
  const member = workspace?.members?.find(
    (m) => (m.user?._id || m.user)?.toString() === userId.toString()
  );
  return member?.role || null;
}

export function canManageMembers(role) {
  return ['owner', 'admin'].includes(role);
}

export function canDeleteProject(role) {
  return ['owner', 'admin'].includes(role);
}

export function canManageProjects(role) {
  return ['owner', 'admin', 'maintainer'].includes(role);
}

export function canEditTasks(role) {
  return ['owner', 'admin', 'maintainer', 'developer', 'member'].includes(role);
}
