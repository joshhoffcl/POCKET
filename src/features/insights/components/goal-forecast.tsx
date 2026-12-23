"use client";

import { useState } from "react";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { formatDate } from "@/lib/dates";
import { formatPeso, parsePeso, toPesoInput } from "@/lib/money";
import { type Frequency, neededBy, reachAtPace, reachTarget, recentPace } from "../forecast";
import type { GoalInsight } from "../types";

const frequencies: Frequency[] = ["day", "week", "month"];

/** Estimates when a goal is reached. Everything here is worked out from the page's own figures; nothing is saved. */
export function GoalForecast({ goals, today }: { goals: GoalInsight[]; today: string }) {
  const [goalId, setGoalId] = useState(goals[0].id);
  const [typed, setTyped] = useState("500");
  const goal = goals.find(({ id }) => id === goalId) ?? goals[0];
  const amount = parsePeso(typed) ?? 0;
  const pace = recentPace({ net: goal.recent_net, firstOn: goal.first_on, today });
  const atPace = pace && reachAtPace(goal.remaining, pace.perDay, today);
  const deadline = goal.target_date && goal.target_date > today ? goal.target_date : null;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="forecast-goal"
          label="Goal"
          value={goal.id}
          onChange={(event) => setGoalId(event.target.value)}
          options={goals.map(({ id, name }) => ({ value: id, label: name }))}
        />
        <MoneyField
          name="forecast-amount"
          label="Amount each time"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
      <div aria-live="polite" className="space-y-4">
        <p className="text-sm">
          <span className="font-medium">{goal.name}</span> has {formatPeso(goal.balance)} and needs{" "}
          <span className="font-medium tabular-nums">{formatPeso(goal.remaining)}</span> more.
        </p>
        {amount > 0 ? (
          <table className="w-full text-sm">
            <caption className="sr-only">Estimated dates when adding {formatPeso(amount)} each time</caption>
            <thead className="text-left text-[0.8125rem] text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Adding {formatPeso(amount)}
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Reached around
                </th>
                {deadline && (
                  <th scope="col" className="py-2 text-right font-medium">
                    Needed for {formatDate(deadline)}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y align-top">
              {frequencies.map((every) => {
                const reached = reachTarget(goal.remaining, amount, every, today);
                const needed = deadline && neededBy(goal.remaining, deadline, every, today);
                return (
                  <tr key={every}>
                    <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                      Every {every}
                    </th>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {reached ? (
                        <>
                          {formatDate(reached.day)}
                          <span className="block text-[0.8125rem] text-muted-foreground">
                            {reached.count.toLocaleString("en-PH")} {reached.count === 1 ? "time" : "times"}
                          </span>
                        </>
                      ) : (
                        "In more than 50 years"
                      )}
                    </td>
                    {deadline && (
                      <td className="py-2.5 text-right tabular-nums">
                        {needed ? `${formatPeso(needed)} a ${every}` : "Too close"}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-muted-foreground">Type an amount above zero, such as {toPesoInput(50_000)}.</p>
        )}
        <p className="text-sm">
          {pace ? (
            <>
              <span className="font-medium">At your recent pace</span> of about {formatPeso(pace.perMonth)} a month, it
              would be reached {atPace ? `around ${formatDate(atPace)}` : "in more than 50 years"}. That pace is what
              you added less what you took out over the last {pace.days} days.
            </>
          ) : (
            "There is no recent pace to go by: nothing was added over the last 90 days, or more was taken out."
          )}
        </p>
      </div>
      <p className="text-[0.8125rem] text-muted-foreground">
        These are estimates, not a promise. They start from today’s balance and assume that every contribution is made on
        time, the first one a day, week or month from now, that nothing is taken out, and that the target stays the
        same. Interest and price changes are left out.
      </p>
    </div>
  );
}
