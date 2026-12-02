import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";

const button = "game-pill game-pill--outline";
const field = "block w-full rounded-lg border border-ink/20 bg-card px-3 py-2";
const states = { pending: "Pendiente", confirmed: "Confirmado", declined: "Rechazado", canceled: "Cancelado" };

function useOperation() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (problem) { setError(problem instanceof ConvexError && typeof problem.data === "string" ? problem.data : "No se pudo guardar el cambio."); }
    finally { setBusy(false); }
  }
  return { error, busy, run };
}

export function ServicePlanner({ token, campusId, activity }: { token: string; campusId: Id<"campus">; activity: Doc<"churchActivities"> }) {
  const args = { token, campusId, activityId: activity._id };
  const shifts = useQuery(api.services.list, args);
  const savePlan = useMutation(api.services.savePlan);
  const assign = useMutation(api.services.assign);
  const cancel = useMutation(api.services.cancel);
  const { error, busy, run } = useOperation();
  return <div className="space-y-4">
    <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void run(() => savePlan({ ...args, plan: String(data.get("plan")) }));
    }}>
      <label>Escaleta, repertorio, letras y recursos<textarea className={field} name="plan" rows={7} maxLength={8000} defaultValue={activity.servicePlan} /></label>
      <button className={button} disabled={busy}>Guardar plan</button>
    </form>
    <form className="space-y-2 border-t border-ink/10 pt-3" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void run(async () => {
        await assign({ ...args, email: String(data.get("email")), team: String(data.get("team")), duty: String(data.get("duty")) });
        form.reset();
      });
    }}>
      <h3 className="font-bold">Asignar turno</h3>
      <label>Correo del servidor<input className={field} name="email" type="email" required /></label>
      <label>Equipo<input className={field} name="team" required maxLength={80} /></label>
      <label>Función<input className={field} name="duty" required maxLength={120} /></label>
      <button className={button} disabled={busy}>Asignar</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <ul className="space-y-2">{shifts?.map(shift => <li key={shift._id} className="flex flex-wrap items-center gap-3">
      <span>{shift.name} · {shift.team} · {shift.duty} · {states[shift.state]}</span>
      {(shift.state === "pending" || shift.state === "confirmed") && <button className={button} disabled={busy} onClick={() =>
        void run(() => cancel({ ...args, shiftId: shift._id }))}>Cancelar turno de {shift.name}</button>}
    </li>)}</ul>
  </div>;
}

export function MyServiceShifts({ token }: { token: string }) {
  const shifts = useQuery(api.services.mine, { token });
  const respond = useMutation(api.services.respond);
  const { error, busy, run } = useOperation();
  if (!shifts?.some(shift => shift.state !== "canceled")) return null;
  return <section className="space-y-3 rounded-card border border-ink/10 bg-card p-4">
    <h2 className="text-lg font-bold">Mis turnos</h2>
    {error && <p role="alert">{error}</p>}
    <ul className="space-y-3">{shifts.filter(shift => shift.state !== "canceled").map(shift => <li key={shift._id}>
      <p className="font-semibold">{shift.activity.title} · {shift.activity.date} · {shift.activity.startTime}–{shift.activity.endTime}</p>
      <p>{shift.team} · {shift.duty} · {states[shift.state]}</p>
      {shift.activity.servicePlan && <details><summary>Ver plan de la actividad</summary><p className="whitespace-pre-wrap break-words">{shift.activity.servicePlan}</p></details>}
      {shift.state === "pending" && <div className="mt-2 flex flex-wrap gap-2">
        <button className={button} disabled={busy} onClick={() => void run(() => respond({ token, shiftId: shift._id, accept: true }))}>Confirmar turno</button>
        <button className={button} disabled={busy} onClick={() => void run(() => respond({ token, shiftId: shift._id, accept: false }))}>Rechazar turno</button>
      </div>}
    </li>)}</ul>
  </section>;
}
