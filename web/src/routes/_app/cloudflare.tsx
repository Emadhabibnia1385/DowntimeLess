import { createFileRoute } from "@tanstack/react-router";
import { CloudflarePage } from "@/features/cloudflare";

export const Route = createFileRoute("/_app/cloudflare")({ component: CloudflarePage });
