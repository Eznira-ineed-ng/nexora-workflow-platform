CREATE OR REPLACE FUNCTION public.is_org_user_member(_organization_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = _organization_id AND m.user_id = _user_id)
$$;
CREATE OR REPLACE FUNCTION public.is_org_colleague(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members me JOIN public.organization_members them ON them.organization_id = me.organization_id WHERE me.user_id = auth.uid() AND them.user_id = _user_id)
$$;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view own or organization colleague profiles" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_org_colleague(id));
ALTER TABLE public.project_members ADD CONSTRAINT project_members_organization_member_fk FOREIGN KEY (organization_id, user_id) REFERENCES public.organization_members(organization_id, user_id) ON DELETE CASCADE;
ALTER TABLE public.projects ADD CONSTRAINT projects_owner_organization_member_fk FOREIGN KEY (organization_id, owner_id) REFERENCES public.organization_members(organization_id, user_id) ON DELETE RESTRICT;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignee_organization_member_fk FOREIGN KEY (organization_id, assignee_id) REFERENCES public.organization_members(organization_id, user_id) ON DELETE SET NULL (assignee_id);
ALTER TABLE public.tasks ADD CONSTRAINT tasks_creator_profile_fk FOREIGN KEY (creator_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.task_comments ADD CONSTRAINT task_comments_author_profile_fk FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.approvals ADD CONSTRAINT approvals_id_organization_unique UNIQUE (id, organization_id);
ALTER TABLE public.approvals ADD CONSTRAINT approvals_requester_profile_fk FOREIGN KEY (requested_by) REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.approvals ADD CONSTRAINT approvals_approver_profile_fk FOREIGN KEY (approver_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.approval_history ADD CONSTRAINT approval_history_tenant_fk FOREIGN KEY (approval_id, organization_id) REFERENCES public.approvals(id, organization_id) ON DELETE CASCADE;
ALTER TABLE public.approval_history ADD CONSTRAINT approval_history_actor_profile_fk FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;
DROP POLICY IF EXISTS "Editors can create projects" ON public.projects;
CREATE POLICY "Editors can create projects" ON public.projects FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND created_by = auth.uid() AND public.is_org_user_member(organization_id, owner_id));
DROP POLICY IF EXISTS "Editors can update projects" ON public.projects;
CREATE POLICY "Editors can update projects" ON public.projects FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND public.is_org_user_member(organization_id, owner_id));
DROP POLICY IF EXISTS "Managers can add project members" ON public.project_members;
CREATE POLICY "Managers can add project members" ON public.project_members FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]) AND public.is_org_user_member(organization_id, user_id));
DROP POLICY IF EXISTS "Editors can create tasks" ON public.tasks;
CREATE POLICY "Editors can create tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND creator_id = auth.uid() AND public.is_org_user_member(organization_id, creator_id) AND (assignee_id IS NULL OR public.is_org_user_member(organization_id, assignee_id)));
DROP POLICY IF EXISTS "Editors can update tasks" ON public.tasks;
CREATE POLICY "Editors can update tasks" ON public.tasks FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND (assignee_id IS NULL OR public.is_org_user_member(organization_id, assignee_id)));
DROP POLICY IF EXISTS "Members can comment on tasks" ON public.task_comments;
CREATE POLICY "Members can comment on tasks" ON public.task_comments FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND author_id = auth.uid() AND public.is_org_user_member(organization_id, author_id));
DROP POLICY IF EXISTS "Members can request approvals" ON public.approvals;
CREATE POLICY "Members can request approvals" ON public.approvals FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']::public.org_role_key[]) AND requested_by = auth.uid() AND public.is_org_user_member(organization_id, requested_by) AND public.is_org_user_member(organization_id, approver_id));
CREATE OR REPLACE FUNCTION public.add_organization_member(_organization_id uuid, _user_id uuid, _role public.org_role_key DEFAULT 'member')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_role_id uuid; v_member_id uuid; v_existing_role public.org_role_key; v_caller_is_owner boolean;
BEGIN
  IF NOT public.has_org_role(_organization_id, ARRAY['owner','admin']::public.org_role_key[]) THEN RAISE EXCEPTION 'Not authorized to add members'; END IF;
  IF _role = 'owner' THEN RAISE EXCEPTION 'Owner assignment requires an ownership transfer'; END IF;
  SELECT public.has_org_role(_organization_id, ARRAY['owner']::public.org_role_key[]) INTO v_caller_is_owner;
  SELECT r.key INTO v_existing_role FROM public.organization_members m JOIN public.organization_roles r ON r.id = m.role_id WHERE m.organization_id = _organization_id AND m.user_id = _user_id;
  IF NOT v_caller_is_owner AND (_role IN ('admin','manager') OR v_existing_role IN ('admin','manager')) THEN RAISE EXCEPTION 'Only the owner can assign or change elevated roles'; END IF;
  SELECT id INTO v_role_id FROM public.organization_roles WHERE organization_id = _organization_id AND key = _role;
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Role not found'; END IF;
  INSERT INTO public.organization_members (organization_id, user_id, role_id) VALUES (_organization_id, _user_id, v_role_id) ON CONFLICT (organization_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id RETURNING id INTO v_member_id;
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, resource_id, details) VALUES (_organization_id, auth.uid(), CASE WHEN v_existing_role IS NULL THEN 'member.added' ELSE 'member.role_changed' END, 'organization_member', v_member_id, jsonb_build_object('role', _role));
  RETURN v_member_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.remove_organization_member(_organization_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_role public.org_role_key; v_caller_is_owner boolean;
BEGIN
  SELECT r.key INTO v_role FROM public.organization_members m JOIN public.organization_roles r ON r.id = m.role_id WHERE m.organization_id = _organization_id AND m.user_id = _user_id;
  IF v_role IS NULL THEN RETURN false; END IF;
  SELECT public.has_org_role(_organization_id, ARRAY['owner']::public.org_role_key[]) INTO v_caller_is_owner;
  IF auth.uid() <> _user_id AND NOT public.has_org_role(_organization_id, ARRAY['owner','admin']::public.org_role_key[]) THEN RAISE EXCEPTION 'Not authorized to remove members'; END IF;
  IF v_role = 'owner' THEN RAISE EXCEPTION 'Transfer ownership before removing an owner'; END IF;
  IF NOT v_caller_is_owner AND v_role IN ('admin','manager') THEN RAISE EXCEPTION 'Only the owner can remove elevated members'; END IF;
  DELETE FROM public.organization_members WHERE organization_id = _organization_id AND user_id = _user_id;
  INSERT INTO public.audit_logs (organization_id, actor_id, action, resource_type, details) VALUES (_organization_id, auth.uid(), 'member.removed', 'organization_member', jsonb_build_object('user_id', _user_id));
  RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION public.validate_approval_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.id IS DISTINCT FROM NEW.id OR OLD.organization_id IS DISTINCT FROM NEW.organization_id OR OLD.project_id IS DISTINCT FROM NEW.project_id OR OLD.task_id IS DISTINCT FROM NEW.task_id OR OLD.requested_by IS DISTINCT FROM NEW.requested_by OR OLD.approver_id IS DISTINCT FROM NEW.approver_id OR OLD.request_comment IS DISTINCT FROM NEW.request_comment OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN RAISE EXCEPTION 'Approval request details cannot be changed'; END IF;
  IF OLD.status <> 'Pending' OR NEW.status NOT IN ('Approved','Rejected') THEN RAISE EXCEPTION 'Only pending approvals can receive one decision'; END IF;
  IF auth.uid() <> OLD.approver_id AND NOT public.has_org_role(OLD.organization_id, ARRAY['owner','admin','manager']::public.org_role_key[]) THEN RAISE EXCEPTION 'Not authorized to decide this approval'; END IF;
  NEW.decided_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS approval_decision_history ON public.approvals;
DROP TRIGGER IF EXISTS approval_decision_validate ON public.approvals;
CREATE TRIGGER approval_decision_validate BEFORE UPDATE ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.validate_approval_decision();
CREATE OR REPLACE FUNCTION public.record_approval_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'Pending' AND NEW.status IN ('Approved','Rejected') THEN INSERT INTO public.approval_history (organization_id, approval_id, actor_id, action, comment) VALUES (NEW.organization_id, NEW.id, auth.uid(), NEW.status, COALESCE(NEW.decision_comment, '')); END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS approval_decision_record_history ON public.approvals;
CREATE TRIGGER approval_decision_record_history AFTER UPDATE ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.record_approval_decision();
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_approval_request() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_approval_decision() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_approval_decision() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_project_or_task() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_org_user_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_org_colleague(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_org_role(uuid, public.org_role_key[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_organization(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.add_organization_member(uuid, uuid, public.org_role_key) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_user_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_colleague(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, public.org_role_key[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_organization(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_organization_member(uuid, uuid, public.org_role_key) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) TO authenticated;
REVOKE UPDATE ON public.approvals FROM authenticated;
GRANT UPDATE (status, decision_comment) ON public.approvals TO authenticated;
