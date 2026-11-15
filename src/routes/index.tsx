import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/dashboard" });
    throw redirect({ to: "/auth" });
  },
  head: () => ({
    meta: [
      { title: "Operations overview · NEXORA" },
      { name: "description", content: "See your organization’s projects, tasks, approvals, and activity in NEXORA." },
      { property: "og:title", content: "Operations overview · NEXORA" },
      { property: "og:description", content: "A clear view of projects, tasks, approvals, and upcoming work." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => null,
});
