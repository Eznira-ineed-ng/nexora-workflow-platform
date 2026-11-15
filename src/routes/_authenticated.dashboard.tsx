import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "Operations overview · NEXORA" },
    { name: "description", content: "See your organization’s projects, tasks, approvals, and activity in NEXORA." },
    { property: "og:title", content: "Operations overview · NEXORA" },
    { property: "og:description", content: "A clear view of projects, tasks, approvals, and upcoming work." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="dashboard" />,
});