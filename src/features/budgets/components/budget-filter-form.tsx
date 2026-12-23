import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import type { BudgetFilters } from "../schemas";

export function BudgetFilterForm({ filters }: { filters: Omit<BudgetFilters, "page"> }) {
  return (
    <FilterForm label="Filter budgets" className="grid grid-cols-2 gap-3 lg:grid-cols-[26rem_1fr_13rem]">
      <div className="col-span-2 lg:col-span-1">
        <ChoiceField
          name="status"
          label="Status"
          hideLabel
          defaultValue={filters.status}
          choices={[
            { value: "current", label: "Current" },
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>
      <TextField
        type="search"
        name="q"
        label="Search budgets"
        hideLabel
        placeholder="Search budgets"
        defaultValue={filters.q}
      />
      <SelectField
        name="sort"
        label="Sort by"
        hideLabel
        defaultValue={filters.sort}
        options={[
          { value: "used", label: "Most used" },
          { value: "period", label: "Latest period" },
          { value: "amount", label: "Largest limit" },
        ]}
      />
    </FilterForm>
  );
}
