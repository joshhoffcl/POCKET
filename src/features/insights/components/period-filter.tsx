import type { ReactNode } from "react";
import { FilterForm } from "@/components/filter-form";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { formatDateRange } from "@/lib/dates";
import { type Period, type PeriodFilters, periodNames } from "../period";

const options = Object.entries(periodNames).map(([value, label]) => ({ value, label }));

export function PeriodFilter({
  filters,
  period,
  isCompared = true,
  children,
}: {
  filters: PeriodFilters;
  period: Period;
  /** Whether the page shows changes from the period before. */
  isCompared?: boolean;
  /** More filters for this page. */
  children?: ReactNode;
}) {
  const isCustom = filters.period === "custom";
  return (
    <div className="space-y-2">
      <FilterForm label="Choose a period" className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap sm:*:w-48">
        <SelectField name="period" label="Period" hideLabel defaultValue={filters.period} options={options} />
        {children}
        {isCustom && (
          <>
            <TextField name="from" label="First day" type="date" defaultValue={filters.from ?? ""} />
            <TextField name="to" label="Last day" type="date" defaultValue={filters.to ?? ""} />
          </>
        )}
      </FilterForm>
      <p className="text-[0.8125rem] text-muted-foreground">
        {isCustom && !(filters.from && filters.to) && "Choose both days. Until then you see this month: "}
        {formatDateRange(period.from, period.to)}
        {isCompared && `, compared with ${formatDateRange(period.previousFrom, period.previousTo)}`}
      </p>
    </div>
  );
}
