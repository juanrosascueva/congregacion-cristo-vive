import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";

const field = "mt-1 w-full rounded-lg border border-ink/20 bg-card px-3 py-2 text-ink focus-visible:outline-primary-600";

export default function VisitorRegistration({ secret }: { secret: string }) {
  const form = useQuery(api.visitorRegistration.form, { secret });
  const submit = useMutation(api.visitorRegistration.submit);
  const [requestId] = useState(() => crypto.randomUUID());
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || status !== "idle") return;
    const data = new FormData(event.currentTarget);
    setError("");
    setStatus("sending");
    try {
      await submit({
        secret, requestId, policyVersion: form.policyVersion,
        firstName: String(data.get("firstName")), lastName: String(data.get("lastName")),
        phone: String(data.get("phone")), confirmedAdult: data.get("adult") === "on",
        consent: data.get("consent") === "on",
      });
      setStatus("done");
      window.history.replaceState(null, "", window.location.pathname);
    } catch (problem) {
      setError(problem instanceof ConvexError && typeof problem.data === "string" ? problem.data : "No se pudo enviar tu registro. Inténtalo de nuevo.");
      setStatus("idle");
    }
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-8 text-ink sm:py-14">
      <section className="mx-auto max-w-md space-y-5 rounded-card border border-ink/10 bg-card p-5 shadow-soft sm:p-7">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="" width="32" height="32" />
          <p className="text-sm font-bold">Congregación Cristo Vive</p>
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold">Registra tu visita</h1>
          {form && <p className="mt-1 text-sm text-ink/70">{form.campusName}</p>}
        </div>
        {status === "done" ? <p role="status">Recibimos tu registro. Gracias por visitarnos.</p> :
          form === undefined ? <p role="status">Cargando formulario…</p> :
          !form ? <p>El enlace venció o ya no está habilitado. Solicita uno nuevo al equipo de la sede.</p> :
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-sm font-semibold">Nombres<input name="firstName" autoComplete="given-name" required maxLength={80} className={field} /></label>
            <label className="block text-sm font-semibold">Apellidos<input name="lastName" autoComplete="family-name" required maxLength={80} className={field} /></label>
            <label className="block text-sm font-semibold">Teléfono<input name="phone" autoComplete="tel" type="tel" required maxLength={24} className={field} /></label>
            <p className="text-sm text-ink/75">El equipo autorizado de esta sede usará tus datos para acompañarte después de tu visita. Si la solicitud no se revisa en 30 días, se eliminan sus datos personales. Puedes retirar tu autorización comunicándote con el equipo de la sede.</p>
            <label className="flex items-start gap-2 text-sm"><input name="adult" type="checkbox" required className="mt-1" />Confirmo que tengo 18 años o más.</label>
            <label className="flex items-start gap-2 text-sm"><input name="consent" type="checkbox" required className="mt-1" />Autorizo el uso de mis datos para el contacto relacionado con mi visita.</label>
            <p className="text-xs text-ink/70">Versión del aviso {form.policyVersion}</p>
            {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
            <button type="submit" disabled={status === "sending"} className="game-pill game-pill--primary w-full disabled:opacity-60">{status === "sending" ? "Enviando…" : "Enviar registro"}</button>
          </form>}
      </section>
    </main>
  );
}
