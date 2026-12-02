import { useEffect, useState, type FormEvent } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import QRCode from "qrcode";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import ResponsiveSheet from "./ResponsiveSheet";
import { parseDelimited } from "./TeenImportModal";

type CampusContext = { campusId: Id<"campus">; token: string };
const field = "mt-1 w-full rounded-lg border border-ink/20 bg-card px-3 py-2 text-ink focus-visible:outline-primary-600";
const panel = "space-y-4 rounded-card border border-ink/10 bg-card p-4 sm:p-5";
const outline = "game-pill game-pill--outline";
const primary = "game-pill game-pill--primary";
const stages = { visit: "Primera visita", contacted: "Contacto realizado", connected: "En integración", member: "Miembro" } as const;
const relationships = { partner: "Pareja", parent: "Padre o madre", child: "Hijo o hija", sibling: "Hermano o hermana", guardian: "Encargado", dependent: "Persona a cargo", other: "Otro familiar" } as const;
const purposes = { contact: "Contacto por visita", email: "Correo", whatsapp: "WhatsApp", photo: "Fotografía" } as const;
const dateFormat = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" });
const birthdayFormat = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", timeZone: "America/Lima" });

function ageFromBirthDate(value?: string) {
  if (!value) return undefined;
  const birth = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return undefined;
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const birthdayPassed = today.getUTCMonth() > birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() >= birth.getUTCDate());
  if (!birthdayPassed) age -= 1;
  return age >= 0 && age < 130 ? age : undefined;
}

function birthdayLabel(value?: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : birthdayFormat.format(date);
}

function errorText(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  return "No se pudo completar la operación. Inténtalo de nuevo.";
}

