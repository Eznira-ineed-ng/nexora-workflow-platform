import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const requested = window.sessionStorage.getItem("nexora-auth-destination");
      window.sessionStorage.removeItem("nexora-auth-destination");
      const destinations = ["/dashboard", "/projects", "/tasks", "/workflows", "/approvals", "/team", "/activity", "/settings"] as const;
      const path = requested && destinations.includes(requested as (typeof destinations)[number]) ? requested as (typeof destinations)[number] : "/dashboard";
      throw redirect({ to: path });
    }
    throw redirect({ to: "/auth" });
  },
  head: () => ({
    meta: [
      { title: "NEXORA · Intelligent operations" },
      { name: "description", content: "Sign in to your NEXORA organization workspace for projects, tasks, workflows, and approvals." },
      { property: "og:title", content: "NEXORA · Intelligent operations" },
      { property: "og:description", content: "A secure organization workspace for projects, tasks, workflows, and approvals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => null,
});
