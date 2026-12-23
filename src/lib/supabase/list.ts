export const PAGE_SIZE = 25;

/** First and last row of a page, for `.range()`. */
export function pageRange(page: number): [number, number] {
  return [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1];
}

/** "Contains" pattern for `ilike`, with the wildcards a person might type made literal. */
export function containsPattern(text: string): string {
  // PostgREST also reads * as a wildcard and has no escape for it, so it matches any one character.
  return `%${text.replace(/[\\%_]/g, "\\$&").replaceAll("*", "_")}%`;
}

/** An `.or()` filter for rows where any of the columns contains the text. */
export function anyContains(columns: string[], text: string): string {
  // Quoted, so commas and brackets in a search can't add conditions of their own.
  const pattern = `"${containsPattern(text).replace(/[\\"]/g, "\\$&")}"`;
  return columns.map((column) => `${column}.ilike.${pattern}`).join();
}

type ListResponse<Row> = {
  data: Row[] | null;
  count: number | null;
  error: { code: string } | null;
};

/** Unwraps a counted query. A page past the end is an empty page, not an error. */
export function listResult<Row>({ data, count, error }: ListResponse<Row>, what: string) {
  if (error && error.code !== "PGRST103") throw new Error(`Could not load ${what} (${error.code})`);
  return { rows: data ?? [], total: count ?? 0 };
}
