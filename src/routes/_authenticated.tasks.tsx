import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [
    { title: "Tasks · NEXORA" },
    { name: "description", content: "Manage assigned tasks, priorities, statuses, and due dates in NEXORA." },
    { property: "og:title", content: "Tasks · NEXORA" },
    { property: "og:description", content: "Keep the next steps visible and moving." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="tasks" />,
});