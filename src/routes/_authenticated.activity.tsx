import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({ meta: [
    { title: "Activity · NEXORA" },
    { name: "description", content: "Review the organization activity history for NEXORA projects and tasks." },
    { property: "og:title", content: "Activity · NEXORA" },
    { property: "og:description", content: "Follow important changes across your workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="activity" />,
});