CREATE TYPE public.org_role_key AS ENUM ('owner', 'admin', 'manager', 'member', 'viewer');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  timezone text NOT NULL DEFAULT 'UTC',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "Users can create their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  slug text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organization_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  key public.org_role_key NOT NULL,
  name text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  is_system boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, key),
  UNIQUE (id, organization_id)
);
GRANT SELECT ON public.organization_roles TO authenticated;
GRANT ALL ON public.organization_roles TO service_role;
ALTER TABLE public.organization_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id),
  FOREIGN KEY (role_id, organization_id) REFERENCES public.organization_roles(id, organization_id) ON DELETE RESTRICT
);
GRANT SELECT ON public.organization_members TO authenticated;
GRANT ALL ON public.organization_members TO service_role;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Planning' CHECK (status IN ('Planning', 'Active', 'On Hold', 'Completed', 'Archived')),
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  owner_id uuid NOT NULL,
  start_date date,
  due_date date,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id),
  FOREIGN KEY (project_id, organization_id) REFERENCES public.projects(id, organization_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, DELETE ON public.project_members TO authenticated;
GRANT ALL ON public.project_members TO service_role;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 200),
  description text NOT NULL DEFAULT '',
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  creator_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'Todo' CHECK (status IN ('Todo', 'In Progress', 'Blocked', 'Review', 'Completed')),
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, organization_id) REFERENCES public.projects(id, organization_id) ON DELETE SET NULL (project_id),
  UNIQUE (id, organization_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  task_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, organization_id) REFERENCES public.tasks(id, organization_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, DELETE ON public.task_comments TO authenticated;
GRANT ALL ON public.task_comments TO service_role;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workflows TO authenticated;
GRANT ALL ON public.workflows TO service_role;
ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.workflow_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  workflow_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  position integer NOT NULL CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workflow_id, position),
  FOREIGN KEY (workflow_id, organization_id) REFERENCES public.workflows(id, organization_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workflow_stages TO authenticated;
GRANT ALL ON public.workflow_stages TO service_role;
ALTER TABLE public.workflow_stages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid,
  task_id uuid,
  requested_by uuid NOT NULL,
  approver_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  request_comment text NOT NULL DEFAULT '',
  decision_comment text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (project_id IS NOT NULL OR task_id IS NOT NULL),
  FOREIGN KEY (project_id, organization_id) REFERENCES public.projects(id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, organization_id) REFERENCES public.tasks(id, organization_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE ON public.approvals TO authenticated;
GRANT ALL ON public.approvals TO service_role;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.approval_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  approval_id uuid NOT NULL REFERENCES public.approvals(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('Requested', 'Approved', 'Rejected')),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.approval_history TO authenticated;
GRANT ALL ON public.approval_history TO service_role;
ALTER TABLE public.approval_history ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX organization_members_user_idx ON public.organization_members (user_id, organization_id);
CREATE INDEX projects_org_status_idx ON public.projects (organization_id, status, updated_at DESC);
CREATE INDEX tasks_org_status_due_idx ON public.tasks (organization_id, status, due_date);
CREATE INDEX tasks_project_idx ON public.tasks (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX task_comments_task_created_idx ON public.task_comments (task_id, created_at DESC);
CREATE INDEX workflows_org_created_idx ON public.workflows (organization_id, created_at DESC);
CREATE INDEX approvals_org_status_created_idx ON public.approvals (organization_id, status, created_at DESC);
CREATE INDEX audit_logs_org_created_idx ON public.audit_logs (organization_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    NULLIF(COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', ''), ''),
    NULLIF(COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', ''), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_create_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.is_org_member(_organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = _organization_id AND m.user_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(_organization_id uuid, _roles public.org_role_key[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organization_roles r ON r.id = m.role_id AND r.organization_id = m.organization_id
    WHERE m.organization_id = _organization_id AND m.user_id = auth.uid() AND r.key = ANY(_roles)
  )
$$;

CREATE OR REPLACE FUNCTION public.create_organization(_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
  v_owner_role_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF length(trim(COALESCE(_name, ''))) < 2 OR length(trim(_name)) > 120 THEN RAISE EXCEPTION 'Organization name must be 2 to 120 characters'; END IF;
  INSERT INTO public.organizations (name, slug, created_by)
  VALUES (trim(_name), trim(both '-' from regexp_replace(lower(trim(_name)), '[^a-z0-9]+', '-', 'g')) || '-' || substr(gen_random_uuid()::text, 1, 8), v_user_id)
  RETURNING id INTO v_organization_id;
  INSERT INTO public.organization_roles (organization_id, key, name, permissions) VALUES
    (v_organization_id, 'owner', 'Owner', ARRAY['*']),
    (v_organization_id, 'admin', 'Admin', ARRAY['organization.manage', 'team.manage', 'projects.manage', 'tasks.manage', 'workflows.manage', 'approvals.manage']),
    (v_organization_id, 'manager', 'Manager', ARRAY['projects.manage', 'tasks.manage', 'workflows.manage', 'approvals.manage']),
    (v_organization_id, 'member', 'Member', ARRAY['projects.read', 'projects.manage', 'tasks.read', 'tasks.manage', 'workflows.read', 'approvals.read']),
    (v_organization_id, 'viewer', 'Viewer', ARRAY['projects.read', 'tasks.read', 'workflows.read', 'approvals.read']);
  SELECT id INTO v_owner_role_id FROM public.organization_roles WHERE organization_id = v_organization_id AND key = 'owner';
  INSERT INTO public.organization_members (organization_id, user_id, role_id) VALUES (v_organization_id, v_user_id, v_owner_role_id);
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, resource_id)
  VALUES (v_organization_id, v_user_id, 'organization.created', 'organization', v_organization_id);
  RETURN v_organization_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_organization_member(_organization_id uuid, _user_id uuid, _role public.org_role_key DEFAULT 'member')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_role_id uuid;
  v_member_id uuid;
BEGIN
  IF NOT public.has_org_role(_organization_id, ARRAY['owner','admin']::public.org_role_key[]) THEN RAISE EXCEPTION 'Not authorized to add members'; END IF;
  IF _role = 'owner' THEN RAISE EXCEPTION 'Owner assignment requires an ownership transfer'; END IF;
  SELECT id INTO v_role_id FROM public.organization_roles WHERE organization_id = _organization_id AND key = _role;
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Role not found'; END IF;
  INSERT INTO public.organization_members (organization_id, user_id, role_id) VALUES (_organization_id, _user_id, v_role_id)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id
  RETURNING id INTO v_member_id;
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, resource_id, details)
  VALUES (_organization_id, auth.uid(), 'member.added', 'organization_member', v_member_id, jsonb_build_object('role', _role));
  RETURN v_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_organization_member(_organization_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_role public.org_role_key;
BEGIN
  IF NOT public.has_org_role(_organization_id, ARRAY['owner','admin']::public.org_role_key[]) THEN RAISE EXCEPTION 'Not authorized to remove members'; END IF;
  SELECT r.key INTO v_role FROM public.organization_members m JOIN public.organization_roles r ON r.id = m.role_id WHERE m.organization_id = _organization_id AND m.user_id = _user_id;
  IF v_role = 'owner' THEN RAISE EXCEPTION 'Transfer ownership before removing an owner'; END IF;
  DELETE FROM public.organization_members WHERE organization_id = _organization_id AND user_id = _user_id;
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, details)
  VALUES (_organization_id, auth.uid(), 'member.removed', 'organization_member', jsonb_build_object('user_id', _user_id));
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_approval_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.approval_history (organization_id, approval_id, actor_id, action, comment)
  VALUES (NEW.organization_id, NEW.id, NEW.requested_by, 'Requested', NEW.request_comment);
  RETURN NEW;
END;
$$;
CREATE TRIGGER approval_request_history AFTER INSERT ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.record_approval_request();

CREATE OR REPLACE FUNCTION public.record_approval_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'Pending' AND NEW.status IN ('Approved','Rejected') THEN
    NEW.decided_at = now();
    INSERT INTO public.approval_history (organization_id, approval_id, actor_id, action, comment)
    VALUES (NEW.organization_id, NEW.id, auth.uid(), NEW.status, COALESCE(NEW.decision_comment, ''));
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER approval_decision_history BEFORE UPDATE ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.record_approval_decision();

CREATE OR REPLACE FUNCTION public.audit_project_or_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row jsonb := to_jsonb(NEW);
  v_old jsonb;
  v_action text;
  v_resource_type text := TG_TABLE_NAME;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    IF v_old IS NOT DISTINCT FROM v_row THEN RETURN NEW; END IF;
    v_action := lower(v_resource_type) || '.updated';
    IF TG_TABLE_NAME = 'tasks' AND v_old->>'status' IS DISTINCT FROM v_row->>'status' THEN v_action := 'task.status_changed'; END IF;
    IF TG_TABLE_NAME = 'tasks' AND v_old->>'assignee_id' IS DISTINCT FROM v_row->>'assignee_id' THEN v_action := 'task.assigned'; END IF;
  ELSE
    v_action := lower(v_resource_type) || '.created';
  END IF;
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, resource_id, details)
  VALUES ((v_row->>'organization_id')::uuid, auth.uid(), v_action, v_resource_type, (v_row->>'id')::uuid, jsonb_build_object('name', COALESCE(v_row->>'name', v_row->>'title'), 'status', v_row->>'status'));
  RETURN NEW;
END;
$$;
CREATE TRIGGER audit_projects AFTER INSERT OR UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.audit_project_or_task();
CREATE TRIGGER audit_tasks AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.audit_project_or_task();

CREATE TRIGGER touch_profiles BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_organizations BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_projects BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_tasks BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_workflows BEFORE UPDATE ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "Members can view their organizations" ON public.organizations FOR SELECT TO authenticated USING (public.is_org_member(id));
CREATE POLICY "Owners and admins can update organizations" ON public.organizations FOR UPDATE TO authenticated USING (public.has_org_role(id, ARRAY['owner','admin']::public.org_role_key[])) WITH CHECK (public.has_org_role(id, ARRAY['owner','admin']::public.org_role_key[]));
CREATE POLICY "Members can view organization roles" ON public.organization_roles FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Members can view their organization memberships" ON public.organization_members FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY "Members can view projects" ON public.projects FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Editors can create projects" ON public.projects FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND created_by = auth.uid() AND public.is_org_member(owner_id));
CREATE POLICY "Editors can update projects" ON public.projects FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND public.is_org_member(owner_id));
CREATE POLICY "Managers can delete projects" ON public.projects FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));

