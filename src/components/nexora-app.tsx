import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Activity, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardList, Clock3, FileCheck2, FolderKanban, Gauge, LayoutDashboard, LoaderCircle, LogOut, Menu, Plus, Search, Settings2, ShieldCheck, UsersRound, Workflow, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { OrganizationWorkspace, Project, Task } from "@/lib/organization";
import { canCreateProjects, canManageWorkflows } from "@/lib/permissions";
import type { User } from "@supabase/supabase-js";
import type { Tables } from "@/integrations/supabase/types";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export type WorkspaceSection = "dashboard" | "projects" | "tasks" | "workflows" | "approvals" | "team" | "activity" | "settings";
type WorkspacePath = "/dashboard" | "/projects" | "/tasks" | "/workflows" | "/approvals" | "/team" | "/activity" | "/settings";

type WorkspaceData = {
  projects: Project[];
  tasks: Task[];
  workflows: Tables<"workflows">[];
  approvals: Tables<"approvals">[];
  members: Array<{ user_id: string; role: { key: string; name: string } | null; profile: { display_name: string | null; avatar_url: string | null } | null; joined_at: string }>;
  activity: Tables<"audit_logs">[];
};

type Props = { section: WorkspaceSection };

const navigation: Array<{ label: string; to: WorkspacePath; section: WorkspaceSection; icon: typeof LayoutDashboard }> = [
  { label: "Overview", to: "/dashboard", section: "dashboard", icon: LayoutDashboard },
  { label: "Projects", to: "/projects", section: "projects", icon: FolderKanban },
  { label: "Tasks", to: "/tasks", section: "tasks", icon: ClipboardList },
  { label: "Workflows", to: "/workflows", section: "workflows", icon: Workflow },
  { label: "Approvals", to: "/approvals", section: "approvals", icon: FileCheck2 },
  { label: "Team", to: "/team", section: "team", icon: UsersRound },
  { label: "Activity", to: "/activity", section: "activity", icon: Activity },
  { label: "Settings", to: "/settings", section: "settings", icon: Settings2 },
];

const sectionTitles: Record<WorkspaceSection, { title: string; eyebrow: string }> = {
  dashboard: { title: "Your organization, at a glance", eyebrow: "OVERVIEW" },
  projects: { title: "Projects", eyebrow: "DELIVERY" },
  tasks: { title: "Tasks", eyebrow: "DELIVERY" },
  workflows: { title: "Workflows", eyebrow: "OPERATIONS" },
  approvals: { title: "Approvals", eyebrow: "GOVERNANCE" },
  team: { title: "Team", eyebrow: "ORGANIZATION" },
  activity: { title: "Activity", eyebrow: "AUDIT TRAIL" },
  settings: { title: "Settings", eyebrow: "PREFERENCES" },
};

const emptyWorkspace: WorkspaceData = { projects: [], tasks: [], workflows: [], approvals: [], members: [], activity: [] };

