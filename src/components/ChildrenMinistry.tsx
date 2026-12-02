import { useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import QRCode from "qrcode";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import ResponsiveSheet from "./ResponsiveSheet";

type Scope = { token: string; campusId: Id<"campus"> };
const field = "block w-full rounded-xl border border-ink/15 bg-card px-3 py-2";
const primary = "game-pill game-pill--primary";
const outline = "game-pill game-pill--outline";
const time = (value: string) => new Date(value).toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" });

export default function ChildrenMinistry({ campusName, initialPersonId, ...scope }: Scope & { campusName: string; initialPersonId?: Id<"people"> }) {
  const [date, setDate] = useState(new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10));
  const [open, setOpen] = useState(Boolean(initialPersonId));
  const [scannedPersonId, setScannedPersonId] = useState(initialPersonId);
  const [scanError, setScanError] = useState("");
  const [serviceOpen, setServiceOpen] = useState(false);
  const [activeService, setActiveService] = useState<Id<"churchActivities">>();
  const [selected, setSelected] = useState<Id<"childrenVisits">>();
  const services = useQuery(api.children.services, { ...scope, from: date.slice(0, 7) + "-01", to: date.slice(0, 7) + "-31" });
  const entries = useQuery(api.children.list, { ...scope, date });
  const selectedEntry = entries?.rows.find(row => row._id === selected);
  const closeEntry = () => {
    setOpen(false);
    setScannedPersonId(undefined);
    if (initialPersonId) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  };
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold text-balance">Ministerio infantil</h1></div>
      <button className={primary} onClick={() => setServiceOpen(true)}>Programar culto infantil</button>
    </header>
    <section className="space-y-3"><h2 className="text-lg font-bold">Cultos infantiles del mes</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{services?.map(service => <article key={service._id} className="rounded-card border border-ink/10 bg-card p-4 shadow-sm">
        <p className="text-sm font-semibold text-primary-700">{service.date} · {service.startTime}–{service.endTime}</p><h3 className="font-bold">{service.title}</h3>
        <p className="text-sm text-ink/60">{service.place || "Lugar por definir"}</p>
        {service.childrenMaterials && <p className="mt-2 whitespace-pre-wrap text-sm">Materiales: {service.childrenMaterials}</p>}
        <button className={outline} onClick={() => { setActiveService(service._id); setServiceOpen(true); }}>Editar culto y materiales</button>
      </article>)}</div>
      {services?.length === 0 && <p className="rounded-card border border-ink/10 bg-card p-5">Aún no hay cultos infantiles programados este mes.</p>}
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Ingreso y retiro</h2><button className={primary} onClick={() => setOpen(true)}>Registrar entrada</button></div>
    <form className="flex flex-wrap items-end gap-2 rounded-card border border-ink/10 bg-card p-4" onSubmit={event => {
      event.preventDefault();
      const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
      const person = code.match(/persona=([a-z0-9]{32})/)?.[1] ?? code;
      const campus = code.match(/sede=([a-z0-9]{32})/)?.[1];
      if (!/^[a-z0-9]{32}$/.test(person) || (campus && campus !== scope.campusId)) {
        setScanError("El QR no corresponde a una ficha de esta sede.");
        return;
      }
      setScanError("");
      setScannedPersonId(person as Id<"people">);
      setOpen(true);
      event.currentTarget.reset();
    }}><label className="min-w-56 flex-1 text-sm font-semibold">Leer QR personal o pegar su código<input className={field} name="code" autoComplete="off" required /></label><button className={outline}>Abrir ficha</button>{scanError && <p role="alert" className="w-full text-sm text-danger-700">{scanError}</p>}</form>
    <div className="grid grid-cols-3 gap-3">{[
      ["Entradas", entries?.rows.length], ["En salones", entries?.rows.filter(row => !row.departedAt).length], ["Salidas", entries?.rows.filter(row => row.departedAt).length],
    ].map(([label, value]) => <div key={label} className="rounded-card border border-ink/10 bg-card p-4"><p className="text-sm text-ink/60">{label}</p><p className="text-3xl font-bold tabular-nums text-primary-700">{value ?? "—"}</p></div>)}</div>
    <label className="block max-w-xs text-sm font-semibold">Fecha<input className={field} type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
    {!entries ? <p role="status">Cargando entradas…</p> : <div className="grid gap-3 md:grid-cols-2">{entries.rows.map(row => <article key={row._id} className="space-y-3 rounded-card border border-ink/10 bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3"><h2 className="font-bold">{row.name}</h2><span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">{row.departedAt ? "Retirado" : "En salón"}</span></div>
      <p className="text-sm">{row.room} · Entrada {time(row.arrivedAt)}{row.departedAt && " · Salida " + time(row.departedAt)}</p>
      <p className="text-sm text-ink/60">Retiro previsto con {row.collector}</p>
      {!row.departedAt && <button className={outline} onClick={() => setSelected(row._id)}>Registrar salida</button>}
    </article>)}</div>}
    {entries?.rows.length === 0 && <p className="rounded-card border border-ink/10 bg-card p-6">No hay entradas registradas en esta fecha.</p>}
    {entries?.truncated && <p>Se muestran las primeras 200 entradas. Los contadores corresponden a estos registros.</p>}
    {serviceOpen && <ResponsiveSheet title="Culto infantil" onClose={() => { setServiceOpen(false); setActiveService(undefined); }}><ServiceForm scope={scope} service={services?.find(row => row._id === activeService)} onDone={() => { setServiceOpen(false); setActiveService(undefined); }} /></ResponsiveSheet>}
    {open && <ResponsiveSheet title="Registrar entrada" onClose={closeEntry}><ChildForm scope={scope} personId={scannedPersonId} onDone={closeEntry} /></ResponsiveSheet>}
    {selectedEntry && <ResponsiveSheet title={"Salida de " + selectedEntry.name} onClose={() => setSelected(undefined)}><ChildForm scope={scope} personId={selectedEntry.personId} visitId={selectedEntry._id} onDone={() => setSelected(undefined)} /></ResponsiveSheet>}
  </div>;
}

