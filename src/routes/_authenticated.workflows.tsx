import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/workflows")({
  head: () => ({ meta: [
    { title: "Workflows · NEXORA" },
    { name: "description", content: "Configure operational workflows and ordered stages for your organization." },
    { property: "og:title", content: "Workflows · NEXORA" },
    { property: "og:description", content: "Define repeatable stages for work across your organization." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="workflows" />,
});