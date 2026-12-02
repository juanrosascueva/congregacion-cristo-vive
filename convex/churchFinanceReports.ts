import { ConvexError, v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { financeCampuses } from "./financeAccess";

function validDate(value: string) {
  const parsed = new Date(value + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function campusReport(ctx: QueryCtx, organizationId: Id<"organizations">, campus: Doc<"campus">, from: string, to: string) {
  const [accounts, prior, period] = await Promise.all([
    ctx.db.query("churchAccounts").withIndex("by_campus", q => q.eq("organizationId", organizationId).eq("campusId", campus._id)).take(201),
    ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organizationId).eq("campusId", campus._id).lt("date", from)).take(5001),
    ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organizationId).eq("campusId", campus._id).gte("date", from).lte("date", to)).take(5001),
  ]);
  if (accounts.length > 200 || prior.length > 5000 || period.length > 5000) throw new ConvexError(`El informe de ${campus.name} supera el límite de registros.`);
  const rows = accounts.map(account => {
    const signed = (entry: typeof period[number]) => entry.kind === "income" || entry.kind === "transfer_in" ? entry.amountCents : -entry.amountCents;
    const opening = account.openingBalanceCents + prior.filter(entry => entry.accountId === account._id).reduce((sum, entry) => sum + signed(entry), 0);
    const during = period.filter(entry => entry.accountId === account._id);
    const total = (kind: typeof period[number]["kind"]) => during.filter(entry => entry.kind === kind).reduce((sum, entry) => sum + entry.amountCents, 0);
    const income = total("income"), expense = total("expense"), received = total("transfer_in"), sent = total("transfer_out");
    return { accountId: account._id, name: account.name, type: account.type, currency: account.currency, opening, income, expense, received, sent, closing: opening + income - expense + received - sent };
  });
  return {
    campusId: campus._id, campusName: campus.name, rows,
    movements: period.filter(entry => entry.accountId).map(entry => ({ _id: entry._id, accountId: entry.accountId, date: entry.date, description: entry.description, category: entry.category, kind: entry.kind, amountCents: entry.amountCents })),
    unassigned: period.filter(entry => !entry.accountId).map(entry => ({ _id: entry._id, date: entry.date, description: entry.description, kind: entry.kind, amountCents: entry.amountCents })),
  };
}

export const report = query({
  args: { token: v.string(), campusId: v.optional(v.id("campus")), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    if (!validDate(args.from) || !validDate(args.to) || args.from > args.to) throw new ConvexError("Selecciona un periodo válido.");
    const { organization, campuses } = await financeCampuses(ctx, args.token);
    const selected = args.campusId ? campuses.filter(campus => campus._id === args.campusId) : campuses;
    if (!selected.length) throw new ConvexError("No tienes acceso a esta sede.");
    return { from: args.from, to: args.to, campuses: await Promise.all(selected.map(campus => campusReport(ctx, organization._id, campus, args.from, args.to))) };
  },
});
