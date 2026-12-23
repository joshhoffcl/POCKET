import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import type { GoalFilters } from "../schemas";

export function GoalFilterForm({ filters }: { filters: Omit<GoalFilters, "page"> }) {
  return (
    <FilterForm label="Filter goals" className="grid grid-cols-2 gap-3 lg:grid-cols-[22rem_1fr_13rem]">
      <div className="col-span-2 lg:col-span-1">
        <ChoiceField
          name="status"
          label="Status"
          hideLabel
          defaultValue={filters.status}
          choices={[
            { value: "active", label: "Active" },
            { value: "completed", label: "Completed" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>
      <TextField type="search" name="q" label="Search goals" hideLabel placeholder="Search goals" defaultValue={filters.q} />
      <SelectField
        name="sort"
        label="Sort by"
        hideLabel
        defaultValue={filters.sort}
        options={[
          { value: "deadline", label: "Target date" },
          { value: "progress", label: "Most progress" },
          { value: "amount", label: "Largest target" },
          { value: "newest", label: "Newest" },
        ]}
      />
    </FilterForm>
  );
}
