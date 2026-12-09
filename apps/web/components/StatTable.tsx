import type { StatTable as Table } from "@player-radar/shared";

/** `total` names a summary row (e.g. "Career") to set apart. */
export function StatTable({ table, total }: { table: Table; total?: string }) {
  return (
    <div className="table-wrap">
      <table className="stat-table">
        <thead>
          <tr>
            <th />
            {table.labels.map((l, i) => (
              <th key={i} title={table.displayNames[i]}>
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.name} className={total && r.name === total ? "total" : undefined}>
              <th scope="row">{r.name}</th>
              {r.values.map((v, i) => (
                <td key={i}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
