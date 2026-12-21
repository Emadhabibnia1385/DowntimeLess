export const ASSISTANT_TABS = ["chat", "reports", "settings"] as const;
export type AssistantTab = (typeof ASSISTANT_TABS)[number];
export const isAssistantTab = (id: unknown): id is AssistantTab =>
	(ASSISTANT_TABS as readonly unknown[]).includes(id);
