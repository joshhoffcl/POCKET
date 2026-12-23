import { CloudOff } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { AiChoices } from "@/features/ai/components/ai-choices";
import { Assistant } from "@/features/ai/components/assistant";
import { isAiSetUp } from "@/features/ai/config";
import { getAllowedAi, getChat, getChats } from "@/features/ai/data";
import { getSpaceChoices } from "@/features/insights/data";

export const metadata: Metadata = { title: "Assistant" };

export default function AssistantPage({ searchParams }: PageProps<"/assistant">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <AssistantOrSetUp searchParams={searchParams} />
    </Suspense>
  );
}

async function AssistantOrSetUp({ searchParams }: Pick<PageProps<"/assistant">, "searchParams">) {
  const [{ chat: id }, allowed] = await Promise.all([searchParams, getAllowedAi()]);
  if (!isAiSetUp()) {
    return (
      <div className="space-y-5">
        <PageHeader title="Assistant" description="Ask about what you recorded in POCKET." />
        <div className="rounded-2xl bg-card">
          <EmptyState
            icon={CloudOff}
            title="AI isn’t set up on this server yet"
            description="Whoever runs POCKET has to add a key for the AI service first. Everything else works without it."
          />
        </div>
      </div>
    );
  }
  if (!allowed.has("assistant")) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Assistant"
          description="Ask questions like “How much did I spend this month?” and get answers from your own records."
        />
        <DashboardSection title="Choose what the AI may use">
          <AiChoices allowed={allowed} submitLabel="Save my choices" />
        </DashboardSection>
      </div>
    );
  }
  const [opened, chats, spaces] = await Promise.all([
    typeof id === "string" ? getChat(id) : null,
    getChats(),
    getSpaceChoices(),
  ]);
  return (
    <Assistant
      opened={opened}
      chats={chats}
      spaces={spaces.map(({ id, name }) => ({ id, name }))}
      canAskAboutSpaces={allowed.has("shared")}
    />
  );
}
