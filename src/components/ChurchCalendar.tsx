import { useState, type FormEvent } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import ResponsiveSheet from "./ResponsiveSheet";
import { ServicePlanner } from "./ServiceShifts";

type CampusContext = { campusId: Id<"campus">; token: string };
type Activity = Doc<"churchActivities">;
const types = { service: "Culto", cell: "Célula", class: "Clase", rehearsal: "Ensayo", event: "Evento" } as const;
const legacyTypes = { culto_adolescentes: "Culto de adolescentes", celula: "Célula", discipulado: "Discipulado", ensayo: "Ensayo", evento_especial: "Evento especial", campamento: "Campamento" };
const marks = { present: "Presente", absent: "Ausente", excused: "Justificado" } as const;
const field = "mt-1 w-full rounded-lg border border-ink/20 bg-card px-3 py-2 text-ink focus-visible:outline-primary-600";
const outline = "game-pill game-pill--outline";
const primary = "game-pill game-pill--primary";
const panel = "space-y-4 rounded-card border border-ink/10 bg-card p-4 sm:p-5";

function errorText(error: unknown) {
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : "No se pudo completar la operación.";
}

function today() {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function ChurchCalendar({ campusName, onOpenAttendance, ...context }: CampusContext & { campusName: string; onOpenAttendance: () => void }) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [form, setForm] = useState<Activity | "new">();
  const [roster, setRoster] = useState<Activity>();
  const [service, setService] = useState<Activity>();
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const [year, oneBasedMonth] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = validMonth ? new Date(Date.UTC(year, oneBasedMonth, 0)).toISOString().slice(0, 10) : "";
  const calendar = useQuery(api.churchCalendar.list, validMonth ? { ...context, from, to } : "skip");
  const cancel = useMutation(api.churchCalendar.cancel);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const meetings = [
    ...(calendar?.activities ?? []).map((event) => ({ id: event._id, date: event.date, time: event.startTime, event, title: event.title, type: types[event.type], status: event.status })),
    ...(calendar?.meetings ?? []).map((event) => ({ id: event._id, date: event.date, time: "", event: undefined, title: event.title || legacyTypes[event.type], type: "Adolescentes", status: event.status })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  return <div className="space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold">Calendario</h1></div>
      <button className={primary} onClick={() => setForm("new")}>Programar actividad</button>
    </header>
    <section className={panel}>
      <label className="block max-w-xs text-sm font-semibold">Mes de actividades<input className={field} type="month" min="2000-01" max="2099-12" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      {!validMonth ? <p>Selecciona un mes.</p> : !calendar ? <p role="status">Cargando actividades…</p> :
        meetings.length === 0 ? <p>No hay actividades en este mes.</p> :
        <ul className="divide-y divide-ink/10">{meetings.map(({ id, date, event, title, type, status }) => <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-semibold">{title}</p><p className="text-sm text-ink/70">{date}{event ? ` · ${event.startTime}–${event.endTime}` : ""} · {type}{event?.place ? ` · ${event.place}` : ""}{status === "canceled" ? " · Cancelada" : status === "completed" ? " · Cerrada" : ""}</p></div>
          <div className="flex flex-wrap gap-2">{event?.trainingLessonId ? <span className="text-sm text-ink/70">Gestionada en Formación</span> : event ? status === "planned" && <>
            <button className={outline} onClick={() => setRoster(event)} aria-label={`Asistencia de ${title}`}>Asistencia</button>
            {["service", "rehearsal"].includes(event.type) && <button className={outline} onClick={() => setService(event)}>Plan y servidores</button>}
            <button className={outline} onClick={() => setForm(event)} aria-label={`Editar ${title}`}>Editar</button>
            <button className={outline} disabled={busy} onClick={async () => {
              if (!window.confirm(`¿Cancelar ${title} del ${date}?`)) return;
              setBusy(true); setError("");
              try { await cancel({ ...context, activityId: event._id }); } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
            }} aria-label={`Cancelar ${title}`}>Cancelar</button>
          </> : <button className={outline} onClick={onOpenAttendance}>Abrir asistencia de adolescentes</button>}</div>
        </li>)}</ul>}
      {calendar?.truncated && <p className="text-sm">Se muestran las primeras 300 actividades de cada tipo para este mes.</p>}
    </section>
    {form && <ResponsiveSheet title={form === "new" ? "Programar actividad" : "Editar esta fecha"} onClose={() => setForm(undefined)}>
      <ActivityForm {...context} activity={form === "new" ? undefined : form} defaultDate={month === today().slice(0, 7) ? today() : from}
        onDone={(date) => { setMonth(date.slice(0, 7)); setForm(undefined); }} />
    </ResponsiveSheet>}
    {roster && <ResponsiveSheet title={`Asistencia · ${roster.title}`} onClose={() => setRoster(undefined)}>
      <ActivityRoster {...context} activity={roster} />
    </ResponsiveSheet>}
    {service && <ResponsiveSheet title={`Plan y servidores · ${service.title}`} onClose={() => setService(undefined)}>
      <ServicePlanner {...context} activity={service} />
    </ResponsiveSheet>}
  </div>;
}

function ActivityForm({ activity, defaultDate, onDone, ...context }: CampusContext & { activity?: Activity; defaultDate: string; onDone: (date: string) => void }) {
  const groups = useQuery(api.churchCalendar.groups, context);
  const create = useMutation(api.churchCalendar.create);
  const update = useMutation(api.churchCalendar.update);
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "");
    const payload = {
      ...context, date: read("date"), startTime: read("start"), endTime: read("end"), title: read("title"),
      type: read("type") as keyof typeof types, place: read("place") || undefined,
      groupId: (read("group") || undefined) as Id<"group"> | undefined,
    };
    setBusy(true);
    setError("");
    try {
      if (activity) await update({ ...payload, activityId: activity._id });
      else await create({ ...payload, requestId, occurrences: Number(read("occurrences")) });
      onDone(payload.date);
    } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
  }
  return <form className="space-y-4" onSubmit={save}>
    <label className="block text-sm font-semibold">Título<input className={field} name="title" maxLength={120} defaultValue={activity?.title} required /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-semibold">Tipo<select className={field} name="type" defaultValue={activity?.type ?? "event"}>
        {Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="block text-sm font-semibold">Fecha<input className={field} name="date" type="date" min="2000-01-01" max="2099-12-31" defaultValue={activity?.date ?? defaultDate} required /></label>
      <label className="block text-sm font-semibold">Hora de inicio<input className={field} name="start" type="time" defaultValue={activity?.startTime} required /></label>
      <label className="block text-sm font-semibold">Hora de fin<input className={field} name="end" type="time" defaultValue={activity?.endTime} required /></label>
      <label className="block text-sm font-semibold">Lugar<input className={field} name="place" maxLength={160} defaultValue={activity?.place} /></label>
      <label className="block text-sm font-semibold">Grupo<select key={groups ? "loaded" : "loading"} className={field} name="group" defaultValue={activity?.groupId ?? ""}>
        <option value="">Toda la sede</option>
        {groups?.map((group) => <option key={group._id} value={group._id}>{group.name} · {group.ministryName}</option>)}
      </select></label>
    </div>
    {!activity && <label className="block text-sm font-semibold">Número de fechas semanales<input className={field} name="occurrences" type="number" min={1} max={16} defaultValue={1} required /></label>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <button className={primary} type="submit" disabled={busy || !groups}>{busy ? "Guardando…" : "Guardar actividad"}</button>
  </form>;
}

function ActivityRoster({ activity, ...context }: CampusContext & { activity: Activity }) {
  const args = { ...context, activityId: activity._id };
  const roster = useQuery(api.churchCalendar.roster, args);
  const mark = useMutation(api.churchCalendar.mark);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { results } = usePaginatedQuery(api.people.list,
    search.trim().length >= 2 ? { ...context, search: search.trim() } : "skip", { initialNumItems: 15 });
  return <div className="space-y-4">
    <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setBusy(true); setError("");
      try { await mark({ ...args, personId: String(data.get("person")) as Id<"people">, status: String(data.get("status")) as keyof typeof marks }); }
      catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
    }}>
      <label className="block text-sm font-semibold">Buscar persona<input className={field} value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
      <label className="block text-sm font-semibold">Ficha<select className={field} name="person" key={search} defaultValue="" required>
        <option value="" disabled>Selecciona una persona</option>
        {results.map((row) => <option key={row._id} value={row._id}>{row.firstName} {row.lastName}</option>)}
      </select></label>
      <label className="block text-sm font-semibold">Estado<select className={field} name="status">
        {Object.entries(marks).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <button className={primary} disabled={busy}>Guardar asistencia</button>
    </form>
    <h3 className="font-semibold">Asistencia registrada</h3>
    {!roster ? <p role="status">Cargando asistencia…</p> : roster.rows.length ?
      <ul className="space-y-1 text-sm">{roster.rows.map((row) => <li key={row.personId}>{row.name} · {marks[row.status]}</li>)}</ul> :
      <p className="text-sm">Aún no se ha marcado asistencia.</p>}
    {roster?.truncated && <p className="text-sm">Se muestran los primeros 300 registros.</p>}
  </div>;
}
