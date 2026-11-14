import { createFileRoute } from "@tanstack/react-router";
import { NexoraApp } from "@/components/nexora-app";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [
    { title: "Approvals · NEXORA" },
    { name: "description", content: "Review approval requests and record decisions in your NEXORA workspace." },
    { property: "og:title", content: "Approvals · NEXORA" },
    { property: "og:description", content: "Keep operational approvals visible and accountable." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <NexoraApp section="approvals" />,
});