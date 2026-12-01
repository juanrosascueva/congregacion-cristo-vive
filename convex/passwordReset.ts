import { v } from "convex/values";
import { action, internalMutation, mutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { generateSalt, hashPassword } from "./authHelper";
import { createResetToken, hashResetToken } from "./passwordResetCrypto";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const RESET_REQUEST_WINDOW_MS = 60 * 60 * 1000;
const RESET_REQUESTS_PER_HOUR = 3;

function getEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FARO_EMAIL_FROM;
  const baseUrl = process.env.FARO_PUBLIC_APP_URL;
  if (!apiKey || !from || !baseUrl) throw new Error("PASSWORD_RESET_EMAIL_NOT_CONFIGURED");

  let appUrl: URL;
  try {
    appUrl = new URL(baseUrl);
  } catch {
    throw new Error("PASSWORD_RESET_EMAIL_NOT_CONFIGURED");
  }
  if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
    throw new Error("PASSWORD_RESET_EMAIL_NOT_CONFIGURED");
  }
  return { apiKey, from, appUrl: appUrl.origin };
}

export const requestPasswordReset = action({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const config = getEmailConfig();
    const email = args.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { success: true };

    const token = createResetToken();
    const tokenHash = await hashResetToken(token);
    const issued = await ctx.runMutation(internal.passwordReset.issueToken, { email, tokenHash });
    if (!issued) return { success: true };

    const resetUrl = `${config.appUrl}/#reset-password?token=${token}`;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [issued.email],
          subject: "Restablece tu contraseña de FARO",
          html: `<p>Recibimos una solicitud para crear una nueva contraseña de FARO.</p><p><a href="${resetUrl}">Restablecer contraseña</a></p><p>Este enlace vence en 30 minutos y solo puede usarse una vez. Si no solicitaste el cambio, puedes ignorar este correo.</p>`,
          text: `Recibimos una solicitud para crear una nueva contraseña de FARO. Abre este enlace antes de 30 minutos: ${resetUrl}\n\nSi no solicitaste el cambio, ignora este correo.`,
        }),
      });
      if (!response.ok) console.error("FARO password reset email could not be delivered", response.status);
    } catch {
      // Do not disclose whether an account exists or log its email or reset token.
      console.error("FARO password reset email delivery failed");
    }
    return { success: true };
  },
});

export const issueToken = internalMutation({
  args: { email: v.string(), tokenHash: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    if (!user) return null;

    const now = Date.now();
    const previous = await ctx.db
      .query("passwordResetTokens")
      .withIndex("by_email", (q) => q.eq("email", user.email))
      .collect();
    const recent = previous.filter((request) => request.createdAt > now - RESET_REQUEST_WINDOW_MS);
    if (recent.length >= RESET_REQUESTS_PER_HOUR) return null;

    const tokenId = await ctx.db.insert("passwordResetTokens", {
      userId: user._id,
      email: user.email,
      tokenHash: args.tokenHash,
      createdAt: now,
      expiresAt: now + RESET_TOKEN_TTL_MS,
    });
    await ctx.scheduler.runAfter(RESET_REQUEST_WINDOW_MS, internal.passwordReset.deleteExpiredToken, { tokenId });
    return { email: user.email };
  },
});

export const deleteExpiredToken = internalMutation({
  args: { tokenId: v.id("passwordResetTokens") },
  handler: async (ctx, { tokenId }) => {
    const record = await ctx.db.get(tokenId);
    if (record && record.expiresAt <= Date.now()) await ctx.db.delete(tokenId);
  },
});

export const completePasswordReset = mutation({
  args: { token: v.string(), password: v.string() },
  handler: async (ctx, args) => {
    if (args.password.length < 8 || args.password.length > 128) {
      throw new Error("La contraseña debe tener entre 8 y 128 caracteres.");
    }
    if (!/^[0-9a-f]{64}$/.test(args.token)) throw new Error("El enlace venció o ya fue usado. Solicita uno nuevo.");

    const tokenHash = await hashResetToken(args.token);
    const reset = await ctx.db
      .query("passwordResetTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .first();
    if (!reset || reset.expiresAt <= Date.now()) {
      if (reset) await ctx.db.delete(reset._id);
      throw new Error("El enlace venció o ya fue usado. Solicita uno nuevo.");
    }

    const user = await ctx.db.get(reset.userId);
    if (!user) throw new Error("El enlace venció o ya fue usado. Solicita uno nuevo.");

    const salt = generateSalt();
    await ctx.db.patch(user._id, {
      salt,
      hashedPassword: await hashPassword(args.password, salt),
    });

    const resetTokens = await ctx.db
      .query("passwordResetTokens")
      .withIndex("by_email", (q) => q.eq("email", user.email))
      .collect();
    for (const token of resetTokens) await ctx.db.delete(token._id);

    const sessions = await ctx.db.query("sessions").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
    for (const session of sessions) await ctx.db.delete(session._id);

    await ctx.db.insert("auditLog", {
      action: "user.password_reset",
      userId: user._id,
      userName: user.name,
      entityType: "user",
      entityId: String(user._id),
      targetType: "user",
      targetId: String(user._id),
      sensitivityLevel: "sensitive",
      details: "Contraseña restablecida mediante enlace de un solo uso.",
      createdAt: new Date().toISOString(),
    });
    return { success: true };
  },
});
