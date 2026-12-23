import { FilterForm } from "@/components/filter-form";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import type { SpaceSummary } from "@/features/spaces/types";
import type { Category } from "@/features/transactions/types";
import { type ReportFilters, reportTypes, wholePeriods } from "../reports/schemas";

const typeOptions = Object.entries(reportTypes).map(([value, label]) => ({ value, label }));

/** Only shows the filters that the chosen report uses. */
export function ReportFilter({
  filters,
  categories,
  goals,
  spaces,
}: {
  filters: ReportFilters;
  categories: Category[];
  goals: { id: string; name: string }[];
  spaces: Pick<SpaceSummary, "id" | "name">[];
}) {
  const { type, from, to, category, goal, space } = filters;
  const whole = wholePeriods[type];
  const choices = type === "budgets" ? categories.filter(({ type }) => type === "expense") : categories;
  return (
    <FilterForm label="Set up the report" className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SelectField name="type" label="Report" defaultValue={type} options={typeOptions} />
      <TextField
        name="from"
        label="Start date"
        type="date"
        defaultValue={from ?? ""}
        hint={whole ? `The report covers the whole ${whole.name} of this day. Empty means this ${whole.name}.` : undefined}
      />
      {!whole && <TextField name="to" label="End date" type="date" defaultValue={to ?? ""} />}
      {(type === "income-expense" || type === "budgets") && (
        <SelectField
          name="category"
          label="Category"
          defaultValue={category ?? ""}
          options={[
            { value: "", label: "All categories" },
            ...choices.map(({ id, name, type }) => ({ value: id, label: type === "income" ? `${name} (income)` : name })),
          ]}
        />
      )}
      {type === "savings" && (
        <SelectField
          name="goal"
          label="Savings goal"
          defaultValue={goal ?? ""}
          options={[{ value: "", label: "All goals" }, ...goals.map(({ id, name }) => ({ value: id, label: name }))]}
        />
      )}
      {type === "shared" && (
        <SelectField
          name="space"
          label="Shared space"
          defaultValue={space ?? ""}
          options={[
            ...(space && spaces.some(({ id }) => id === space) ? [] : [{ value: "", label: "Choose a space" }]),
            ...spaces.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      )}
    </FilterForm>
  );
}