CREATE POLICY "Members can view project members" ON public.project_members FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Managers can add project members" ON public.project_members FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]) AND public.is_org_member(user_id));
CREATE POLICY "Managers can remove project members" ON public.project_members FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));

CREATE POLICY "Members can view tasks" ON public.tasks FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Editors can create tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND creator_id = auth.uid() AND (assignee_id IS NULL OR public.is_org_member(assignee_id)));
CREATE POLICY "Editors can update tasks" ON public.tasks FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND (assignee_id IS NULL OR public.is_org_member(assignee_id)));
CREATE POLICY "Managers can delete tasks" ON public.tasks FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));

CREATE POLICY "Members can view task comments" ON public.task_comments FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Members can comment on tasks" ON public.task_comments FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND author_id = auth.uid());
CREATE POLICY "Authors can remove own comments" ON public.task_comments FOR DELETE TO authenticated USING (author_id = auth.uid() AND public.is_org_member(organization_id));

CREATE POLICY "Members can view workflows" ON public.workflows FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Editors can create workflows" ON public.workflows FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]) AND created_by = auth.uid());
CREATE POLICY "Editors can update workflows" ON public.workflows FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));
CREATE POLICY "Editors can delete workflows" ON public.workflows FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));
CREATE POLICY "Members can view workflow stages" ON public.workflow_stages FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Editors can add workflow stages" ON public.workflow_stages FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));
CREATE POLICY "Editors can update workflow stages" ON public.workflow_stages FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));
CREATE POLICY "Editors can delete workflow stages" ON public.workflow_stages FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));

CREATE POLICY "Members can view approvals" ON public.approvals FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Members can request approvals" ON public.approvals FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND requested_by = auth.uid() AND public.is_org_member(approver_id));
CREATE POLICY "Approvers can decide or managers can administer approvals" ON public.approvals FOR UPDATE TO authenticated USING (approver_id = auth.uid() OR public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[])) WITH CHECK (approver_id = auth.uid() OR public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]));
CREATE POLICY "Members can view approval history" ON public.approval_history FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Members can view activity" ON public.audit_logs FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_org_role(uuid, public.org_role_key[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_organization(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_organization_member(uuid, uuid, public.org_role_key) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_organization_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, public.org_role_key[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_organization(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_organization_member(uuid, uuid, public.org_role_key) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) TO authenticated;
