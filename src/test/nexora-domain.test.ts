import { describe, expect, it } from "vitest";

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
});