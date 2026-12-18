import { createFileRoute } from "@tanstack/react-router";
import { AutomationPage } from "@/features/automation";

export const Route = createFileRoute("/_app/automation")({ component: AutomationPage });