function PersonSelect({ scope, label, onChange }: { scope: Scope; label: string; onChange: (id: Id<"people">) => void }) {
  const [search, setSearch] = useState("");
  const { results } = usePaginatedQuery(api.people.list, search.trim().length >= 2 ? { ...scope, search: search.trim() } : "skip", { initialNumItems: 15 });
  return <div className="space-y-2"><label className="block text-sm font-semibold">Buscar {label}<input type="search" className={field} value={search} onChange={event => setSearch(event.target.value)} /></label>
    <label className="block text-sm font-semibold">{label}<select className={field} defaultValue="" key={search} onChange={event => onChange(event.target.value as Id<"people">)}><option value="">Selecciona una ficha</option>{results.map(person => <option key={person._id} value={person._id}>{person.firstName} {person.lastName}</option>)}</select></label>
  </div>;
}

function ChildForm({ scope, personId: initialPerson, visitId, onDone }: { scope: Scope; personId?: Id<"people">; visitId?: Id<"childrenVisits">; onDone: () => void }) {
  const [personId, setPerson] = useState(initialPerson);
  const [collectorId, setCollector] = useState<Id<"people">>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [card, setCard] = useState("");
  const child = useQuery(api.children.childCard, personId ? { ...scope, personId } : "skip");
  const today = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
  const services = useQuery(api.children.services, { ...scope, from: today, to: today });
  const authorized = useQuery(api.children.authorized, personId ? { ...scope, personId } : "skip");
  const authorize = useMutation(api.children.authorize);
  const enter = useMutation(api.children.enter);
  const depart = useMutation(api.children.depart);
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await action(); } catch (problem) { setError(problem instanceof ConvexError && typeof problem.data === "string" ? problem.data : "No se pudo guardar. Inténtalo nuevamente."); } finally { setBusy(false); }
  }
  return <div className="space-y-5">
    {!initialPerson && <PersonSelect scope={scope} label="niño o niña" onChange={id => { setPerson(id); setCollector(undefined); setCard(""); }} />}
    {personId && child === null && <p role="alert">Esta ficha no está activa en la sede seleccionada.</p>}
    {personId && child !== null && <>
      {child && <div className="rounded-xl border border-ink/10 p-4"><p className="font-semibold">Credencial personal · {child.name}</p>
        <button className={outline} onClick={async () => setCard(await QRCode.toDataURL(`${window.location.origin}/#infantil?sede=${scope.campusId}&persona=${personId}`, { width: 220 }))}>Mostrar QR personal</button>
        {card && <><img className="mt-3" src={card} alt={"Código personal de " + child.name} /><p className="text-sm text-ink/60">El personal busca esta ficha y confirma la entrada. El código no autoriza por sí solo el ingreso ni el retiro.</p></>}
      </div>}
      <details className="rounded-xl border border-ink/10 p-4"><summary className="cursor-pointer font-semibold">Personas autorizadas para el retiro</summary>
        <p className="my-3 text-sm text-ink/60">Registra la autorización del responsable familiar antes de habilitar un retiro.</p>
        <PersonSelect scope={scope} label="persona autorizada" onChange={setCollector} />
        <button className={outline} disabled={busy || !collectorId} onClick={() => void run(() => authorize({ ...scope, personId, collectorId: collectorId!, allowed: true }))}>Autorizar retiro</button>
        <ul className="mt-3 space-y-2">{authorized?.map(row => <li key={row._id} className="flex flex-wrap items-center justify-between gap-2">{row.name}<button className={outline} disabled={busy} onClick={() => void run(() => authorize({ ...scope, personId, collectorId: row.collectorId, allowed: false }))}>Revocar autorización</button></li>)}</ul>
      </details>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void run(async () => {
          const collectorId = String(data.get("collector")) as Id<"people">;
          if (visitId) await depart({ ...scope, visitId, collectorId, identityVerified: data.get("verified") === "on" });
          else await enter({ ...scope, personId, collectorId, activityId: String(data.get("activity")) as Id<"churchActivities">, room: String(data.get("room")) });
          onDone();
        });
      }}>
        <label className="block text-sm font-semibold">{visitId ? "Persona presente para recoger" : "Persona prevista para recoger"}<select name="collector" className={field} defaultValue="" required><option value="">Selecciona una persona autorizada</option>{authorized?.map(row => <option key={row._id} value={row.collectorId}>{row.name}</option>)}</select></label>
        {!visitId && <label className="block text-sm font-semibold">Culto infantil<select className={field} name="activity" required defaultValue=""><option value="">Selecciona el culto de hoy</option>{services?.map(service => <option key={service._id} value={service._id}>{service.title} · {service.startTime}</option>)}</select></label>}
        {!visitId && <label className="block text-sm font-semibold">Salón<input name="room" className={field} required maxLength={80} /></label>}
        {visitId && <label className="flex items-start gap-2 text-sm"><input name="verified" type="checkbox" required />Verifiqué presencialmente la identidad y la autorización de la persona que recoge.</label>}
        <button className={primary} disabled={busy || !authorized?.length}>{visitId ? "Confirmar salida" : "Guardar entrada"}</button>
      </form>
    </>}
    {error && <p role="alert" className="text-danger-700">{error}</p>}
  </div>;
}

