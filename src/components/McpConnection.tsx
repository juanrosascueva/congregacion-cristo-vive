import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export default function McpConnection({ token }: { token: string | null }) {
  const [credential, setCredential] = useState<{ sessionId: string; token: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState("");
  const createToken = useMutation(api.users.createMcpToken);
  const revokeToken = useMutation(api.users.revokeMcpToken);
  const credentials = useQuery(api.users.listMcpTokens, token ? { token } : "skip") ?? [];
  const endpoint = `${import.meta.env.VITE_CONVEX_SITE_URL || ""}`.replace(/\/+$/, "") + "/mcp";

  return <div className="space-y-4 p-5">
    <div>
      <h2 className="text-base font-semibold">Conectar FARO por MCP</h2>
      <p className="mt-1 text-sm text-ink/55">Permite que un cliente como ChatGPT consulte y gestione FARO según los permisos de tu cuenta. La credencial vence en 30 días.</p>
    </div>
    <div>
      <label htmlFor="mcp-endpoint" className="mb-1 block text-xs font-semibold text-ink/60">URL del servidor</label>
      <input id="mcp-endpoint" readOnly value={endpoint} className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm" />
      {!import.meta.env.VITE_CONVEX_SITE_URL && <p className="mt-1 text-xs text-danger-600">Falta configurar VITE_CONVEX_SITE_URL en el entorno de publicación.</p>}
      <button type="button" disabled={!import.meta.env.VITE_CONVEX_SITE_URL} onClick={async () => {
        await navigator.clipboard.writeText(endpoint);
        setMessage("URL copiada.");
      }} className="mt-2 rounded-full bg-ink/5 px-3 py-2 text-xs font-semibold disabled:opacity-50">Copiar URL</button>
    </div>
    <button type="button" disabled={!token} onClick={async () => {
      try {
        const result = await createToken({ token: token! });
        setCredential({ sessionId: String(result.sessionId), token: result.token, expiresAt: result.expiresAt });
        setMessage("Credencial creada. Cópiala ahora; no se volverá a mostrar.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "No se pudo crear la credencial.");
      }
    }} className="rounded-full bg-primary-600 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Crear credencial MCP</button>
    {credential && <div className="space-y-2 rounded-xl border border-warning-200 bg-warning-50 p-3">
      <p className="text-xs font-semibold text-warning-800">Guarda esta clave ahora. Quien la tenga podrá actuar con los permisos de tu cuenta.</p>
      <label htmlFor="mcp-token" className="block text-xs font-semibold text-ink/60">Bearer token</label>
      <input id="mcp-token" readOnly value={credential.token} className="w-full rounded-lg border border-ink/10 bg-white px-3 py-2 font-mono text-xs" />
      <button type="button" onClick={async () => {
        await navigator.clipboard.writeText(credential.token);
        setMessage("Credencial copiada.");
      }} className="rounded-full bg-ink/5 px-3 py-2 text-xs font-semibold">Copiar credencial</button>
      <p className="text-xs text-ink/50">Vence: {new Date(credential.expiresAt).toLocaleString()}</p>
    </div>}
    {message && <p role="status" className="text-xs text-ink/60">{message}</p>}
    {credentials.length > 0 && <div className="border-t border-ink/5 pt-3">
      <h3 className="mb-2 text-xs font-semibold text-ink/60">Credenciales vigentes</h3>
      <ul className="space-y-2">{credentials.map((item) => <li key={item._id} className="flex items-center justify-between gap-3 text-xs">
        <span className="text-ink/55">Vence {new Date(item.expiresAt).toLocaleDateString()}</span>
        <button type="button" onClick={async () => {
          try {
            await revokeToken({ token: token!, sessionId: item._id });
            if (credential?.sessionId === String(item._id)) setCredential(null);
            setMessage("Credencial revocada.");
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "No se pudo revocar la credencial.");
          }
        }} className="font-semibold text-danger-600">Revocar</button>
      </li>)}</ul>
    </div>}
    <p className="text-xs text-ink/50">Al conectar, agrega esta URL como servidor HTTP MCP y pega la clave como Bearer token.</p>
  </div>;
}
