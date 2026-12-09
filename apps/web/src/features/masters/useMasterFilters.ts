import { useState } from 'react';
import { FilterConfig } from '../../components/ui/SearchFilterBar';

export interface MasterFilterField<T> {
  key: string;
  label: string;
  allLabel: string;
  options: { label: string; value: string }[];
  getValue: (item: T) => string;
}

const STATUS_OPTIONS = [
  { label: 'Active', value: 'Active' },
  { label: 'Inactive', value: 'Inactive' }
];

/**
 * Search and dropdown filtering for the Master Data tabs.
 * Every tab gets a Status filter; "fields" adds the tab's own dropdowns before it.
 */
export function useMasterFilters<T extends { status: string }>(
  items: T[],
  getSearchText: (item: T) => (string | undefined)[],
  fields: MasterFilterField<T>[] = []
) {
  const [searchQuery, setSearchQuery] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});

  const allFields: MasterFilterField<T>[] = [
    ...fields,
    { key: 'status', label: 'Status', allLabel: 'All Statuses', options: STATUS_OPTIONS, getValue: (item) => item.status }
  ];

  const query = searchQuery.trim().toLowerCase();
  const filtered = items.filter(
    (item) =>
      (!query || getSearchText(item).some((text) => text?.toLowerCase().includes(query))) &&
      allFields.every((f) => !values[f.key] || values[f.key] === 'ALL' || f.getValue(item) === values[f.key])
  );

  const filters: FilterConfig[] = allFields.map((f) => ({
    key: f.key,
    label: f.label,
    value: values[f.key] || 'ALL',
    onChange: (value) => setValues((prev) => ({ ...prev, [f.key]: value })),
    options: [{ label: f.allLabel, value: 'ALL' }, ...f.options]
  }));

  return {
    filtered,
    isFiltered: Boolean(query) || filters.some((f) => f.value !== 'ALL'),
    barProps: {
      singleLine: true,
      searchQuery,
      onSearchChange: setSearchQuery,
      filters,
      onResetFilters: () => {
        setSearchQuery('');
        setValues({});
      },
      totalCount: items.length,
      filteredCount: filtered.length
    }
  };
}
