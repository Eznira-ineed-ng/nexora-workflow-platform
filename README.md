# NEXORA

NEXORA is an organization-oriented workflow and operations platform for coordinating projects, tasks, approvals, team activity, and repeatable processes in one workspace.

## Current implementation

### Available now

- Email and password sign-up/sign-in, Google and Sign in with Lovable providers, sign-out, password reset, and organization-scoped profile details.
- Email confirmation remains on for new accounts.
- Authenticated workspace routes with a protected sign-in boundary.
- Create an organization and initialize its Owner, Admin, Manager, Member, and Viewer roles.
- Tenant-scoped projects and tasks with priority, dates, status, search, and status updates.
- Workflow definitions with ordered configurable stages.
- Task approval requests and authorized one-time decisions with decision history.
- Organization dashboard, recent project/task activity, team roster, organization/profile settings, and an activity log.
- Database row-level security, role-aware policies, tenant-bound foreign keys, and automatic project/task audit entries.
- Responsive desktop and mobile navigation and forms.

### Not implemented yet

- Email invitations for new team members, organization switching beyond selecting an existing membership, and ownership transfer.
- Project detail pages, project-member management, task detail pages, comments, richer task sorting/filter presets, and file/document management.
- Workflow automation, triggers, conditions, and actions.
- Project-related approvals (the current approval form handles tasks), approval search/history drill-down, and additional audit event types such as auth sign-in events.
- Custom organization-defined role/permission editing, billing, integrations, and production operational monitoring.

## Technology stack

- TanStack Start and TanStack Router
- React 19 and TypeScript
- Tailwind CSS v4 with semantic CSS design tokens
- Lovable Cloud for managed authentication and persistent PostgreSQL storage
- Supabase JavaScript client with database-enforced row-level security
- Vitest and Testing Library

## Architecture overview

The UI is organized as file-based TanStack routes. Public account pages handle sign-in and password recovery; organization screens live behind an authenticated pathless route layout. Shared product UI is implemented in `src/components/nexora-app.tsx` and uses typed database records from the generated integration types.

The browser uses the generated Cloud client with the signed-in user's token. It does not use service-role credentials. Tenant access is checked by database row-level security using current organization memberships and organization roles, so a client-selected organization ID is not authorization. Composite organization-aware foreign keys prevent child records from pointing at another tenant's parent. The membership-backed role model is separate from user profiles.

## Database architecture

The initial schema includes:

- `profiles`, `organizations`, `organization_roles`, and `organization_members`
- `projects` and `project_members`
- `tasks` and `task_comments`
- `workflows` and `workflow_stages`
- `approvals` and `approval_history`
- `audit_logs`

Profiles are created from the authentication lifecycle. Organization creation is a database transaction that creates the workspace, system role records, owner membership, and initial audit event. Status transitions, required fields, tenant references, and authorization rules are enforced by database constraints, functions, and row-level policies.

## Authentication and authorization

Email/password, Google, and Sign in with Lovable are enabled. Email confirmation is required by default; successful registration without a session shows a confirmation state. Password resets require the public `/reset-password` page. Social sign-in returns to the app origin and then uses a validated in-app destination.

The `/` route directs signed-out users to sign-in and signed-in users to the workspace. All product screens are under the authenticated route layout. Database policies make organization membership the tenant boundary and separate Owner, Admin, Manager, Member, and Viewer authority. The service-role key is not included in browser code.

## Local development

This project is managed in Lovable. Open it in the Lovable editor to use the configured Cloud backend. For local development with the project environment configured:

```sh
bun install
bun run dev
```

To run tests:

```sh
bunx vitest run
```

Do not add private credentials to the frontend. The publishable client configuration is managed by Lovable Cloud.

## Database setup

Database schema changes are applied through Lovable Cloud's database migration workflow. Migrations are in `drizzle/migrations/`; the generated database types are in `src/integrations/supabase/types.ts` and should not be edited by hand.

## Development workflow

1. Add schema changes with grants, row-level security, indexes, and tenant-safe relationships together.
2. Regenerate types through the managed migration workflow.
3. Add UI operations using the authenticated browser client; do not expose privileged keys.
4. Test domain rules, routing, signed-out behavior, and role/tenant boundaries before publishing.
5. Keep implementation status and remaining work current in this README.

## Current limitations

NEXORA is an initial working foundation, not a complete enterprise release. Member invitations, ownership transfer, extended project/task details, comments, custom role editing, workflow automation, documents, and broader audit coverage are planned but are not available in this phase. Organization membership currently supports existing authenticated profiles; an invitation-delivery flow is not yet configured.

## Recommended next engineering tasks

1. Add secure organization invitations and an ownership-transfer process.
2. Build project and task detail views with comments, project membership, and richer filters.
3. Add role-management UX backed by narrowly scoped server-side operations.
4. Add project approvals, decision notes, and detailed approval history.
5. Add automated two-tenant policy tests and end-to-end account/organization tests.
6. Extend audit coverage to member changes and other sensitive actions.