export function NexoraApp({ section }: Props) {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspace, setWorkspace] = useState<OrganizationWorkspace | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationWorkspace[]>([]);
  const [profileName, setProfileName] = useState("");
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [data, setData] = useState<WorkspaceData>(emptyWorkspace);
  const [dataBusy, setDataBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [createOrganizationOpen, setCreateOrganizationOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("All");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data: result }) => {
      if (active) { setUser(result.user); setAuthReady(true); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setUser(session?.user ?? null);
        setAuthReady(true);
        if (event === "SIGNED_OUT") {
          setWorkspace(null);
          setOrganizations([]);
          setData(emptyWorkspace);
          void navigate({ to: "/auth" });
        }
        if (session?.user && event !== "SIGNED_OUT") {
          const destination = window.sessionStorage.getItem("nexora-auth-destination");
          if (destination) {
            window.sessionStorage.removeItem("nexora-auth-destination");
            const safeDestination = destination.startsWith("/") && !destination.startsWith("//") && !destination.includes("\\") ? destination : "/";
            const paths: WorkspacePath[] = ["/dashboard", "/projects", "/tasks", "/workflows", "/approvals", "/team", "/activity", "/settings"];
            const path = paths.find((candidate) => candidate === safeDestination) ?? "/dashboard";
            void navigate({ to: path });
          }
        }
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadWorkspace() {
      if (!user) { setWorkspace(null); setWorkspaceReady(true); return; }
      setWorkspaceReady(false);
      const { data: records, error } = await supabase.from("organization_members").select("*, organization:organizations(*), role:organization_roles(*)").eq("user_id", user.id).order("joined_at", { ascending: true });
      const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
      if (!active) return;
      setProfileName(profile?.display_name || String(user.user_metadata["display_name"] ?? user.email?.split("@")[0] ?? "NEXORA user"));
      if (error) { toast.error("Could not load your organization. Please try again."); setWorkspace(null); }
      const available = (records ?? []).flatMap((record) => {
        const organization = record.organization as OrganizationWorkspace["organization"] | null;
        if (!organization) return [];
        return [{ organization, member: record, role: record.role as OrganizationWorkspace["role"] }];
      });
      setOrganizations(available);
      setWorkspace(available[0] ?? null);
      setWorkspaceReady(true);
    }
    void loadWorkspace();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    let active = true;
    async function loadData() {
      if (!workspace) { setData(emptyWorkspace); return; }
      setData(emptyWorkspace);
      setDataBusy(true);
      const orgId = workspace.organization.id;
      const [projects, tasks, workflows, approvals, members, activity] = await Promise.all([
        supabase.from("projects").select("*").eq("organization_id", orgId).order("updated_at", { ascending: false }).limit(100),
        supabase.from("tasks").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(200),
        supabase.from("workflows").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100),
        supabase.from("approvals").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100),
        supabase.from("organization_members").select("user_id, joined_at, role:organization_roles(key, name), profile:profiles(display_name, avatar_url)").eq("organization_id", orgId).order("joined_at", { ascending: true }).limit(100),
        supabase.from("audit_logs").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(20),
      ]);
      if (!active) return;
      const errors = [projects.error, tasks.error, workflows.error, approvals.error, members.error, activity.error].filter(Boolean);
      if (errors.length) toast.error("Some workspace information could not be loaded.");
      setData({ projects: projects.data ?? [], tasks: tasks.data ?? [], workflows: workflows.data ?? [], approvals: approvals.data ?? [], members: (members.data ?? []) as WorkspaceData["members"], activity: activity.data ?? [] });
      setDataBusy(false);
    }
    void loadData();
    return () => { active = false; };
  }, [workspace]);

  async function refresh() {
    if (!workspace) return;
    const orgId = workspace.organization.id;
    const [projects, tasks, workflows, approvals, members, activity] = await Promise.all([
      supabase.from("projects").select("*").eq("organization_id", orgId).order("updated_at", { ascending: false }).limit(100),
      supabase.from("tasks").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(200),
      supabase.from("workflows").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100),
      supabase.from("approvals").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100),
      supabase.from("organization_members").select("user_id, joined_at, role:organization_roles(key, name), profile:profiles(display_name, avatar_url)").eq("organization_id", orgId).order("joined_at", { ascending: true }).limit(100),
      supabase.from("audit_logs").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(20),
    ]);
    setData({ projects: projects.data ?? [], tasks: tasks.data ?? [], workflows: workflows.data ?? [], approvals: approvals.data ?? [], members: (members.data ?? []) as WorkspaceData["members"], activity: activity.data ?? [] });
  }

  async function createOrganization(name: string) {
    const { data: id, error } = await supabase.rpc("create_organization", { _name: name.trim() });
    if (error) { toast.error(error.message); return; }
    const { data: memberships, error: reloadError } = await supabase.from("organization_members").select("*, organization:organizations(*), role:organization_roles(*)").eq("organization_id", id).eq("user_id", user?.id ?? "").limit(1);
    if (reloadError || !memberships?.[0]) { toast.error("Workspace created, but it could not be opened yet."); return; }
    const record = memberships[0];
    const created = { organization: record.organization as OrganizationWorkspace["organization"], member: record, role: record.role as OrganizationWorkspace["role"] };
    setOrganizations((current) => [...current, created]);
    setWorkspace(created);
    setCreateOrganizationOpen(false);
    toast.success("Your organization workspace is ready.");
  }

  async function createProject(form: { name: string; description: string; status: string; priority: string; due_date: string }) {
    if (!workspace || !user) return;
    const { error } = await supabase.from("projects").insert({ ...form, organization_id: workspace.organization.id, owner_id: user.id, created_by: user.id, due_date: form.due_date || null });
    if (error) { toast.error(error.message); return; }
    toast.success("Project created."); setProjectOpen(false); await refresh();
  }

  async function createTask(form: { title: string; description: string; priority: string; due_date: string; project_id: string }) {
    if (!workspace || !user) return;
    const { error } = await supabase.from("tasks").insert({ title: form.title, description: form.description, priority: form.priority, due_date: form.due_date || null, project_id: form.project_id || null, organization_id: workspace.organization.id, creator_id: user.id, assignee_id: user.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Task created."); setTaskOpen(false); await refresh();
  }

  async function createWorkflow(form: { name: string; description: string; stages: string[] }) {
    if (!workspace || !user) return;
    const { data: workflow, error } = await supabase.from("workflows").insert({ name: form.name.trim(), description: form.description.trim(), organization_id: workspace.organization.id, created_by: user.id }).select("id").single();
    if (error || !workflow) { toast.error(error?.message ?? "Could not create workflow."); return; }
    const stages = form.stages.map((name, position) => ({ name: name.trim(), position, workflow_id: workflow.id, organization_id: workspace.organization.id })).filter((stage) => stage.name);
    const result = stages.length ? await supabase.from("workflow_stages").insert(stages) : { error: null };
    if (result.error) toast.error("Workflow created, but stages could not be saved."); else toast.success("Workflow created.");
    setWorkflowOpen(false); await refresh();
  }

  async function createApproval(form: { task_id: string; approver_id: string; request_comment: string }) {
    if (!workspace || !user) return;
    const { error } = await supabase.from("approvals").insert({ task_id: form.task_id, approver_id: form.approver_id, request_comment: form.request_comment.trim(), organization_id: workspace.organization.id, requested_by: user.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Approval requested."); setApprovalOpen(false); await refresh();
  }

  async function updateTask(id: string, patch: Pick<Task, "status">) {
    const { error } = await supabase.from("tasks").update(patch).eq("id", id);
    if (error) toast.error(error.message); else await refresh();
  }

  async function decideApproval(id: string, status: "Approved" | "Rejected") {
    const { error } = await supabase.from("approvals").update({ status, decision_comment: status === "Approved" ? "Approved in NEXORA" : "Returned for changes" }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(`Request ${status.toLowerCase()}.`); await refresh(); }
  }

  async function updateOrganization(name: string) {
    if (!workspace) return;
    const { error } = await supabase.from("organizations").update({ name: name.trim() }).eq("id", workspace.organization.id);
    if (error) toast.error(error.message); else { setWorkspace({ ...workspace, organization: { ...workspace.organization, name: name.trim() } }); toast.success("Organization details saved."); }
  }

  async function updateProfile(displayName: string) {
    if (!user) return;
    const { error } = await supabase.from("profiles").upsert({ id: user.id, display_name: displayName.trim() }, { onConflict: "id" });
    if (error) toast.error(error.message); else { setProfileName(displayName.trim()); toast.success("Profile saved."); await refresh(); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    await navigate({ to: "/auth" });
  }

  const filteredProjects = useMemo(() => data.projects.filter((project) => `${project.name} ${project.description}`.toLowerCase().includes(search.toLowerCase()) && (projectFilter === "All" || project.status === projectFilter)), [data.projects, projectFilter, search]);
  const filteredTasks = useMemo(() => data.tasks.filter((task) => `${task.title} ${task.description}`.toLowerCase().includes(search.toLowerCase())), [data.tasks, search]);

  if (!authReady || (user && !workspaceReady)) return <LoadingScreen />;
  if (!user) return <SignedOut onSignIn={() => void navigate({ to: "/auth" })} />;
  if (!workspace) return <Onboarding name={String(user.user_metadata["display_name"] ?? user.email?.split("@")[0] ?? "there")} onCreate={() => setCreateOrganizationOpen(true)} onSignOut={() => void signOut()} />;

  const page = sectionTitles[section];
  const overdue = data.tasks.filter((task) => task.due_date && task.due_date < today() && task.status !== "Completed");
  const openTasks = data.tasks.filter((task) => task.status !== "Completed");
  const pendingApprovals = data.approvals.filter((approval) => approval.status === "Pending");
  const activeProjects = data.projects.filter((project) => project.status === "Active");
  const displayName = profileName || String(user.user_metadata["display_name"] ?? user.email?.split("@")[0] ?? "NEXORA user");

  return <div className="min-h-screen bg-background text-foreground">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col bg-sidebar text-sidebar-foreground lg:flex">
      <div className="flex h-[76px] items-center gap-3 border-b border-sidebar-border px-6"><BrandSymbol /><span className="font-display text-lg font-bold tracking-wide">NEXORA</span><span className="ml-auto rounded-sm border border-sidebar-border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-sidebar-foreground/55">BETA</span></div>
      <div className="relative border-b border-sidebar-border px-4 py-4"><button type="button" aria-expanded={switcherOpen} onClick={() => organizations.length > 1 && setSwitcherOpen((open) => !open)} className={`flex w-full items-center gap-3 rounded-md border border-sidebar-border bg-sidebar-accent px-3 py-2.5 text-left transition-colors ${organizations.length > 1 ? "hover:bg-sidebar-accent/80" : "cursor-default"}`}><span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-sidebar-primary/15 text-sm font-semibold text-sidebar-primary">{initial(workspace.organization.name)}</span><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{workspace.organization.name}</span><span className="mt-0.5 block text-[11px] capitalize text-sidebar-foreground/55">{workspace.role?.name ?? "Member"} workspace</span></span>{organizations.length > 1 && <ChevronDown className="size-4 text-sidebar-foreground/50" />}</button>{switcherOpen && organizations.length > 1 && <div className="absolute left-4 right-4 top-[calc(100%-8px)] z-40 border border-sidebar-border bg-sidebar p-1 shadow-lg">{organizations.map((item) => <button key={item.organization.id} type="button" onClick={() => { if (item.organization.id !== workspace.organization.id) { setData(emptyWorkspace); setDataBusy(true); } setWorkspace(item); setSwitcherOpen(false); }} className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left text-xs hover:bg-sidebar-accent"><span className="flex size-6 items-center justify-center rounded-sm bg-sidebar-primary/15 text-sidebar-primary">{initial(item.organization.name)}</span><span className="min-w-0 flex-1 truncate">{item.organization.name}</span>{item.organization.id === workspace.organization.id && <Check className="size-3.5 text-sidebar-primary" />}</button>)}</div>}</div>
      <div className="px-4 pt-6"><p className="mb-3 px-2 text-[10px] font-semibold uppercase text-sidebar-foreground/45">Workspace</p><nav className="space-y-1">{navigation.slice(0, 6).map((item) => <NavItem key={item.section} {...item} active={section === item.section} close={() => setMobileNav(false)} />)}</nav><p className="mb-3 mt-7 px-2 text-[10px] font-semibold uppercase text-sidebar-foreground/45">Manage</p><nav className="space-y-1">{navigation.slice(6).map((item) => <NavItem key={item.section} {...item} active={section === item.section} close={() => setMobileNav(false)} />)}</nav></div>
      <div className="mt-auto px-4 pb-4"><div className="mb-4 border-t border-sidebar-border" /><div className="flex items-center gap-3 px-2"><Avatar className="size-8 rounded-sm"><AvatarFallback className="rounded-sm bg-sidebar-accent text-xs text-sidebar-foreground">{initial(displayName)}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{displayName}</p><p className="truncate text-[10px] text-sidebar-foreground/50">{user.email}</p></div><button title="Sign out" aria-label="Sign out" onClick={() => void signOut()} className="flex size-8 items-center justify-center rounded-md text-sidebar-foreground/55 hover:bg-sidebar-accent hover:text-sidebar-foreground"><LogOut className="size-4" /></button></div></div>
    </aside>

    {mobileNav && <div className="fixed inset-0 z-50 bg-foreground/35 lg:hidden" onClick={() => setMobileNav(false)}><aside className="flex h-full w-[280px] flex-col bg-sidebar text-sidebar-foreground" onClick={(event) => event.stopPropagation()}><div className="flex h-[70px] items-center justify-between border-b border-sidebar-border px-5"><BrandSymbol /><span className="mr-auto ml-3 font-display font-bold">NEXORA</span><Button size="icon" variant="ghost" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X className="size-4" /></Button></div><nav className="space-y-1 p-4">{navigation.map((item) => <NavItem key={item.section} {...item} active={section === item.section} close={() => setMobileNav(false)} />)}</nav><div className="mt-auto border-t border-sidebar-border px-5 py-4 text-xs"><p className="font-semibold">{displayName}</p><p className="mt-1 text-sidebar-foreground/55">{user.email}</p><Button variant="ghost" onClick={() => void signOut()} className="mt-3 h-8 px-0 text-sidebar-foreground"><LogOut className="size-4" /> Sign out</Button></div></aside></div>}

    <div className="lg:pl-[252px]">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-8">
        <div className="flex items-center gap-3"><Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu className="size-5" /></Button><div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><span>Workspace</span><span className="text-border">/</span><span className="font-medium text-foreground">{page.title}</span></div><div className="sm:hidden font-display text-base font-bold">{page.title}</div></div>
        <div className="flex items-center gap-2 sm:gap-3"><div className="relative hidden w-[220px] md:block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-9 border-0 bg-muted pl-9 pr-12 text-xs shadow-none" placeholder="Search workspace" value={search} onChange={(event) => setSearch(event.target.value)} /><span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border px-1 py-0.5 text-[9px] text-muted-foreground">⌘ K</span></div><Link to="/approvals" aria-label="View approval requests" className="relative flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><Bell className="size-4" />{pendingApprovals.length > 0 && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-destructive" />}</Link><div className="hidden h-7 w-px bg-border sm:block" /><Avatar className="size-8 rounded-sm"><AvatarFallback className="rounded-sm bg-accent text-xs font-semibold text-accent-foreground">{initial(displayName)}</AvatarFallback></Avatar></div>
      </header>

      <main className="mx-auto max-w-[1450px] px-4 py-7 sm:px-8 sm:py-9">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[10px] font-bold uppercase text-primary">{page.eyebrow}</p><h1 className="font-display text-[26px] font-bold leading-tight sm:text-[32px]">{section === "dashboard" ? `Good ${greeting()}, ${firstName(displayName)}.` : page.title}</h1><p className="mt-2 text-sm text-muted-foreground">{section === "dashboard" ? "Here’s what’s moving across your workspace." : descriptionFor(section)}</p></div><div className="flex gap-2"><Button variant="outline" className="hidden h-9 sm:flex" onClick={() => void refresh()} disabled={dataBusy}><ArrowUpRight className="size-4" /> Refresh</Button>{(section === "dashboard" || section === "projects") && canCreateProjects(workspace.role?.key ?? "viewer") && <Button size="sm" className="h-9" onClick={() => setProjectOpen(true)}><Plus className="size-4" /> New project</Button>}{section === "tasks" && canCreateProjects(workspace.role?.key ?? "viewer") && <Button size="sm" className="h-9" onClick={() => setTaskOpen(true)}><Plus className="size-4" /> New task</Button>}{section === "workflows" && canManageWorkflows(workspace.role?.key ?? "viewer") && <Button size="sm" className="h-9" onClick={() => setWorkflowOpen(true)}><Plus className="size-4" /> New workflow</Button>}{section === "approvals" && canCreateProjects(workspace.role?.key ?? "viewer") && <Button size="sm" className="h-9" onClick={() => setApprovalOpen(true)}><Plus className="size-4" /> Request approval</Button>}</div></div>

        {dataBusy && <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-3 animate-spin" /> Syncing workspace data</div>}
        {section === "dashboard" && <Dashboard data={data} projects={filteredProjects} overdue={overdue} openTasks={openTasks} pending={pendingApprovals} canCreate={canCreateProjects(workspace.role?.key ?? "viewer")} onProject={() => setProjectOpen(true)} onTask={() => setTaskOpen(true)} onApproval={() => setApprovalOpen(true)} />}
        {section === "projects" && <ProjectsTable rows={filteredProjects} filter={projectFilter} setFilter={setProjectFilter} onCreate={() => setProjectOpen(true)} />}
        {section === "tasks" && <TasksTable rows={filteredTasks} projects={data.projects} onCreate={() => setTaskOpen(true)} onStatus={updateTask} />}
        {section === "workflows" && <WorkflowsSection rows={data.workflows} onCreate={() => setWorkflowOpen(true)} />}
        {section === "approvals" && <ApprovalsSection rows={data.approvals} tasks={data.tasks} onCreate={() => setApprovalOpen(true)} onDecision={decideApproval} currentUserId={user.id} canManage={workspace.role?.key === "owner" || workspace.role?.key === "admin" || workspace.role?.key === "manager"} />}
        {section === "team" && <TeamSection rows={data.members} role={workspace.role?.key ?? "viewer"} />}
        {section === "activity" && <ActivitySection rows={data.activity} />}
        {section === "settings" && <SettingsSection organization={workspace.organization} displayName={displayName} role={workspace.role?.name ?? "Member"} canManageOrganization={workspace.role?.key === "owner" || workspace.role?.key === "admin"} onSaveOrganization={updateOrganization} onSaveProfile={updateProfile} />}
      </main>
      <footer className="flex items-center justify-between border-t border-border px-4 py-4 text-[11px] text-muted-foreground sm:px-8"><span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-primary" /> All systems operational</span><span className="hidden sm:block">NEXORA · {workspace.organization.name}</span><span className="flex items-center gap-1"><ShieldCheck className="size-3.5" /> Secure workspace</span></footer>
    </div>

    <OrganizationDialog open={createOrganizationOpen} onOpenChange={setCreateOrganizationOpen} onSubmit={createOrganization} />
    <EntityDialog open={projectOpen} onOpenChange={setProjectOpen} title="Create project" description="Give this initiative a home in your organization." submitLabel="Create project" onSubmit={(value) => createProject({ name: value.name, description: value.description, status: value.status, priority: value.priority, due_date: value.due_date })} type="project" />
    <EntityDialog open={taskOpen} onOpenChange={setTaskOpen} title="Create task" description="Add a clear next step to your team's work." submitLabel="Create task" type="task" projects={data.projects} onSubmit={(value) => createTask({ title: value.name, description: value.description, priority: value.priority, due_date: value.due_date, project_id: value.project_id })} />
    <WorkflowDialog open={workflowOpen} onOpenChange={setWorkflowOpen} onSubmit={createWorkflow} />
    <ApprovalDialog open={approvalOpen} onOpenChange={setApprovalOpen} tasks={data.tasks} members={data.members} currentUserId={user.id} onSubmit={createApproval} />
  </div>;
}

function Dashboard({ data, projects, overdue, openTasks, pending, canCreate, onProject, onTask, onApproval }: { data: WorkspaceData; projects: Project[]; overdue: Task[]; openTasks: Task[]; pending: Tables<"approvals">[]; canCreate: boolean; onProject: () => void; onTask: () => void; onApproval: () => void }) {
  const stats = [
    { label: "Total projects", value: data.projects.length, note: `${data.projects.filter((item) => item.status === "Planning").length} in planning`, icon: FolderKanban, tint: "stat-green" },
    { label: "Active projects", value: data.projects.filter((item) => item.status === "Active").length, note: "In delivery now", icon: Gauge, tint: "stat-blue" },
    { label: "Open tasks", value: openTasks.length, note: `${data.tasks.filter((item) => item.status === "In Progress").length} in progress`, icon: ClipboardList, tint: "stat-gold" },
    { label: "Needs attention", value: overdue.length + pending.length, note: `${overdue.length} overdue · ${pending.length} approvals`, icon: Clock3, tint: "stat-red" },
  ];
  const deadlines = [...openTasks].filter((task) => task.due_date).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).slice(0, 5);
  const activity = data.activity.slice(0, 5);
  return <>
    <section className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map((item) => <div className="stat-panel min-w-0 border border-border bg-card p-4 sm:p-5" key={item.label}><div className="flex items-start justify-between gap-2"><div><p className="text-[11px] font-medium text-muted-foreground">{item.label}</p><p className="mt-2 font-display text-3xl font-bold leading-none">{item.value}</p></div><span className={`stat-icon ${item.tint} flex size-8 shrink-0 items-center justify-center rounded-sm`}><item.icon className="size-4" /></span></div><p className="mt-4 truncate text-[10px] text-muted-foreground">{item.note}</p></div>)}</section>
    <section className="mb-6 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <div className="border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-display text-sm font-bold">Project portfolio</h2><p className="mt-1 text-[11px] text-muted-foreground">Current delivery across your organization</p></div><Link to="/projects" className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">All projects <ArrowUpRight className="size-3.5" /></Link></div>{projects.length === 0 ? <EmptyState title="No projects to show" description="Create your first project to organize work and deadlines." action={canCreate ? "Create project" : undefined} onClick={canCreate ? onProject : undefined} /> : <div className="space-y-4 p-4 sm:p-5">{projects.slice(0, 4).map((project) => { const tasks = data.tasks.filter((task) => task.project_id === project.id); const completed = tasks.filter((task) => task.status === "Completed").length; const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : project.status === "Completed" ? 100 : 0; return <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(145px,1.3fr)_minmax(110px,1fr)_60px_74px]" key={project.id}><div className="min-w-0"><p className="truncate text-xs font-semibold">{project.name}</p><p className="mt-1 truncate text-[10px] text-muted-foreground">{project.description || "No description"}</p></div><div className="col-span-2 h-1.5 overflow-hidden rounded-sm bg-muted sm:col-span-1"><span className="block h-full rounded-sm bg-primary transition-all" style={{ width: `${progress}%` }} /></div><span className="hidden text-right text-[10px] text-muted-foreground sm:block">{progress}%</span><StatusBadge value={project.status} /></div>; })}</div>}</div>
      <div className="border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-display text-sm font-bold">Upcoming deadlines</h2><p className="mt-1 text-[11px] text-muted-foreground">Next due dates on open tasks</p></div><CalendarDays className="size-4 text-muted-foreground" /></div>{deadlines.length ? <div className="divide-y divide-border">{deadlines.map((task) => <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"><div className="min-w-0"><p className="truncate text-xs font-medium">{task.title}</p><p className="mt-1 text-[10px] text-muted-foreground">{projectName(data.projects, task.project_id) ?? "No project"}</p></div><div className="shrink-0 text-right"><p className="text-[11px] font-semibold">{formatDate(task.due_date)}</p><p className={`mt-1 text-[10px] ${task.due_date && task.due_date < today() ? "text-destructive" : "text-muted-foreground"}`}>{task.due_date && task.due_date < today() ? "Overdue" : relativeDate(task.due_date)}</p></div></div>)}</div> : <EmptyState title="No upcoming deadlines" description="Add due dates to your tasks to keep work on track." action={canCreate ? "Add a task" : undefined} onClick={canCreate ? onTask : undefined} />}</div>
    </section>
    <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <div className="border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-display text-sm font-bold">Recent activity</h2><p className="mt-1 text-[11px] text-muted-foreground">Changes across your workspace</p></div><Link to="/activity" className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">View all <ArrowUpRight className="size-3.5" /></Link></div>{activity.length ? <div className="divide-y divide-border">{activity.map((event) => <ActivityRow event={event} key={event.id} />)}</div> : <EmptyState title="Your activity will appear here" description="Project and task changes are recorded automatically." />}</div>
      <div className="border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-display text-sm font-bold">Approval queue</h2><p className="mt-1 text-[11px] text-muted-foreground">Requests waiting on a decision</p></div><span className="flex size-7 items-center justify-center rounded-sm bg-accent text-xs font-semibold text-accent-foreground">{pending.length}</span></div>{pending.length ? <div className="divide-y divide-border">{pending.slice(0, 4).map((item) => <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"><div className="min-w-0"><p className="truncate text-xs font-semibold">{item.task_id ? taskTitle(data.tasks, item.task_id) : projectName(data.projects, item.project_id)}</p><p className="mt-1 text-[10px] text-muted-foreground">Requested {formatDate(item.created_at.slice(0, 10))}</p></div><Badge variant="outline" className="shrink-0 text-[10px]">Pending</Badge></div>)}</div> : <EmptyState title="All caught up" description="New approval requests will appear here." action="Request approval" onClick={onApproval} />}</div>
    </section>
  </>;
}

function ProjectsTable({ rows, filter, setFilter, onCreate }: { rows: Project[]; filter: string; setFilter: (value: string) => void; onCreate: () => void }) {
  return <div className="border border-border bg-card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-display text-sm font-bold">All projects</h2><p className="mt-1 text-[11px] text-muted-foreground">{rows.length} projects in this view</p></div><Select value={filter} onValueChange={(value) => setFilter(value ?? "All")}><SelectTrigger className="h-8 w-[142px] text-xs"><SelectValue placeholder="All statuses" /></SelectTrigger><SelectContent><SelectItem value="All">All statuses</SelectItem>{["Planning", "Active", "On Hold", "Completed", "Archived"].map((item) => <SelectItem value={item} key={item}>{item}</SelectItem>)}</SelectContent></Select></div>{rows.length ? <Table><TableHeader><TableRow><TableHead>Project</TableHead><TableHead>Status</TableHead><TableHead>Priority</TableHead><TableHead>Due date</TableHead></TableRow></TableHeader><TableBody>{rows.map((project) => <TableRow key={project.id}><TableCell className="min-w-[190px]"><p className="font-semibold text-foreground">{project.name}</p><p className="mt-1 max-w-[320px] truncate text-xs text-muted-foreground">{project.description || "No description"}</p></TableCell><TableCell><StatusBadge value={project.status} /></TableCell><TableCell><PriorityBadge value={project.priority} /></TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(project.due_date)}</TableCell></TableRow>)}</TableBody></Table> : <EmptyState title="No projects found" description="Create a project to bring a new initiative into this workspace." action="Create project" onClick={onCreate} />}</div>;
}

function TasksTable({ rows, projects, onCreate, onStatus }: { rows: Task[]; projects: Project[]; onCreate: () => void; onStatus: (id: string, status: Pick<Task, "status">) => void }) {
  return <div className="border border-border bg-card"><div className="border-b border-border px-4 py-4 sm:px-5"><h2 className="font-display text-sm font-bold">Work queue</h2><p className="mt-1 text-[11px] text-muted-foreground">{rows.filter((task) => task.status !== "Completed").length} open · {rows.length} total</p></div>{rows.length ? <Table><TableHeader><TableRow><TableHead>Task</TableHead><TableHead>Project</TableHead><TableHead>Priority</TableHead><TableHead>Status</TableHead><TableHead>Due date</TableHead></TableRow></TableHeader><TableBody>{rows.map((task) => <TableRow key={task.id}><TableCell className="min-w-[210px]"><p className="font-semibold text-foreground">{task.title}</p><p className="mt-1 max-w-[320px] truncate text-xs text-muted-foreground">{task.description || "No description"}</p></TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{projectName(projects, task.project_id) ?? "—"}</TableCell><TableCell><PriorityBadge value={task.priority} /></TableCell><TableCell><Select value={task.status} onValueChange={(status) => { if (status) onStatus(task.id, { status }); }}><SelectTrigger className="h-7 w-[132px] border-0 bg-transparent px-1 text-xs"><SelectValue /></SelectTrigger><SelectContent>{["Todo", "In Progress", "Blocked", "Review", "Completed"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select></TableCell><TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(task.due_date)}</TableCell></TableRow>)}</TableBody></Table> : <EmptyState title="No tasks in the queue" description="Create a task to turn the next step into clear, trackable work." action="Create task" onClick={onCreate} />}</div>;
}

function WorkflowsSection({ rows, onCreate }: { rows: Tables<"workflows">[]; onCreate: () => void }) {
  return <div className="border border-border bg-card"><div className="border-b border-border px-4 py-4 sm:px-5"><h2 className="font-display text-sm font-bold">Workflow library</h2><p className="mt-1 text-[11px] text-muted-foreground">Configurable stages for repeatable operational work</p></div>{rows.length ? <div className="grid gap-px bg-border md:grid-cols-2 xl:grid-cols-3">{rows.map((row) => <div key={row.id} className="bg-card p-5"><div className="flex items-start justify-between gap-3"><div><p className="font-display text-sm font-bold">{row.name}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">{row.description || "No description"}</p></div><StatusBadge value={row.status} /></div><WorkflowStages workflowId={row.id} /></div>)}</div> : <EmptyState title="No workflows defined" description="Create stages for the repeatable steps your team follows." action="Create workflow" onClick={onCreate} />}</div>;
}

function WorkflowStages({ workflowId }: { workflowId: string }) {
  const [stages, setStages] = useState<Tables<"workflow_stages">[]>([]);
  useEffect(() => { let active = true; void supabase.from("workflow_stages").select("*").eq("workflow_id", workflowId).order("position").then(({ data }) => { if (active) setStages(data ?? []); }); return () => { active = false; }; }, [workflowId]);
  return <ol className="mt-5 flex flex-wrap gap-1.5">{stages.map((stage, index) => <li className="flex items-center gap-1.5" key={stage.id}><span className="flex size-6 items-center justify-center rounded-full border border-border text-[10px] font-semibold text-muted-foreground">{index + 1}</span><span className="text-[11px] font-medium">{stage.name}</span>{index < stages.length - 1 && <span className="mx-0.5 text-muted-foreground">→</span>}</li>)}</ol>;
}

function ApprovalsSection({ rows, tasks, onCreate, onDecision, currentUserId, canManage }: { rows: Tables<"approvals">[]; tasks: Task[]; onCreate: () => void; onDecision: (id: string, status: "Approved" | "Rejected") => void; currentUserId: string; canManage: boolean }) {
  return <div className="border border-border bg-card"><div className="border-b border-border px-4 py-4 sm:px-5"><h2 className="font-display text-sm font-bold">Approval requests</h2><p className="mt-1 text-[11px] text-muted-foreground">Review operational requests and record decisions.</p></div>{rows.length ? <div className="divide-y divide-border">{rows.map((row) => <div key={row.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-5"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{row.task_id ? taskTitle(tasks, row.task_id) : "Project approval"}</p><StatusBadge value={row.status} /></div><p className="mt-1 text-xs text-muted-foreground">{row.request_comment || "No request comment"} · {formatDate(row.created_at.slice(0, 10))}</p></div>{row.status === "Pending" && (row.approver_id === currentUserId || canManage) && <div className="flex gap-2"><Button size="sm" variant="outline" className="h-8" onClick={() => onDecision(row.id, "Rejected")}>Return</Button><Button size="sm" className="h-8" onClick={() => onDecision(row.id, "Approved")}><Check className="size-3.5" /> Approve</Button></div>}</div>)}</div> : <EmptyState title="Nothing waiting for review" description="Submit a task for approval when a decision is needed." action="Request approval" onClick={onCreate} />}</div>;
}

function TeamSection({ rows, role }: { rows: WorkspaceData["members"]; role: string }) {
  return <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-4 sm:p-5"><div><h2 className="font-display text-sm font-bold">Organization members</h2><p className="mt-1 text-xs text-muted-foreground">{rows.length} people · Your role: <span className="font-medium capitalize text-foreground">{role}</span></p></div></div><div className="border border-border bg-card">{rows.length ? <Table><TableHeader><TableRow><TableHead>Person</TableHead><TableHead>Role</TableHead><TableHead>Joined</TableHead></TableRow></TableHeader><TableBody>{rows.map((member) => <TableRow key={member.user_id}><TableCell><div className="flex items-center gap-3"><Avatar className="size-8 rounded-sm"><AvatarFallback className="rounded-sm bg-accent text-xs font-semibold text-accent-foreground">{initial(member.profile?.display_name ?? "TM")}</AvatarFallback></Avatar><span className="font-medium">{member.profile?.display_name || "NEXORA member"}</span></div></TableCell><TableCell><Badge variant="outline" className="capitalize">{member.role?.name ?? "Member"}</Badge></TableCell><TableCell className="text-muted-foreground">{formatDate(member.joined_at.slice(0, 10))}</TableCell></TableRow>)}</TableBody></Table> : <EmptyState title="No team members yet" description="Members will appear here when they join this organization." />}</div><p className="text-xs text-muted-foreground">Role changes and removal are restricted to organization owners and admins.</p></div>;
}

function ActivitySection({ rows }: { rows: Tables<"audit_logs">[] }) {
  return <div className="border border-border bg-card"><div className="border-b border-border px-4 py-4 sm:px-5"><h2 className="font-display text-sm font-bold">Organization activity</h2><p className="mt-1 text-[11px] text-muted-foreground">A record of important workspace changes</p></div>{rows.length ? <div className="divide-y divide-border">{rows.map((event) => <ActivityRow event={event} key={event.id} />)}</div> : <EmptyState title="No activity recorded yet" description="Project and task changes will appear here automatically." />}</div>;
}

function SettingsSection({ organization, displayName, role, canManageOrganization, onSaveOrganization, onSaveProfile }: { organization: OrganizationWorkspace["organization"]; displayName: string; role: string; canManageOrganization: boolean; onSaveOrganization: (name: string) => Promise<void>; onSaveProfile: (name: string) => Promise<void> }) {
  const [orgName, setOrgName] = useState(organization.name);
  const [profileName, setProfileName] = useState(displayName);
  useEffect(() => { setOrgName(organization.name); }, [organization.name]);
  return <div className="grid gap-6 xl:grid-cols-[1fr_1fr]"><section className="border border-border bg-card"><div className="border-b border-border px-5 py-4"><h2 className="font-display text-sm font-bold">Organization</h2><p className="mt-1 text-xs text-muted-foreground">Workspace identity and membership details.</p></div><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); void onSaveOrganization(orgName); }}><div className="space-y-2"><Label htmlFor="org-name">Organization name</Label><Input id="org-name" minLength={2} maxLength={120} required value={orgName} onChange={(event) => setOrgName(event.target.value)} disabled={!canManageOrganization} /></div><div className="space-y-2"><Label>Workspace ID</Label><p className="rounded-sm border border-border bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">{organization.slug}</p></div><div className="space-y-2"><Label>Your access</Label><p className="text-sm capitalize">{role}</p></div>{canManageOrganization && <Button type="submit" size="sm">Save organization</Button>}</form></section><section className="border border-border bg-card"><div className="border-b border-border px-5 py-4"><h2 className="font-display text-sm font-bold">Your profile</h2><p className="mt-1 text-xs text-muted-foreground">Details shown to your organization.</p></div><form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); void onSaveProfile(profileName); }}><div className="space-y-2"><Label htmlFor="profile-name">Display name</Label><Input id="profile-name" minLength={2} maxLength={80} required value={profileName} onChange={(event) => setProfileName(event.target.value)} /></div><div className="space-y-2"><Label>Email address</Label><p className="rounded-sm border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">Managed by your sign-in provider</p></div><Button type="submit" size="sm">Save profile</Button></form></section></div>;
}

function ActivityRow({ event }: { event: Tables<"audit_logs"> }) {
  const action = event.action.replaceAll(".", " ").replaceAll("_", " ");
  const label = typeof event.details === "object" && event.details !== null && "name" in event.details && typeof event.details["name"] === "string" ? event.details["name"] : null;
  return <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/60 text-primary"><Activity className="size-3.5" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs"><span className="font-medium capitalize">{action}</span>{label && <span className="text-muted-foreground"> · {label}</span>}</p><p className="mt-1 text-[10px] text-muted-foreground">{event.resource_type} · {formatDate(event.created_at.slice(0, 10))}</p></div><span className="hidden text-[10px] text-muted-foreground sm:block">{relativeDate(event.created_at.slice(0, 10))}</span></div>;
}

function NavItem({ label, to, section, icon: Icon, active, close }: { label: string; to: WorkspacePath; section: WorkspaceSection; icon: typeof LayoutDashboard; active: boolean; close: () => void }) {
  return <Link to={to} onClick={close} className={`group flex h-10 items-center gap-3 rounded-md px-3 text-[13px] transition-colors ${active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-sidebar-foreground/65 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"}`}><Icon className={`size-4 shrink-0 ${active ? "text-sidebar-primary" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground"}`} /><span className="flex-1">{label}</span>{section === "approvals" && <span className="flex size-5 items-center justify-center rounded-full bg-sidebar-primary/15 text-[10px] font-semibold text-sidebar-primary">!</span>}</Link>;
}

function OrganizationDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState(""); const [busy, setBusy] = useState(false);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); await onSubmit(name); setBusy(false); }}><DialogHeader><DialogTitle>Create your organization</DialogTitle><DialogDescription>Set up a private workspace for your team’s operations.</DialogDescription></DialogHeader><div className="my-5 space-y-2"><Label htmlFor="new-organization">Organization name</Label><Input id="new-organization" autoFocus value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required placeholder="Northstar Studio" /></div><DialogFooter><Button type="submit" disabled={busy || name.trim().length < 2}>{busy && <LoaderCircle className="size-4 animate-spin" />}Create workspace</Button></DialogFooter></form></DialogContent></Dialog>;
}

type EntityForm = { name: string; description: string; status: string; priority: string; due_date: string; project_id: string };
function EntityDialog({ open, onOpenChange, title, description, submitLabel, onSubmit, type, projects = [] }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; submitLabel: string; onSubmit: (form: EntityForm) => Promise<void>; type: "project" | "task"; projects?: Project[] }) {
  const [form, setForm] = useState<EntityForm>({ name: "", description: "", status: "Planning", priority: "Medium", due_date: "", project_id: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) setForm({ name: "", description: "", status: "Planning", priority: "Medium", due_date: "", project_id: "" }); }, [open]);
  const set = (key: keyof EntityForm, value: string) => setForm((current) => ({ ...current, [key]: value }));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); await onSubmit(form); setBusy(false); }}><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader><div className="my-5 space-y-4"><div className="space-y-2"><Label htmlFor={`${type}-title`}>{type === "project" ? "Project name" : "Task title"}</Label><Input id={`${type}-title`} value={form.name} onChange={(event) => set("name", event.target.value)} minLength={2} maxLength={type === "project" ? 160 : 200} required placeholder={type === "project" ? "Customer onboarding" : "Prepare kickoff brief"} /></div><div className="space-y-2"><Label htmlFor={`${type}-description`}>Description</Label><Textarea id={`${type}-description`} value={form.description} onChange={(event) => set("description", event.target.value)} maxLength={type === "project" ? 4000 : 5000} placeholder="Add context for your team…" rows={3} /></div><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label>Priority</Label><Select value={form.priority} onValueChange={(value) => value && set("priority", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Low", "Medium", "High", "Urgent"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor={`${type}-due`}>Due date</Label><Input id={`${type}-due`} type="date" value={form.due_date} onChange={(event) => set("due_date", event.target.value)} /></div></div>{type === "project" ? <div className="space-y-2"><Label>Status</Label><Select value={form.status} onValueChange={(value) => value && set("status", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Planning", "Active", "On Hold", "Completed", "Archived"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div> : <div className="space-y-2"><Label>Project</Label><Select value={form.project_id || "none"} onValueChange={(value) => set("project_id", value === "none" ? "" : value ?? "")}><SelectTrigger><SelectValue placeholder="No project" /></SelectTrigger><SelectContent><SelectItem value="none">No project</SelectItem>{projects.map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent></Select></div>}</div><DialogFooter><Button type="submit" disabled={busy || form.name.trim().length < 2}>{busy && <LoaderCircle className="size-4 animate-spin" />}{submitLabel}</Button></DialogFooter></form></DialogContent></Dialog>;
}

function WorkflowDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (form: { name: string; description: string; stages: string[] }) => Promise<void> }) {
  const [name, setName] = useState(""); const [description, setDescription] = useState(""); const [stages, setStages] = useState(["Intake", "In progress", "Review", "Complete"]); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setName(""); setDescription(""); setStages(["Intake", "In progress", "Review", "Complete"]); } }, [open]);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); await onSubmit({ name, description, stages }); setBusy(false); }}><DialogHeader><DialogTitle>Build a workflow</DialogTitle><DialogDescription>Define the stages your team uses to move work forward.</DialogDescription></DialogHeader><div className="my-5 space-y-4"><div className="space-y-2"><Label htmlFor="workflow-name">Workflow name</Label><Input id="workflow-name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Content review" /></div><div className="space-y-2"><Label htmlFor="workflow-description">Description</Label><Textarea id="workflow-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2} /></div><div className="space-y-2"><Label>Stages</Label>{stages.map((stage, index) => <div key={index} className="flex gap-2"><span className="flex size-9 shrink-0 items-center justify-center border border-border bg-muted text-xs text-muted-foreground">{index + 1}</span><Input aria-label={`Workflow stage ${index + 1}`} maxLength={100} value={stage} onChange={(event) => setStages((current) => current.map((item, position) => position === index ? event.target.value : item))} /><Button type="button" variant="ghost" size="icon" aria-label="Remove stage" disabled={stages.length <= 2} onClick={() => setStages((current) => current.filter((_, position) => position !== index))}><X className="size-4" /></Button></div>)}<Button type="button" variant="outline" size="sm" onClick={() => stages.length < 8 && setStages((current) => [...current, ""])} disabled={stages.length >= 8}><Plus className="size-3.5" /> Add stage</Button></div></div><DialogFooter><Button type="submit" disabled={busy || name.trim().length < 2 || stages.filter((value) => value.trim()).length < 2}>{busy && <LoaderCircle className="size-4 animate-spin" />}Create workflow</Button></DialogFooter></form></DialogContent></Dialog>;
}

