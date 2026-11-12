import type { Tables } from "@/integrations/supabase/types";

export type Organization = Tables<"organizations">;
export type OrganizationMember = Tables<"organization_members">;
export type Profile = Tables<"profiles">;

export type OrganizationWorkspace = {
  organization: Organization;
  member: OrganizationMember;
  role: { key: string; name: string; permissions: string[] } | null;
};

export type Project = Tables<"projects">;
export type Task = Tables<"tasks">;