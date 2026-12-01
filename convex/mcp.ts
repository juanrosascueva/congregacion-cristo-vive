import { query } from "./_generated/server";
import { v } from "convex/values";
import { getSession } from "./authHelper";

export const authenticate = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await getSession(ctx, token);
    if (!session || session.userAgent !== "FARO MCP") return false;
    const user = await ctx.db.get(session.userId);
    return user?.isActive && user.role !== "member" ? { role: user.role } : false;
  },
});
