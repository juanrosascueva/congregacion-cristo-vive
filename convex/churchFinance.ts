import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireFinanceCampus, financeCampuses } from "./financeAccess";
import { logAudit } from "./auditLog";

const scope = { token: v.string(), campusId: v.id("campus") };
const validDate = (date: string) => {
  const parsed = new Date(date + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === date;
};
export const campuses = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => (await financeCampuses(ctx, token)).campuses.map(({ _id, name }) => ({ campusId: _id, campusName: name })),
});

export const ledger = query({
  args: { ...scope, from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireFinanceCampus(ctx, args.token, args.campusId);
    if (!validDate(args.from) || !validDate(args.to) || args.from > args.to || args.to.slice(0,7) !== args.from.slice(0,7)) throw new ConvexError("Selecciona un mes válido.");
    const [accounts, entries] = await Promise.all([
      ctx.db.query("churchAccounts").withIndex("by_campus", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId)).take(200),
      ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date",args.from).lte("date",args.to)).take(500),
    ]);
    return { accounts: await Promise.all(accounts.filter(account => account.active).map(async account => ({ ...account, balanceCents: account.openingBalanceCents + (await ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date", "0000-01-01").lte("date", args.to)).filter(q => q.eq(q.field("accountId"), account._id)).collect()).reduce((sum, entry) => sum + (entry.kind === "income" || entry.kind === "transfer_in" ? entry.amountCents : -entry.amountCents), 0) }))), entries };
  },
});
export const addEntry = mutation({
  args: { ...scope, kind: v.union(v.literal("income"),v.literal("expense")), accountId: v.id("churchAccounts"), amount: v.number(), category: v.string(), description: v.string(), date: v.string(), reference: v.optional(v.string()) },
  handler: async (ctx,args) => {
    const { organization,user } = await requireFinanceCampus(ctx,args.token,args.campusId);
    const account = await ctx.db.get(args.accountId);
    if (!account || account.organizationId !== organization._id || account.campusId !== args.campusId || !account.active) throw new ConvexError("Selecciona una cuenta activa.");
    const category=args.category.trim(), description=args.description.trim(), reference=args.reference?.trim();
    if (!validDate(args.date) || !Number.isSafeInteger(args.amount) || args.amount < 1 || args.amount > 100_000_000 ||
      !category || category.length>60 || !description || description.length>240 || (reference?.length ?? 0)>80) throw new ConvexError("Revisa los datos. El monto se registra en céntimos.");
    const id=await ctx.db.insert("churchLedger",{organizationId:organization._id,campusId:args.campusId,accountId:account._id,kind:args.kind,amountCents:args.amount,category,description,date:args.date,reference,createdBy:user._id,createdAt:new Date().toISOString()});
    await logAudit(ctx,{token:args.token,action:"churchFinance.create",entityType:"churchLedger",entityId:id,sensitivityLevel:"sensitive"});
  },
});

export const createAccount = mutation({
  args: {...scope, name:v.string(), institution:v.optional(v.string()), type:v.union(v.literal("cash"),v.literal("bank")), currency:v.string(), openingBalance:v.number()},
  handler: async(ctx,args) => {
    const {organization,user}=await requireFinanceCampus(ctx,args.token,args.campusId);
    const name=args.name.trim(),institution=args.institution?.trim(),currency=args.currency.trim().toUpperCase();
    if(!name||name.length>100||(institution?.length??0)>100||!/^[A-Z]{3}$/.test(currency)||!Number.isSafeInteger(args.openingBalance)||args.openingBalance<0||args.openingBalance>100_000_000_000)throw new ConvexError("Revisa los datos de la cuenta.");
    const id=await ctx.db.insert("churchAccounts",{organizationId:organization._id,campusId:args.campusId,name,institution,type:args.type,currency,openingBalanceCents:args.openingBalance,active:true,createdBy:user._id,createdAt:new Date().toISOString()});
    await logAudit(ctx,{token:args.token,action:"churchFinance.account.create",entityType:"churchAccount",entityId:id,sensitivityLevel:"sensitive"});
  },
});
export const transfer = mutation({
  args:{...scope,fromId:v.id("churchAccounts"),toId:v.id("churchAccounts"),amount:v.number(),date:v.string(),description:v.string()},
  handler:async(ctx,args)=>{
    const {organization,user}=await requireFinanceCampus(ctx,args.token,args.campusId);
    const from=await ctx.db.get(args.fromId),to=await ctx.db.get(args.toId),description=args.description.trim();
    if(!from?.active||!to?.active||from._id===to._id||from.campusId!==args.campusId||to.campusId!==args.campusId||from.organizationId!==organization._id||to.organizationId!==organization._id||from.currency!==to.currency||!validDate(args.date)||!Number.isSafeInteger(args.amount)||args.amount<1||args.amount>100_000_000||!description||description.length>240)throw new ConvexError("Revisa las cuentas, moneda, fecha y monto de la transferencia.");
    const balance=from.openingBalanceCents+(await ctx.db.query("churchLedger").withIndex("by_campus_date",q=>q.eq("organizationId",organization._id).eq("campusId",args.campusId).gte("date","0000-01-01").lte("date",args.date)).filter(q=>q.eq(q.field("accountId"),from._id)).collect()).reduce((sum,e)=>sum+(e.kind==="income"||e.kind==="transfer_in"?e.amountCents:-e.amountCents),0);
    if(balance<args.amount)throw new ConvexError("La cuenta de origen no tiene saldo suficiente.");
    const transferId=crypto.randomUUID(),now=new Date().toISOString();
    for(const [accountId,kind] of [[from._id,"transfer_out"],[to._id,"transfer_in"]] as const)await ctx.db.insert("churchLedger",{organizationId:organization._id,campusId:args.campusId,accountId,transferId,kind,amountCents:args.amount,category:"Transferencia",description, date:args.date,createdBy:user._id,createdAt:now});
    await logAudit(ctx,{token:args.token,action:"churchFinance.transfer",entityType:"churchAccount",entityId:from._id,sensitivityLevel:"sensitive"});
  }
});

export const inventory = query({
  args: scope,
  handler: async(ctx,args) => { const {organization}=await requireFinanceCampus(ctx,args.token,args.campusId); return ctx.db.query("churchInventory").withIndex("by_campus",q=>q.eq("organizationId",organization._id).eq("campusId",args.campusId)).take(500); },
});
export const saveItem = mutation({
  args: {...scope,id:v.optional(v.id("churchInventory")),name:v.string(),category:v.string(),quantity:v.number(),unit:v.string(),location:v.string(),condition:v.union(v.literal("good"),v.literal("repair"),v.literal("retired"))},
  handler: async(ctx,args) => {
    const {organization,user}=await requireFinanceCampus(ctx,args.token,args.campusId);
    const name=args.name.trim(),category=args.category.trim(),unit=args.unit.trim(),location=args.location.trim();
    if(!name||name.length>100||!category||category.length>60||!unit||unit.length>24||location.length>100||!Number.isSafeInteger(args.quantity)||args.quantity<0||args.quantity>100000)throw new ConvexError("Revisa los datos del artículo.");
    const values={name,category,unit,location,quantity:args.quantity,condition:args.condition,updatedBy:user._id,updatedAt:new Date().toISOString()};
    if(args.id){const item=await ctx.db.get(args.id);if(!item||item.organizationId!==organization._id||item.campusId!==args.campusId)throw new ConvexError("Artículo no disponible.");await ctx.db.patch(item._id,values);await logAudit(ctx,{token:args.token,action:"churchInventory.update",entityType:"churchInventory",entityId:item._id});}
    else{const id=await ctx.db.insert("churchInventory",{...values,organizationId:organization._id,campusId:args.campusId});await logAudit(ctx,{token:args.token,action:"churchInventory.create",entityType:"churchInventory",entityId:id});}
  },
});
