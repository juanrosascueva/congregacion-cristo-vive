import { useRef, useState, type FormEvent } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import ResponsiveSheet from "./ResponsiveSheet";
import { ServicePlanner } from "./ServiceShifts";

type CampusContext = { campusId: Id<"campus">; token: string };
type Activity = Doc<"churchActivities">;
const types = { service: "Culto", cell: "Célula", class: "Clase", rehearsal: "Ensayo", event: "Evento" } as const;
const categoryColors = {
  service: ["bg-violet-500", "bg-violet-100 text-violet-900"],
  cell: ["bg-emerald-500", "bg-emerald-100 text-emerald-900"],
  class: ["bg-blue-500", "bg-blue-100 text-blue-900"],
  rehearsal: ["bg-amber-500", "bg-amber-100 text-amber-900"],
  event: ["bg-pink-500", "bg-pink-100 text-pink-900"],
};
const monthFormat = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("es-PE", { dateStyle: "full", timeZone: "UTC" });
const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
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
  const [selected, setSelected] = useState(today);
  const [dayOpen, setDayOpen] = useState(false);
  const registerButton = useRef<HTMLButtonElement>(null);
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
  const currentDay = today();
  const firstDay = new Date(Date.UTC(year, oneBasedMonth - 1, 1));
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const cellCount = Math.ceil((offset + Number(to.slice(-2))) / 7) * 7;
  const dates = Array.from({ length: cellCount }, (_, index) =>
    new Date(Date.UTC(year, oneBasedMonth - 1, index - offset + 1)).toISOString().slice(0, 10));
  const byDate = new Map<string, typeof meetings>();
  for (const meeting of meetings) {
    const day = byDate.get(meeting.date) ?? [];
    day.push(meeting);
    byDate.set(meeting.date, day);
  }
  const dayMeetings = byDate.get(selected) ?? [];
  const dayTitle = dayFormat.format(new Date(selected));
  const detailOpen = Boolean(form || roster || service);
  function closeDetails() {
    setForm(undefined);
    setRoster(undefined);
    setService(undefined);
    if (dayOpen && detailOpen) requestAnimationFrame(() => registerButton.current?.focus());
  }
  function selectDate(date: string) {
    setSelected(date);
    setMonth(date.slice(0, 7));
    setError("");
  }
  function moveMonth(delta: number) {
    const next = new Date(Date.UTC(year, oneBasedMonth - 1 + delta, 1)).toISOString().slice(0, 10);
    selectDate(next.slice(0, 7) === currentDay.slice(0, 7) ? currentDay : next);
  }
  return <div className="space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1"><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold text-balance">Calendario</h1></div>
      <button className={primary} onClick={() => setForm("new")}><Plus size={18} aria-hidden="true" />Programar actividad</button>
    </header>
    <section aria-label="Calendario mensual" aria-busy={!calendar} className="overflow-hidden rounded-card border border-ink/10 bg-card shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div>
          <h2 className="font-display text-xl font-bold capitalize sm:text-2xl" aria-live="polite">{monthFormat.format(firstDay)}</h2>
          <p className="text-xs text-ink/65">{calendar ? `${meetings.length} ${meetings.length === 1 ? "actividad" : "actividades"} en el mes` : "Cargando actividades…"}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => moveMonth(-1)} disabled={month === "2000-01"} aria-label="Mes anterior" className="grid size-10 place-items-center rounded-lg border border-ink/15 hover:bg-ink/5 focus-visible:outline-primary-600 disabled:opacity-40"><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" onClick={() => selectDate(currentDay)} className="min-h-10 rounded-lg border border-ink/15 px-3 text-sm font-semibold hover:bg-ink/5 focus-visible:outline-primary-600">Hoy</button>
          <button type="button" onClick={() => moveMonth(1)} disabled={month === "2099-12"} aria-label="Mes siguiente" className="grid size-10 place-items-center rounded-lg border border-ink/15 hover:bg-ink/5 focus-visible:outline-primary-600 disabled:opacity-40"><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 border-y border-ink/10 bg-ink/5 py-2 text-center text-xs font-semibold text-ink/70">
        {weekdays.map(day => <span key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-px bg-ink/10">
        {dates.map(date => {
          const entries = byDate.get(date) ?? [];
          const inMonth = date.startsWith(month);
          const isToday = date === currentDay;
          return <button key={date} type="button" disabled={!inMonth} onClick={() => { selectDate(date); setDayOpen(true); }}
            aria-current={isToday ? "date" : undefined} aria-haspopup="dialog"
            aria-label={`${dayFormat.format(new Date(date))}, ${entries.length} ${entries.length === 1 ? "actividad" : "actividades"}`}
            className={`relative flex min-h-12 min-w-0 flex-col items-center gap-1 px-1 py-1.5 text-left focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 sm:min-h-24 sm:items-start sm:px-2 ${selected === date ? "bg-primary-50 ring-1 ring-inset ring-primary-500 dark:bg-primary-950/40" : inMonth ? "bg-card hover:bg-primary-50 dark:hover:bg-primary-950/30" : "bg-paper text-ink/35"}`}>
            <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums ${isToday ? "bg-primary-600 text-white" : ""}`}>{Number(date.slice(-2))}</span>
            <span aria-hidden="true" className="flex gap-0.5 sm:hidden">{entries.slice(0, 3).map(item => <span key={item.id} className={`size-1.5 rounded-full ${item.status === "canceled" || !item.event ? "bg-ink/35" : categoryColors[item.event.type][0]}`} />)}</span>
            <span aria-hidden="true" className="hidden w-full space-y-1 sm:block">
              {entries.slice(0, 2).map(item => <span key={item.id} className={`block truncate rounded px-1.5 py-0.5 text-xs font-medium ${item.status === "canceled" ? "bg-ink/5 text-ink/60 line-through" : item.event ? categoryColors[item.event.type][1] : "bg-ink/5 text-ink/80"}`}>{item.time ? `${item.time} ` : ""}{item.title}</span>)}
              {entries.length > 2 && <span className="block px-1 text-xs text-ink/70">+{entries.length - 2} más</span>}
            </span>
          </button>;
        })}
      </div>
    </section>
    {(dayOpen || detailOpen) && <ResponsiveSheet
      title={form ? (form === "new" ? "Programar actividad" : "Editar actividad") : roster ? `Asistencia · ${roster.title}` : service ? `Plan y servidores · ${service.title}` : `Agenda · ${dayTitle}`}
      onClose={() => { closeDetails(); if (!detailOpen) setDayOpen(false); }}
    >
      {detailOpen && dayOpen && <button autoFocus type="button" className={`${outline} mb-4`} onClick={closeDetails}><ChevronLeft size={16} aria-hidden="true" />Volver a las actividades del día</button>}
      {form ? <ActivityForm {...context} activity={form === "new" ? undefined : form} defaultDate={selected}
        onDone={(date) => { selectDate(date); closeDetails(); setDayOpen(true); }} /> :
      roster ? <ActivityRoster {...context} activity={roster} /> :
      service ? <ServicePlanner {...context} activity={service} /> :
      <section aria-label="Actividades del día" className="space-y-4">
        <button ref={registerButton} className={primary} onClick={() => setForm("new")}><Plus size={16} aria-hidden="true" />Registrar actividad</button>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      {!calendar ? <p role="status">Cargando actividades…</p> :
        dayMeetings.length === 0 ? <p className="rounded-lg border border-dashed border-ink/15 px-4 py-5 text-sm text-ink/70">No hay actividades programadas para este día.</p> :
        <ul className="divide-y divide-ink/10">{dayMeetings.map(({ id, date, event, title, type, status }) => <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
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
          </> : <button className={outline} onClick={() => { setDayOpen(false); onOpenAttendance(); }}>Abrir asistencia de adolescentes</button>}</div>
        </li>)}</ul>}
      {calendar?.truncated && <p className="text-sm">Se muestran las primeras 300 actividades de cada tipo para este mes.</p>}
      </section>}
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
  const openCheckin = useMutation(api.churchCalendar.openCheckin);
  const [qr, setQr] = useState("");
  const roster = useQuery(api.churchCalendar.roster, args);
  const mark = useMutation(api.churchCalendar.mark);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { results } = usePaginatedQuery(api.people.list,
    search.trim().length >= 2 ? { ...context, search: search.trim() } : "skip", { initialNumItems: 15 });
  return <div className="space-y-4">
    <button className={outline} disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try {
        const code = await openCheckin({ ...args, code: crypto.randomUUID() });
        const { toDataURL } = await import("qrcode");
        setQr(await toDataURL(window.location.origin + "/#asistencia=" + code, { width: 256 }));
      } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
    }}>Mostrar QR de asistencia</button>
    {qr && <figure><img src={qr} alt="QR para confirmar asistencia" /><figcaption>Escanea e inicia sesión con tu cuenta. El QR vence 15 minutos después de generarlo.</figcaption></figure>}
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

export function CheckIn({ token, code }: { token: string; code: string }) {
  const mark = useMutation(api.churchCalendar.checkIn);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <main className="mx-auto max-w-lg space-y-4 p-6"><h1 className="text-2xl font-bold">Asistencia a la actividad</h1>
    {saved ? <p role="status">Asistencia registrada en {saved}.</p> : <button className={primary} disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try { setSaved(await mark({ token, code })); }
      catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
    }}>Confirmar mi asistencia</button>}
    {error && <p role="alert">{error}</p>}
    <a className={outline} href="/">Volver al inicio</a>
  </main>;
}
