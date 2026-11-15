export type OrganizationRole = "owner" | "admin" | "manager" | "member" | "viewer";

const projectEditors: OrganizationRole[] = ["owner", "admin", "manager", "member"];
const workflowEditors: OrganizationRole[] = ["owner", "admin", "manager"];
const approvalManagers: OrganizationRole[] = ["owner", "admin", "manager"];

export function canCreateProjects(role: string): boolean {
  return projectEditors.includes(role as OrganizationRole);
}

export function canManageWorkflows(role: string): boolean {
  return workflowEditors.includes(role as OrganizationRole);
}

export function canManageApprovals(role: string): boolean {
  return approvalManagers.includes(role as OrganizationRole);
}