function ApprovalDialog({ open, onOpenChange, tasks, members, currentUserId, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; tasks: Task[]; members: WorkspaceData["members"]; currentUserId: string; onSubmit: (form: { task_id: string; approver_id: string; request_comment: string }) => Promise<void> }) {
  const [taskId, setTaskId] = useState(""); const [approver, setApprover] = useState(currentUserId); const [comment, setComment] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setTaskId(""); setApprover(currentUserId); setComment(""); } }, [currentUserId, open]);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); await onSubmit({ task_id: taskId, approver_id: approver, request_comment: comment }); setBusy(false); }}><DialogHeader><DialogTitle>Request approval</DialogTitle><DialogDescription>Assign a reviewer to a task in your workspace.</DialogDescription></DialogHeader><div className="my-5 space-y-4"><div className="space-y-2"><Label>Task</Label><Select value={taskId} onValueChange={(value) => value && setTaskId(value)}><SelectTrigger><SelectValue placeholder="Select a task" /></SelectTrigger><SelectContent>{tasks.filter((task) => task.status !== "Completed").map((task) => <SelectItem key={task.id} value={task.id}>{task.title}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Approver</Label><Select value={approver} onValueChange={(value) => value && setApprover(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{members.map((member) => <SelectItem key={member.user_id} value={member.user_id}>{member.profile?.display_name || (member.user_id === currentUserId ? "You" : "Team member")}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="approval-comment">Request note</Label><Textarea id="approval-comment" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} rows={3} placeholder="What should the reviewer consider?" /></div></div><DialogFooter><Button type="submit" disabled={busy || !taskId}>{busy && <LoaderCircle className="size-4 animate-spin" />}Send for approval</Button></DialogFooter></form></DialogContent></Dialog>;
}

function LoadingScreen() { return <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground"><div className="flex items-center gap-3 text-sm"><LoaderCircle className="size-4 animate-spin text-primary" />Opening your NEXORA workspace</div></div>; }
function SignedOut({ onSignIn }: { onSignIn: () => void }) { return <div className="flex min-h-screen items-center justify-center bg-background p-6"><div className="max-w-md text-center"><BrandSymbol /><h1 className="mt-6 font-display text-3xl font-bold">Sign in to NEXORA</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Your projects, approvals, and team activity live in a secure organization workspace.</p><Button className="mt-6" onClick={onSignIn}>Continue to sign in <ArrowUpRight className="size-4" /></Button></div></div>; }
function Onboarding({ name, onCreate, onSignOut }: { name: string; onCreate: () => void; onSignOut: () => void }) { return <div className="flex min-h-screen items-center justify-center bg-background px-6 py-12"><div className="w-full max-w-lg border border-border bg-card p-7 sm:p-10"><BrandSymbol /><p className="mt-9 text-xs font-semibold uppercase text-primary">WELCOME TO NEXORA</p><h1 className="mt-3 font-display text-3xl font-bold">A workspace for your team’s work.</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Welcome, {name}. Create an organization workspace to bring projects, tasks, and approvals together.</p><Button className="mt-7 w-full" onClick={onCreate}><Plus className="size-4" /> Create organization</Button><button type="button" onClick={onSignOut} className="mt-5 w-full text-center text-xs text-muted-foreground hover:text-foreground">Sign out</button></div></div>; }
function BrandSymbol() { return <span className="inline-flex size-9 items-center justify-center rounded-sm bg-primary text-primary-foreground"><span className="size-4 rotate-45 border-2 border-current" /></span>; }
function StatusBadge({ value }: { value: string }) { const style = value === "Completed" || value === "Approved" || value === "Active" ? "status-success" : value === "Rejected" || value === "Blocked" || value === "Archived" ? "status-danger" : value === "In Progress" || value === "Review" || value === "Pending" ? "status-info" : "status-neutral"; return <span className={`inline-flex items-center whitespace-nowrap rounded-sm px-2 py-1 text-[10px] font-medium ${style}`}>{value}</span>; }
function PriorityBadge({ value }: { value: string }) { const style = value === "Urgent" || value === "High" ? "priority-high" : value === "Low" ? "priority-low" : "priority-medium"; return <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] ${style}`}><span className="size-1.5 rounded-full bg-current" />{value}</span>; }
function EmptyState({ title, description, action, onClick }: { title: string; description: string; action?: string; onClick?: () => void }) { return <div className="flex min-h-[180px] flex-col items-center justify-center px-5 py-8 text-center"><span className="mb-3 flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground"><CircleHelp className="size-4" /></span><p className="text-xs font-semibold">{title}</p><p className="mt-1 max-w-sm text-[11px] leading-5 text-muted-foreground">{description}</p>{action && onClick && <Button variant="outline" size="sm" className="mt-4 h-8" onClick={onClick}><Plus className="size-3.5" />{action}</Button>}</div>; }
function today() { return new Date().toISOString().slice(0, 10); }
function initial(text: string) { return text.trim().slice(0, 1).toUpperCase() || "N"; }
function firstName(text: string) { return text.trim().split(/\s+/)[0] || "there"; }
function greeting() { const hour = new Date().getHours(); return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"; }
function formatDate(value: string | null | undefined) { if (!value) return "No date"; return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`)); }
function relativeDate(value: string | null | undefined) { if (!value) return "No date"; const delta = Math.round((Date.parse(`${value.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today()}T12:00:00Z`)) / 86400000); return delta === 0 ? "Today" : delta === 1 ? "Tomorrow" : delta === -1 ? "Yesterday" : delta < 0 ? `${Math.abs(delta)} days overdue` : `In ${delta} days`; }
function projectName(projects: Project[], id: string | null) { return projects.find((project) => project.id === id)?.name; }
function taskTitle(tasks: Task[], id: string) { return tasks.find((task) => task.id === id)?.title ?? "Task"; }
function descriptionFor(section: WorkspaceSection) { const descriptions: Record<WorkspaceSection, string> = { dashboard: "A clear view of your organization.", projects: "Track initiatives from planning through completion.", tasks: "Keep next steps visible and moving.", workflows: "Define stages for repeatable team processes.", approvals: "Review and decide on requests that need sign-off.", team: "See who belongs to this organization.", activity: "Follow important changes across the workspace.", settings: "Manage your organization and profile details." }; return descriptions[section]; }