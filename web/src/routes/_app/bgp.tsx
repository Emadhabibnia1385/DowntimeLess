import { createFileRoute } from "@tanstack/react-router";
import { BgpPage } from "@/features/bgp";

export const Route = createFileRoute("/_app/bgp")({ component: BgpPage });
