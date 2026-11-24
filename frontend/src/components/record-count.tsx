/** "N records" under a table that shows every row in one scroll (no pages). */
export function RecordCount({ total }: { total: number }) {
  return (
    <p className="px-1 py-2 text-sm text-muted-foreground">
      {total} record{total === 1 ? "" : "s"}
    </p>
  );
}