function ServiceForm({ scope, service, onDone }: { scope: Scope; service?: { _id: Id<"churchActivities">; title: string; date: string; startTime: string; endTime: string; place?: string; childrenMaterials?: string }; onDone: () => void }) {
  const save = useMutation(api.children.saveService);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      await save({ ...scope, activityId: service?._id, title: String(data.get("title")), date: String(data.get("date")), startTime: String(data.get("start")), endTime: String(data.get("end")), place: String(data.get("place")), materials: String(data.get("materials")) });
      onDone();
    } catch (problem) { setError(problem instanceof ConvexError && typeof problem.data === "string" ? problem.data : "No se pudo guardar el culto."); } finally { setBusy(false); }
  }}>
    <label className="block font-semibold">Nombre<input className={field} name="title" required maxLength={120} defaultValue={service?.title || "Culto infantil"} /></label>
    <div className="grid gap-3 sm:grid-cols-3"><label>Fecha<input className={field} name="date" type="date" required defaultValue={service?.date} /></label><label>Inicio<input className={field} name="start" type="time" required defaultValue={service?.startTime} /></label><label>Fin<input className={field} name="end" type="time" required defaultValue={service?.endTime} /></label></div>
    <label>Lugar<input className={field} name="place" maxLength={160} defaultValue={service?.place} /></label>
    <label>Materiales por culto<textarea className={field} name="materials" rows={5} maxLength={4000} defaultValue={service?.childrenMaterials} /></label>
    {error && <p role="alert" className="text-danger-700">{error}</p>}
    <button className={primary} disabled={busy}>Guardar culto</button>
  </form>;
}
