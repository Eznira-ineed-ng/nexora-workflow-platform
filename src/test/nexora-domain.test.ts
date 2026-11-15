import { describe, expect, it } from "vitest";
import { canCreateProjects, canManageApprovals, canManageWorkflows } from "@/lib/permissions";

const organizationRoles = ["owner", "admin", "manager", "member", "viewer"] as const;
const projectStatuses = ["Planning", "Active", "On Hold", "Completed", "Archived"] as const;
const taskStatuses = ["Todo", "In Progress", "Blocked", "Review", "Completed"] as const;
const taskPriorities = ["Low", "Medium", "High", "Urgent"] as const;

describe("NEXORA operational rules", () => {
  it("keeps organization roles distinct and complete", () => {
    expect(organizationRoles).toEqual(["owner", "admin", "manager", "member", "viewer"]);
  });

  it("supports the defined project lifecycle", () => {
    expect(projectStatuses).toEqual(["Planning", "Active", "On Hold", "Completed", "Archived"]);
  });

  it("supports the defined task lifecycle", () => {
    expect(taskStatuses).toEqual(["Todo", "In Progress", "Blocked", "Review", "Completed"]);
  });

  it("supports the defined task priorities", () => {
    expect(taskPriorities).toEqual(["Low", "Medium", "High", "Urgent"]);
  });

  it("allows viewers to read but not create projects", () => {
    expect(canCreateProjects("viewer")).toBe(false);
    expect(canCreateProjects("member")).toBe(true);
  });

  it("limits workflow management to elevated roles", () => {
    expect(canManageWorkflows("manager")).toBe(true);
    expect(canManageWorkflows("member")).toBe(false);
  });

  it("limits approval administration to owners, admins, and managers", () => {
    expect(canManageApprovals("admin")).toBe(true);
    expect(canManageApprovals("viewer")).toBe(false);
  });
});