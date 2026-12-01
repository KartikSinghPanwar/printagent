import { createFileRoute, redirect } from "@tanstack/react-router";

import { getSupabaseClient } from "@/lib/supabase";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "CounterPrint | Shop print orders" },
      { name: "description", content: "Send print jobs to local counters and keep shop orders moving." },
      { property: "og:title", content: "CounterPrint | Shop print orders" },
      { property: "og:description", content: "Send print jobs to local counters and keep shop orders moving." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    const client = getSupabaseClient();
    const { data } = client ? await client.auth.getUser() : { data: { user: null } };
    throw redirect({ to: data.user ? "/dashboard" : "/login" });
  },
});
