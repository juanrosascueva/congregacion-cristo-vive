import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

type Props = { token: string; campusId?: Id<"campus">; campusName: string; byCampus?: boolean };
const money = (amount: number, currency: string) => new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(amount / 100);

export default function ChurchFinanceReport({ token, campusId, campusName, byCampus = false }: Props) {
  const [month, setMonth] = useState(new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 7));
  const [accountId, setAccountId] = useState("");
  const from = month + "-01";
  const to = month + "-" + new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const report = useQuery(api.churchFinanceReports.report, /^\d{4}-\d{2}$/.test(month) ? { token, campusId, from, to } : "skip");
  const accounts = report?.campuses.flatMap(campus => campus.rows.map(row => ({ ...row, campusName: campus.campusName }))) ?? [];

  function exportCsv() {
    if (!report) return;
    const cells = [
      ["Sede", "Cuenta", "Moneda", "Saldo inicial", "Ingresos", "Gastos", "Transferencias recibidas", "Transferencias enviadas", "Saldo final"],
      ...accounts.filter(row => !accountId || row.accountId === accountId).map(row => [row.campusName, row.name, row.currency, row.opening, row.income, row.expense, row.received, row.sent, row.closing]),
    ];
    const csv = "\uFEFF" + cells.map(line => line.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `informe-financiero-${report.from}-${report.to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold">{byCampus ? "Informes de sedes" : "Informes financieros"}</h1></div><button className="game-pill game-pill--outline" onClick={exportCsv} disabled={!report}>Exportar CSV</button></header>
    <div className="flex flex-wrap gap-3 rounded-card border border-ink/10 bg-card p-4"><label className="text-sm font-semibold">Mes<input className="mt-1 block rounded-lg border border-ink/20 bg-card px-3 py-2" type="month" value={month} onChange={event => setMonth(event.target.value)} /></label><label className="text-sm font-semibold">Cuenta<select className="mt-1 block rounded-lg border border-ink/20 bg-card px-3 py-2" value={accountId} onChange={event => setAccountId(event.target.value)}><option value="">Todas las cuentas</option>{accounts.map(row => <option key={row.accountId} value={row.accountId}>{row.campusName} · {row.name}</option>)}</select></label></div>
    {!report ? <p role="status">Cargando informe…</p> : report.campuses.map(campus => {
      const rows = campus.rows.filter(row => !accountId || row.accountId === accountId);
      const currencies = [...new Set(rows.map(row => row.currency))];
      return <section key={campus.campusId} className="space-y-4"><h2 className="text-xl font-bold">{campus.campusName}</h2>
        {currencies.map(currency => {
          const group = rows.filter(row => row.currency === currency);
          const sum = (field: "opening" | "income" | "expense" | "received" | "sent" | "closing") => group.reduce((total, row) => total + row[field], 0);
          return <article key={currency} className="rounded-card border border-ink/10 bg-card p-5"><h3 className="text-lg font-bold">{currency}</h3><div className="mt-3 grid gap-3 sm:grid-cols-3">{[["Saldo inicial", sum("opening")], ["Ingresos", sum("income")], ["Gastos", sum("expense")], ["Transferencias recibidas", sum("received")], ["Transferencias enviadas", sum("sent")], ["Saldo final", sum("closing")]].map(([label, amount]) => <div key={label} className="rounded-lg bg-ink/5 p-3"><p className="text-sm text-ink/60">{label}</p><p className="font-bold tabular-nums">{money(Number(amount), currency)}</p></div>)}</div><div className="mt-4 divide-y divide-ink/10">{group.map(row => <div key={row.accountId} className="flex flex-wrap justify-between gap-2 py-3"><span>{row.name} · {row.type === "cash" ? "Efectivo" : "Banco"}</span><strong>{money(row.closing, currency)}</strong></div>)}</div></article>;
        })}
        {rows.length === 0 && <p className="rounded-card border border-ink/10 bg-card p-5">No hay cuentas para este informe.</p>}
        <div className="rounded-card border border-ink/10 bg-card p-5"><h3 className="font-bold">Movimientos del periodo</h3><div className="mt-3 divide-y divide-ink/10">{campus.movements.filter(entry => !accountId || entry.accountId === accountId).map(entry => {
          const account = campus.rows.find(row => row.accountId === entry.accountId);
          return <div key={entry._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{entry.date} · {account?.name} · {entry.category} · {entry.description}</span><strong className="tabular-nums">{entry.kind === "income" || entry.kind === "transfer_in" ? "+" : "−"}{money(entry.amountCents, account?.currency ?? "PEN")}</strong></div>;
        })}</div>{campus.movements.length === 0 && <p className="text-sm text-ink/60">No hay movimientos en este periodo.</p>}</div>
        {campus.unassigned.length > 0 && <div className="rounded-card border border-amber-200 bg-card p-5"><h3 className="font-bold">Movimientos sin cuenta asignada</h3><p className="text-sm text-ink/60">{campus.unassigned.length} movimientos requieren revisión y quedan fuera de los saldos por cuenta.</p><ul className="mt-3 divide-y divide-ink/10">{campus.unassigned.map(entry => <li key={entry._id} className="py-2 text-sm">{entry.date} · {entry.description} · {money(entry.amountCents, "PEN")}</li>)}</ul></div>}
      </section>;
    })}
  </div>;
}
