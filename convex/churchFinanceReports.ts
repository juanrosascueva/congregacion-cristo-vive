import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";
import { requireChurchCampus } from "./churchAccess";

export const report = query({
  args: { token: v.string(), campusId: v.id("campus"), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const { organization, campus } = await requireChurchCampus(ctx, args.token, args.campusId);
    const date = (value: string) => {
      const parsed = new Date(value + "T00:00:00Z");
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!date(args.from) || !date(args.to) || args.from > args.to) throw new ConvexError("Selecciona un periodo válido.");

    const accounts = await ctx.db.query("churchAccounts").withIndex("by_campus", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId)).take(201);
    const prior = await ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).lt("date", args.from)).take(5001);
    const period = await ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date", args.from).lte("date", args.to)).take(5001);
    if (accounts.length > 200 || prior.length > 5000 || period.length > 5000) throw new ConvexError("El informe supera el límite de registros. Selecciona un periodo menor.");

    const rows = accounts.map(account => {
      const before = prior.filter(entry => entry.accountId === account._id);
      const during = period.filter(entry => entry.accountId === account._id);
      const signed = (entry: typeof period[number]) => entry.kind === "income" || entry.kind === "transfer_in" ? entry.amountCents : -entry.amountCents;
      const opening = account.openingBalanceCents + before.reduce((sum, entry) => sum + signed(entry), 0);
      const total = (kind: typeof period[number]["kind"]) => during.filter(entry => entry.kind === kind).reduce((sum, entry) => sum + entry.amountCents, 0);
      const income = total("income"), expense = total("expense"), received = total("transfer_in"), sent = total("transfer_out");
      return { accountId: account._id, name: account.name, type: account.type, currency: account.currency, opening, income, expense, received, sent, closing: opening + income - expense + received - sent };
    });
    return {
      campusName: campus.name, from: args.from, to: args.to, rows,
      movements: period.filter(entry => entry.accountId).map(entry => ({ _id: entry._id, accountId: entry.accountId, date: entry.date, description: entry.description, category: entry.category, kind: entry.kind, amountCents: entry.amountCents })),
      unassigned: period.filter(entry => !entry.accountId).map(entry => ({ _id: entry._id, date: entry.date, description: entry.description, kind: entry.kind, amountCents: entry.amountCents })),
    };
  },
});