export default function ChurchDirectory({ campusName, onOpenTeen, ...context }: CampusContext & { campusName: string; onOpenTeen: (id: string) => void }) {
  const [view, setView] = useState<"directory" | "intake">("directory");
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [filter, setFilter] = useState<"unassigned" | "assigned" | "member" | "serving">();
  const [selected, setSelected] = useState<Id<"people">>();
  const [sheet, setSheet] = useState<"new" | "import">();
  const summary = useQuery(api.people.summary, context);
  const { results, status, loadMore } = usePaginatedQuery(api.people.list,
    view === "directory" ? { ...context, search: search.trim() || undefined, archived, filter: archived ? undefined : filter } : "skip", { initialNumItems: 20 });
  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold">Personas</h1><p className="mt-1 text-sm text-ink/60">Conoce a las personas de tu iglesia y acompaña su camino.</p></div>
      <div className="flex flex-wrap gap-2">
        <button className={outline} onClick={() => setView("intake")}>Compartir registro</button>
        <button className={outline} onClick={() => setSheet("import")}>Importar CSV</button>
        <button className={primary} onClick={() => setSheet("new")}>Registrar persona</button>
      </div>
    </header>
    <section aria-label="Resumen de personas" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
      {[["Registradas", summary?.total], ["Sirven", summary?.serving], ["Con seguimiento", summary?.assigned], ["Miembros", summary?.members]].map(([label, value]) =>
        <div key={label} className="rounded-card bg-primary-50 px-3 py-3 sm:px-5 sm:py-4"><p className="text-xs font-semibold text-primary-700 sm:text-sm">{label}</p><p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink sm:text-3xl">{value === undefined ? "—" : `${value}${summary?.truncated ? "+" : ""}`}</p></div>)}
    </section>
    {summary?.truncated && <p className="text-sm text-ink/60">El resumen muestra hasta 1000 fichas de esta sede.</p>}
    <nav aria-label="Vistas de personas" className="flex flex-wrap gap-2 border-b border-ink/10 pb-3">
      <button className={view === "directory" ? primary : outline} aria-pressed={view === "directory"} onClick={() => setView("directory")}>Todas las personas</button>
      <button className={view === "intake" ? primary : outline} aria-pressed={view === "intake"} onClick={() => setView("intake")}>Registros recibidos y enlaces</button>
    </nav>
    {view === "intake" ? <VisitInbox {...context} onOpen={(id) => { setView("directory"); setSelected(id); }} /> :
      <section className="space-y-4" aria-label="Directorio de personas">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-60 flex-1 text-sm font-semibold">Buscar por nombre<input type="search" placeholder="Nombre o apellido" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} className={field} /></label>
            <label className="text-sm font-semibold">Estado<select className={field} value={archived ? "archived" : "active"} onChange={(event) => { setArchived(event.target.value === "archived"); setSelected(undefined); }}><option value="active">Activas</option><option value="archived">Archivadas</option></select></label>
          </div>
          {!archived && <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar personas">
            {[[undefined, "Todas"], ["serving", "Sirven"], ["unassigned", "Sin seguimiento"], ["assigned", "Con seguimiento"], ["member", "Miembros"]].map(([value, label]) =>
              <button key={label} type="button" className={filter === value ? primary : outline} aria-pressed={filter === value} onClick={() => { setFilter(value as typeof filter); setSelected(undefined); }}>{label}</button>)}
          </div>}
          {status === "LoadingFirstPage" ? <p role="status">Cargando fichas…</p> :
            results.length === 0 ? <p>No hay fichas que mostrar.</p> :
            <ul className="grid gap-3 md:grid-cols-2">
              {results.map((person) => <li key={person._id}>
                <button onClick={() => setSelected(person._id)} aria-pressed={selected === person._id}
                  className={`flex min-h-24 w-full items-start gap-3 rounded-card border p-4 text-left shadow-sm transition-colors hover:bg-primary-50 focus-visible:outline-primary-600 ${selected === person._id ? "border-primary-600 bg-primary-50" : "border-ink/10 bg-card"}`}>
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-50 text-sm font-bold text-primary-700">{person.firstName.slice(0, 1)}{person.lastName.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{person.firstName} {person.lastName}</span><span className="mt-1 block text-sm text-ink/60">{person.hasResponsible ? "Con seguimiento" : "Sin seguimiento"}{person.integrationStage ? ` · ${stages[person.integrationStage]}` : ""}</span>{person.birthDate && <span className="mt-1 block text-xs text-ink/60">Cumpleaños: {birthdayLabel(person.birthDate)}{ageFromBirthDate(person.birthDate) !== undefined ? ` · ${ageFromBirthDate(person.birthDate)} años` : ""}</span>}{person.serviceRoles.length > 0 && <span className="mt-2 block text-xs font-semibold text-primary-700">{person.serviceRoles.map(role => `${role.duty} · ${role.team}`).join(" · ")}</span>}</span>
                  <span aria-hidden="true" className="text-primary-700">›</span>
                </button>
              </li>)}
            </ul>}
          {(status === "CanLoadMore" || status === "LoadingMore") &&
            <button className={outline} onClick={() => loadMore(20)} disabled={status === "LoadingMore"}>Ver más fichas</button>}
      </section>}
    {selected && <ResponsiveSheet title="Ficha de persona" onClose={() => setSelected(undefined)}><PersonDetail key={selected} {...context} personId={selected} onOpenTeen={onOpenTeen} onClose={() => setSelected(undefined)} /></ResponsiveSheet>}
    {sheet === "new" && <ResponsiveSheet title="Nueva ficha" onClose={() => setSheet(undefined)}>
      <PersonForm {...context} onDone={(id) => { setView("directory"); setArchived(false); setSelected(id); setSheet(undefined); }} />
    </ResponsiveSheet>}
    {sheet === "import" && <ResponsiveSheet title="Importar fichas" onClose={() => setSheet(undefined)}><DirectoryImport {...context} /></ResponsiveSheet>}
  </div>;
}

function PersonForm({ person, linkedTeen, onDone, ...context }: CampusContext & {
  person?: Doc<"people">; linkedTeen?: boolean; onDone: (id: Id<"people">) => void;
}) {
  const create = useMutation(api.people.create);
  const update = useMutation(api.people.update);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const basics = {
      firstName: linkedTeen ? person!.firstName : read("firstName"), lastName: linkedTeen ? person!.lastName : read("lastName"),
      primaryPhone: read("primaryPhone") || undefined, email: read("email") || undefined, firstVisit: read("firstVisit") || undefined,
      birthDate: read("birthDate") || undefined,
    };
    setBusy(true);
    setError("");
    try {
      if (!person) {
        onDone(await create({ ...context, ...basics, confirmDuplicate: data.get("confirmDuplicate") === "on" }));
      } else {
        await update({
          ...context, ...basics, personId: person._id,
          integrationStage: read("integrationStage") as keyof typeof stages,
          nextAction: read("nextAction") || undefined, nextActionDate: read("nextActionDate") || undefined,
          takeResponsibility: data.get("takeResponsibility") === "on",
        });
        onDone(person._id);
      }
    } catch (problem) { setError(errorText(problem)); }
    finally { setBusy(false); }
  }
  return <form className="space-y-4" onSubmit={save}>
    {!linkedTeen && <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">Nombres<input className={field} name="firstName" defaultValue={person?.firstName} required maxLength={80} /></label>
      <label className="text-sm font-semibold">Apellidos<input className={field} name="lastName" defaultValue={person?.lastName} required maxLength={80} /></label>
      <label className="text-sm font-semibold">Teléfono<input className={field} name="primaryPhone" defaultValue={person?.primaryPhone} type="tel" maxLength={24} /></label>
      <label className="text-sm font-semibold">Correo<input className={field} name="email" defaultValue={person?.email} type="email" maxLength={254} /></label>
    </div>}
    <label className="block text-sm font-semibold">Fecha de primera visita<input className={field} name="firstVisit" defaultValue={person?.firstVisit} type="date" /></label>
    <label className="block text-sm font-semibold">Fecha de nacimiento<input className={field} name="birthDate" defaultValue={person?.birthDate} type="date" max={new Date().toISOString().slice(0, 10)} /><span className="mt-1 block text-xs font-normal text-ink/60">Se mostrará el cumpleaños y la edad calculada en la ficha.</span></label>
    {person ? <>
      <label className="block text-sm font-semibold">Etapa<select className={field} name="integrationStage" defaultValue={person.integrationStage ?? "visit"}>
        {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="block text-sm font-semibold">Próxima acción<input className={field} name="nextAction" defaultValue={person.nextAction} maxLength={300} /></label>
      <label className="block text-sm font-semibold">Fecha de próxima acción<input className={field} name="nextActionDate" defaultValue={person.nextActionDate} type="date" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="takeResponsibility" />Asignarme el seguimiento</label>
    </> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmDuplicate" />Ya revisé que no sea la misma persona si hay otra ficha con este nombre.</label>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <button className={primary} disabled={busy} type="submit">{busy ? "Guardando…" : "Guardar ficha"}</button>
  </form>;
}

function PersonDetail({ personId, onClose, onOpenTeen, ...context }: CampusContext & {
  personId: Id<"people">; onClose: () => void; onOpenTeen: (id: string) => void;
}) {
  const args = { ...context, personId };
  const detail = useQuery(api.people.detail, args);
  const setArchived = useMutation(api.people.setArchived);
  const setRelationship = useMutation(api.people.setRelationship);
  const recordConsent = useMutation(api.people.recordConsent);
  const setMembership = useMutation(api.churchCalendar.setMembership);
  const addServiceRole = useMutation(api.people.addServiceRole);
  const removeServiceRole = useMutation(api.people.removeServiceRole);
  const groups = useQuery(api.churchCalendar.groups, context);
  const [editing, setEditing] = useState(false);
  const [showFamily, setShowFamily] = useState(false);
  const [familySearch, setFamilySearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { results: familyResults } = usePaginatedQuery(api.people.list,
    showFamily && familySearch.trim().length >= 2 ? { ...context, search: familySearch.trim() } : "skip", { initialNumItems: 10 });
  if (detail === undefined) return <p role="status" className={panel}>Cargando ficha…</p>;
  if (detail === null) return <section className={panel}><p>Esta ficha ya no está disponible.</p><button className={outline} onClick={onClose}>Cerrar ficha</button></section>;
  const { person, family, consents, cells, teenId, responsibleName } = detail;
  const active = person.status === "active";
  async function change(operation: () => Promise<unknown>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try { await operation(); } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
  }
  return <section className={panel} aria-label="Ficha de persona">
    <header className="flex items-start justify-between gap-2">
      <div><h2 className="text-xl font-bold">{person.firstName} {person.lastName}</h2>
        <p className="text-sm text-ink/70">{active ? (person.integrationStage ? stages[person.integrationStage] : "Ficha activa") : "Ficha archivada"}</p></div>
      <button className={outline} onClick={onClose}>Cerrar ficha</button>
    </header>
    {editing ? <><PersonForm {...context} person={person} linkedTeen={Boolean(teenId)} onDone={() => setEditing(false)} />
      <button className={outline} onClick={() => setEditing(false)}>Cancelar edición</button></> :
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-semibold">Teléfono</dt><dd>{person.primaryPhone || "Sin registrar"}</dd></div>
        <div><dt className="font-semibold">Correo</dt><dd className="break-words">{person.email || "Sin registrar"}</dd></div>
        <div><dt className="font-semibold">Primera visita</dt><dd>{person.firstVisit || "Sin registrar"}</dd></div>
        <div><dt className="font-semibold">Cumpleaños</dt><dd>{birthdayLabel(person.birthDate) || "Sin registrar"}{ageFromBirthDate(person.birthDate) !== undefined ? ` · ${ageFromBirthDate(person.birthDate)} años` : ""}</dd></div>
        <div><dt className="font-semibold">Responsable de seguimiento</dt><dd>{responsibleName || "Sin asignar"}</dd></div>
        <div className="sm:col-span-2"><dt className="font-semibold">Próxima acción</dt><dd>{person.nextAction || "Sin programar"}{person.nextActionDate ? ` · ${person.nextActionDate}` : ""}</dd></div>
      </dl>}
    <div className="flex flex-wrap gap-2">
      {active && !editing && <button className={primary} onClick={() => setEditing(true)}>Editar ficha</button>}
      {teenId ? <button className={outline} onClick={() => onOpenTeen(teenId)}>Ver expediente de adolescentes</button> :
        <button className={outline} disabled={busy} onClick={() => void change(async () => {
          await setArchived({ ...args, archived: active });
          setEditing(false);
        })}>{active ? "Archivar ficha" : "Restaurar ficha"}</button>}
    </div>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <section className="space-y-3 border-t border-ink/10 pt-4">
      <div><h3 className="text-base font-bold">Equipos y cargos de servicio</h3><p className="text-sm text-ink/60">Los cargos vigentes aparecen en el directorio y en el filtro Sirven. Los turnos de una fecha se gestionan en Calendario.</p></div>
      {person.serviceRoles?.length ? <ul className="space-y-2">{person.serviceRoles.map(role => <li key={`${role.team}:${role.duty}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm"><span><strong>{role.duty}</strong> · {role.team}</span>{active && <button type="button" className="font-semibold text-primary-700 underline" disabled={busy} onClick={() => void change(() => removeServiceRole({ ...args, ...role }))}>Quitar cargo</button>}</li>)}</ul> : <p className="text-sm">Sin cargo de servicio registrado.</p>}
      {active && <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); void change(async () => { await addServiceRole({ ...args, team: String(data.get("team")), duty: String(data.get("duty")) }); form.reset(); }); }}>
        <label className="text-sm font-semibold">Equipo<input className={field} name="team" placeholder="Ej. Alabanza" required maxLength={80} /></label>
        <label className="text-sm font-semibold">Cargo<input className={field} name="duty" placeholder="Ej. Líder" required maxLength={120} /></label>
        <button className={outline} disabled={busy}>Añadir cargo</button>
      </form>}
    </section>
    <section className="space-y-2 border-t border-ink/10 pt-4">
      <h3 className="text-base font-bold">Grupos y células</h3>
      {cells.length ? <ul className="space-y-2">{cells.map((cell) => <li key={cell._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{cell.name}</span>
        <button disabled={busy} className="text-sm font-semibold underline" onClick={() => void change(() =>
          setMembership({ ...args, groupId: cell.groupId, active: false }))}>Retirar de {cell.name}</button>
      </li>)}</ul> : <p className="text-sm">Sin grupos nuevos vinculados.</p>}
      {active && groups?.some((group) => !cells.some((cell) => cell.groupId === group._id)) && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const groupId = String(new FormData(form).get("group")) as Id<"group">;
        void change(async () => { await setMembership({ ...args, groupId, active: true }); form.reset(); });
      }}>
        <label className="flex-1 text-sm font-semibold">Grupo para vincular<select className={field} required name="group" defaultValue="">
          <option value="" disabled>Selecciona un grupo</option>
          {groups.filter((group) => !cells.some((cell) => cell.groupId === group._id)).map((group) =>
            <option key={group._id} value={group._id}>{group.name} · {group.ministryName}</option>)}
        </select></label>
        <button className={outline} disabled={busy}>Vincular grupo</button>
      </form>}
    </section>
    <section className="space-y-2 border-t border-ink/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-bold">Familia</h3>
        {active && <button className={outline} onClick={() => setShowFamily(!showFamily)}>{showFamily ? "Cerrar búsqueda" : "Vincular familiar"}</button>}</div>
      {family.length ? <ul className="space-y-2">{family.map((link) => <li key={link._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{link.name} · {relationships[link.relationship]}</span>
        <button disabled={busy} className="text-sm font-semibold underline" onClick={() => void change(() => setRelationship({ ...args, relativeId: link.relativeId }))}>Quitar vínculo con {link.name}</button>
      </li>)}</ul> : <p className="text-sm">Sin familiares vinculados.</p>}
      {showFamily && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const relativeId = String(data.get("relative")) as Id<"people">;
        const relationship = String(data.get("relationship")) as keyof typeof relationships;
        void change(async () => { await setRelationship({ ...args, relativeId, relationship }); setShowFamily(false); });
      }}>
        <label className="block text-sm font-semibold">Buscar familiar<input className={field} value={familySearch} onChange={(event) => setFamilySearch(event.target.value)} maxLength={100} /></label>
        <label className="block text-sm font-semibold">Ficha<select className={field} name="relative" key={familySearch} required defaultValue="">
          <option value="" disabled>Selecciona una ficha</option>
          {familyResults.filter((relative) => relative._id !== personId).map((person) => <option key={person._id} value={person._id}>{person.firstName} {person.lastName}</option>)}
        </select></label>
        <label className="block text-sm font-semibold">Parentesco que tiene el familiar con esta persona<select className={field} name="relationship">
          {Object.entries(relationships).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className={primary} disabled={busy}>Guardar vínculo</button>
      </form>}
    </section>
    <section className="space-y-2 border-t border-ink/10 pt-4">
      <h3 className="text-base font-bold">Autorizaciones registradas</h3>
      {consents.length ? <ul className="space-y-1 text-sm">{consents.map((consent) => <li key={consent._id}>
        {purposes[consent.purpose]} · {consent.granted ? "Otorgada" : "Revocada"} · {dateFormat.format(new Date(consent.recordedAt))} · {consent.policyVersion}
      </li>)}</ul> : <p className="text-sm">Sin autorizaciones en el directorio.</p>}
      {!teenId && active && <details><summary className="cursor-pointer text-sm font-semibold">Registrar autorización o revocación</summary>
        <form className="mt-2 space-y-2" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void change(() => recordConsent({ ...args, purpose: String(data.get("purpose")) as keyof typeof purposes,
            granted: data.get("status") === "granted", policyVersion: String(data.get("version")) }));
        }}>
          <label className="block text-sm font-semibold">Finalidad<select className={field} name="purpose">
            {Object.entries(purposes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label className="block text-sm font-semibold">Estado<select className={field} name="status"><option value="revoked">Revocada</option><option value="granted">Otorgada</option></select></label>
          <label className="block text-sm font-semibold">Versión del aviso<input className={field} name="version" required maxLength={60} /></label>
          <button className={outline} disabled={busy}>Guardar autorización</button>
        </form>
      </details>}
    </section>
  </section>;
}

function VisitInbox({ onOpen, ...context }: CampusContext & { onOpen: (id: Id<"people">) => void }) {
  const rows = useQuery(api.visitorRegistration.pending, context);
  const links = useQuery(api.visitorRegistration.links, context);
  const issue = useMutation(api.visitorRegistration.issue);
  const review = useMutation(api.visitorRegistration.review);
  const revoke = useMutation(api.visitorRegistration.revoke);
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setQr("");
    if (url) void QRCode.toDataURL(url, { width: 224 }).then((image) => { if (current) setQr(image); }).catch(() => {});
    return () => { current = false; };
  }, [url]);
  async function change(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await operation(); } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
  }
  return <div className="grid items-start gap-4 xl:grid-cols-2">
    <section className={panel}><h2 className="text-lg font-bold">Solicitudes pendientes</h2>
      {rows === undefined ? <p role="status">Cargando solicitudes…</p> : rows.length === 0 ? <p>No hay visitas pendientes de revisión.</p> :
        <ul className="space-y-3">{rows.map((row) => <li className="space-y-2 rounded-lg border border-ink/10 p-3" key={row._id}>
          <p className="font-bold">{row.firstName} {row.lastName}</p><p className="text-sm">{row.phone} · {dateFormat.format(new Date(row.submittedAt))}</p>
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const decision = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
            if (decision !== "create" && decision !== "link" && decision !== "discard") return;
            if (decision === "discard" && !window.confirm("¿Descartar la solicitud y borrar sus datos de contacto?")) return;
            void change(async () => {
              const id = await review({ ...context, intakeId: row._id, decision,
                personId: (String(data.get("personId") ?? "") || undefined) as Id<"people"> | undefined,
                confirmDuplicate: data.get("confirm") === "on" });
              if (id) onOpen(id);
            });
          }}>
            {row.matches.length > 0 && <>
              <label className="block text-sm font-semibold">Fichas con nombres coincidentes<select name="personId" className={field}>
                <option value="">Selecciona si ya tiene ficha</option>
                {row.matches.map((person) => <option key={person._id} value={person._id} disabled={person.status !== "active"}>{person.firstName} {person.lastName}</option>)}
              </select></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" />Confirmo que, si creo una ficha, corresponde a otra persona.</label>
            </>}
            <div className="flex flex-wrap gap-2">
              <button className={primary} value="create" disabled={busy}>Crear ficha</button>
              {row.matches.length > 0 && <button className={outline} value="link" disabled={busy}>Vincular</button>}
              <button className={outline} value="discard" disabled={busy}>Descartar</button>
            </div>
          </form>
        </li>)}</ul>}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    </section>
    <section className={panel}><h2 className="text-lg font-bold">Enlaces de registro</h2>
      <button className={primary} disabled={busy} onClick={() => void change(async () => {
        const { secret } = await issue(context);
        setUrl(`${window.location.origin}/visita#clave=${secret}`);
      })}>Generar enlace de 7 días</button>
      {url && <div className="space-y-2">
        <label className="block text-sm font-semibold">Enlace para compartir<input className={field} value={url} readOnly onFocus={(event) => event.target.select()} /></label>
        <button className={outline} disabled={busy} onClick={() => { void change(() => navigator.clipboard.writeText(url)); }}>Copiar enlace</button>
        {qr && <a href={qr} download="registro-visita.png" className="block w-fit"><img src={qr} width={224} height={224} alt="Descargar QR para el registro de visitas" /></a>}
      </div>}
      {links && links.length > 0 && <ul className="space-y-2">{links.map((link) => <li key={link._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{link.enabled && link.expiresAt > Date.now() ? "Activo" : "Inactivo"} · {dateFormat.format(link.expiresAt)} · {link.submissions} envíos</span>
        {link.enabled && link.expiresAt > Date.now() && <button className={outline} disabled={busy} onClick={() => void change(async () => {
          await revoke({ ...context, linkId: link._id });
          setUrl("");
        })}>Revocar enlace</button>}
      </li>)}</ul>}
    </section>
  </div>;
}

function DirectoryImport(context: CampusContext) {
  const create = useMutation(api.people.create);
  type Row = { firstName: string; lastName: string; primaryPhone?: string; email?: string; status?: string };
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  return <div className="space-y-3">
    <p className="text-sm">Usa un CSV con las columnas <code>nombre,apellido,telefono,correo</code>. El nombre y el apellido son obligatorios. Hasta 100 fichas por archivo.</p>
    <label className="block text-sm font-semibold">Archivo CSV<input type="file" accept=".csv,text/csv" disabled={busy} className={field} onChange={async (event) => {
      setRows([]); setError(""); setFinished(false);
      const file = event.target.files?.[0];
      if (!file) return;
      setBusy(true);
      try {
        if (file.size > 128 * 1024) throw new Error("El archivo supera 128 KB.");
        const [headers = [], ...data] = parseDelimited(await file.text());
        const columns = headers.map((key) => key.trim().replace(/^\uFEFF/, "").toLowerCase());
        if (!columns.includes("nombre") || !columns.includes("apellido") || new Set(columns).size !== columns.length) {
          throw new Error("El CSV debe tener columnas únicas e incluir nombre y apellido.");
        }
        const records = data.filter((row) => row.some((value) => value.trim()));
        if (!records.length || records.length > 100) throw new Error("El CSV debe contener de 1 a 100 fichas.");
        setRows(records.map((row) => {
          const read = (key: string) => row[columns.indexOf(key)]?.trim() || "";
          const firstName = read("nombre");
          const lastName = read("apellido");
          return { firstName, lastName, primaryPhone: read("telefono") || undefined, email: read("correo") || undefined,
            status: !firstName || !lastName || row.length !== columns.length ? "Fila inválida" : undefined };
        }));
      } catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo leer el archivo."); }
      finally { setBusy(false); }
    }} /></label>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    {rows.length > 0 && <ul className="max-h-56 space-y-1 overflow-auto text-sm">{rows.map((row, index) => <li key={index}>{index + 1}. {row.firstName} {row.lastName}{row.status ? ` · ${row.status}` : ""}</li>)}</ul>}
    {finished && <p role="status">{rows.filter((row) => row.status === "Importada").length} de {rows.length} fichas importadas.</p>}
    {rows.some((row) => !row.status) && !finished && <button className={primary} disabled={busy} onClick={async () => {
      setBusy(true);
      const updated = [...rows];
      try {
        for (const [index, row] of rows.entries()) {
          if (row.status) continue;
          const { status: _status, ...person } = row;
          try { await create({ ...context, ...person }); updated[index] = { ...row, status: "Importada" }; }
          catch (problem) { updated[index] = { ...row, status: errorText(problem) }; }
        }
      } finally { setRows(updated); setBusy(false); setFinished(true); }
    }}>{busy ? "Importando…" : "Confirmar importación"}</button>}
  </div>;
}
