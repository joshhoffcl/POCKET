import type { ReactNode } from "react";
import { ActionForm } from "@/components/form/action-form";
import { saveNotificationChoices } from "../actions";
import { summaryKinds, type Topic, topicGroups, topics } from "../topics";

const boxStyle = "size-5 shrink-0 cursor-pointer accent-primary";

export function NotificationChoices({ chosen, summaries }: { chosen: Set<Topic>; summaries: Set<string> }) {
  return (
    <ActionForm
      action={saveNotificationChoices}
      submitLabel="Save choices"
      pendingLabel="Saving…"
      buttonClassName="w-full sm:w-auto"
    >
      {topicGroups.map(([title, keys]) => (
        <Group key={title} title={title}>
          <ul>
            {keys.map((key) => (
              <li key={key}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
                  <input type="checkbox" name={key} defaultChecked={chosen.has(key)} className={boxStyle} />
                  <span className="min-w-0">
                    <span className="font-medium">{topics[key].label}</span>
                    <span className="block text-[0.8125rem] text-muted-foreground">{topics[key].hint}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Group>
      ))}
      <Group title="Summaries">
        <p className="mb-2 text-sm text-muted-foreground">
          They arrive on Mondays and on the first of the month. The first one comes after the week or month you turn it on
          in.
        </p>
        <ul className="divide-y">
          {Object.entries(summaryKinds).map(([kind, { label, hint }]) => (
            <li key={kind} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5 text-sm">
              <span className="min-w-0 basis-64">
                <span className="font-medium">{label}</span>
                <span className="block text-[0.8125rem] text-muted-foreground">{hint}</span>
              </span>
              <span className="flex gap-6">
                {[
                  ["week", "Weekly"],
                  ["month", "Monthly"],
                ].map(([every, name]) => (
                  <label key={every} className="flex min-h-11 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      name={`${kind}-${every}`}
                      defaultChecked={summaries.has(`${kind}-${every}`)}
                      aria-label={`${label}, ${name.toLowerCase()}`}
                      className={boxStyle}
                    />
                    {name}
                  </label>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Group>
    </ActionForm>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 border-b pb-5">
      <legend className="mb-2 text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
