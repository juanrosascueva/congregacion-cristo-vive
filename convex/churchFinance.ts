import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";

const scope = { token: v.string(), campusId: v.id("campus") };
const validDate = (date: string) => {
  const parsed = new Date(date + "T00:00:00Z");
  return /^\\d{4}-\\d{2}-\\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === date;
};
export const ledger = query({
  args: { ...scope, from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    if (!validDate(args.from) || !validDate(args.to) || args.from > args.to || args.to.slice(0,7) !== args.from.slice(0,7)) throw new ConvexError("Selecciona un mes válido.");
    return ctx.db.query("churchLedger").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date",args.from).lte("date",args.to)).take(500);
  },
});
export const addEntry = mutation({
  args: { ...scope, kind: v.union(v.literal("income"),v.literal("expense")), amount: v.number(), category: v.string(), description: v.string(), date: v.string(), reference: v.optional(v.string()) },
  handler: async (ctx,args) => {
    const { organization,user } = await requireChurchCampus(ctx,args.token,args.campusId);
    const category=args.category.trim(), description=args.description.trim(), reference=args.reference?.trim();
    if (!validDate(args.date) || !Number.isSafeInteger(args.amount) || args.amount < 1 || args.amount > 100_000_000 ||
      !category || category.length>60 || !description || description.length>240 || (reference?.length ?? 0)>80) throw new ConvexError("Revisa los datos. El monto se registra en céntimos.");
    const id=await ctx.db.insert("churchLedger",{organizationId:organization._id,campusId:args.campusId,kind:args.kind,amountCents:args.amount,category,description,date:args.date,reference,createdBy:user._id,createdAt:new Date().toISOString()});
    await logAudit(ctx,{token:args.token,action:"churchFinance.create",entityType:"churchLedger",entityId:id,sensitivityLevel:"sensitive"});
  },
});
export const inventory = query({
  args: scope,
  handler: async(ctx,args) => { const {organization}=await requireChurchCampus(ctx,args.token,args.campusId); return ctx.db.query("churchInventory").withIndex("by_campus",q=>q.eq("organizationId",organization._id).eq("campusId",args.campusId)).take(500); },
});
export const saveItem = mutation({
  args: {...scope,id:v.optional(v.id("churchInventory")),name:v.string(),category:v.string(),quantity:v.number(),unit:v.string(),location:v.string(),condition:v.union(v.literal("good"),v.literal("repair"),v.literal("retired"))},
  handler: async(ctx,args) => {
    const {organization,user}=await requireChurchCampus(ctx,args.token,args.campusId);
    const name=args.name.trim(),category=args.category.trim(),unit=args.unit.trim(),location=args.location.trim();
    if(!name||name.length>100||!category||category.length>60||!unit||unit.length>24||location.length>100||!Number.isSafeInteger(args.quantity)||args.quantity<0||args.quantity>100000)throw new ConvexError("Revisa los datos del artículo.");
    const values={name,category,unit,location,quantity:args.quantity,condition:args.condition,updatedBy:user._id,updatedAt:new Date().toISOString()};
    if(args.id){const item=await ctx.db.get(args.id);if(!item||item.organizationId!==organization._id||item.campusId!==args.campusId)throw new ConvexError("Artículo no disponible.");await ctx.db.patch(item._id,values);await logAudit(ctx,{token:args.token,action:"churchInventory.update",entityType:"churchInventory",entityId:item._id});}
    else{const id=await ctx.db.insert("churchInventory",{...values,organizationId:organization._id,campusId:args.campusId});await logAudit(ctx,{token:args.token,action:"churchInventory.create",entityType:"churchInventory",entityId:id});}
  },
});
