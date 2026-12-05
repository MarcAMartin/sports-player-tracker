import type { StatTable as Table } from "@player-radar/shared";

export function StatTable({ table }: { table: Table }) {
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
            <tr key={r.name}>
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
