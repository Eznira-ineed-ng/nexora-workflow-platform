import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/team")({
  head: () => ({ meta: [
    { title: "Team · NEXORA" },
    { name: "description", content: "View organization members and roles in NEXORA." },
    { property: "og:title", content: "Team · NEXORA" },
    { property: "og:description", content: "See your organization’s members and access levels." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="team" />,
});