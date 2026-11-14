import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [
    { title: "Projects · NEXORA" },
    { name: "description", content: "Track organization projects, ownership, priorities, and delivery dates in NEXORA." },
    { property: "og:title", content: "Projects · NEXORA" },
    { property: "og:description", content: "Plan and follow delivery across your organization." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="projects" />,
});