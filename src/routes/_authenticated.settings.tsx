import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [
    { title: "Settings · NEXORA" },
    { name: "description", content: "Manage your NEXORA organization and user profile settings." },
    { property: "og:title", content: "Settings · NEXORA" },
    { property: "og:description", content: "Update organization and profile details." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="settings" />,
});