import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import ResponsiveSheet from "./ResponsiveSheet";

type CampusContext = { token: string; campusId: Id<"campus"> };
const field = "mt-1 w-full rounded-lg border border-ink/20 bg-card px-3 py-2 text-ink focus-visible:outline-primary-600";
const primary = "game-pill game-pill--primary";
const outline = "game-pill game-pill--outline";
const panel = "space-y-3 rounded-card border border-ink/10 bg-card p-4 sm:p-5";
const statuses = { present: "Presente", absent: "Ausente", excused: "Justificado" } as const;

function read(data: FormData, name: string) { return String(data.get(name) ?? "").trim(); }
function errorText(error: unknown) {
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : "No se pudo completar la operación.";
}

function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await operation(); } catch (problem) { setError(errorText(problem)); } finally { setBusy(false); }
  }
  return { busy, error, save };
}

export default function ChurchTraining({ manager, facilitator, participant, campusName, ...context }: CampusContext & { manager: boolean; facilitator: boolean; participant: boolean; campusName: string }) {
  const [selected, setSelected] = useState<Id<"trainingEditions">>();
  const [courseForm, setCourseForm] = useState<Doc<"trainingCourses"> | "new">();
  const [editionCourse, setEditionCourse] = useState<Doc<"trainingCourses">>();
  const [mine, setMine] = useState(!manager && !facilitator);
  const [view, setView] = useState<"programs" | "reports">("programs");
  const courses = useQuery(api.training.list, !mine && (manager || facilitator) ? context : "skip");
  const report = useQuery(api.training.report, !mine && manager && view === "reports" ? context : "skip");
  function exportCsv() {
    if (!report) return;
    const lines = [["Programa", "Escuela", "Grupo", "Facilitador", "Participantes", "Clases", "Asistencia %", "Certificados"], ...report.rows.map(row => [row.program, row.school, row.group, row.facilitator, row.participants, row.classes, row.attendance, row.certificates])];
    const csv = lines.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); link.download = "reporte-formacion.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  return <div className="space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary-700">{campusName}</p><h1 className="font-display text-3xl font-bold">Formación</h1><p className="mt-1 text-sm text-ink/60">Programas, grupos, clases y avance de cada persona.</p></div>
      {manager && !mine && <div className="flex flex-wrap gap-2"><button className={outline} onClick={() => setView(view === "reports" ? "programs" : "reports")}>{view === "reports" ? "Ver programas" : "Reportes"}</button>{view === "reports" && <button className={primary} onClick={exportCsv} disabled={!report}>Exportar CSV</button>}<button className={primary} onClick={() => setCourseForm("new")}>Nuevo programa</button></div>}
    </header>
    {participant && (manager || facilitator) && <nav aria-label="Formación" className="flex gap-2">
      <button className={mine ? outline : primary} aria-pressed={!mine} onClick={() => setMine(false)}>Gestionar cursos</button>
      <button className={mine ? primary : outline} aria-pressed={mine} onClick={() => setMine(true)}>Mis cursos</button>
    </nav>}
    {mine ? <MyTraining token={context.token} /> : view === "reports" ? <TrainingReport report={report} /> : selected ? <EditionDetail key={selected} {...context} editionId={selected} manager={manager} onClose={() => setSelected(undefined)} /> :
      courses === undefined ? <p role="status">Cargando cursos…</p> : !courses.length ? <p className={panel}>Aún no hay cursos disponibles.</p> :
      <ul className="grid gap-3 xl:grid-cols-2">{courses.map((course) => <li key={course._id} className={panel}>
        <div><p className="text-sm text-ink/70">{course.school}{course.archived ? " · Archivado" : ""}</p><h2 className="text-lg font-bold">{course.title}</h2><p className="text-xs text-ink/60">Programa</p></div>
        {course.description && <p className="text-sm">{course.description}</p>}
        {course.prerequisiteId && <p className="text-sm">Requisito: {courses.find((other) => other._id === course.prerequisiteId)?.title || "Curso anterior de la ruta"}</p>}
        {course.editions.length > 0 && <ul className="space-y-2">{course.editions.map((edition) => <li key={edition._id}>
          <button className="font-semibold text-primary-700 underline" onClick={() => setSelected(edition._id)}>{edition.name}</button>
          <span className="ml-2 text-sm">Grupo · {edition.state === "closed" ? "Cerrado" : "Abierto"}</span>
        </li>)}</ul>}
        {manager && <div className="flex flex-wrap gap-2">
          <button className={outline} onClick={() => setCourseForm(course)}>Editar programa</button>
          {!course.archived && <button className={outline} onClick={() => setEditionCourse(course)}>Abrir grupo</button>}
        </div>}
      </li>)}</ul>}
    {courseForm && <ResponsiveSheet title={courseForm === "new" ? "Nuevo curso" : "Editar curso"} onClose={() => setCourseForm(undefined)}>
      <CourseForm {...context} course={courseForm === "new" ? undefined : courseForm} courses={courses ?? []} onDone={() => setCourseForm(undefined)} />
    </ResponsiveSheet>}
    {editionCourse && <ResponsiveSheet title="Abrir edición" onClose={() => setEditionCourse(undefined)}>
      <EditionForm {...context} courseId={editionCourse._id} onDone={(id) => { setEditionCourse(undefined); setSelected(id); }} />
    </ResponsiveSheet>}
  </div>;
}

function TrainingReport({ report }: { report?: { rows: Array<{ program: string; school: string; group: string; facilitator: string; participants: number; classes: number; attendance: number; certificates: number }>; totals: { programs: number; groups: number; participants: number; certificates: number } } }) {
  if (!report) return <p role="status" className={panel}>Cargando reporte…</p>;
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-4">{[["Programas activos", report.totals.programs], ["Grupos", report.totals.groups], ["Participantes", report.totals.participants], ["Certificados", report.totals.certificates]].map(([label, value]) => <div className="rounded-card bg-primary-50 p-4" key={label}><p className="text-sm text-primary-700">{label}</p><p className="text-3xl font-bold tabular-nums">{value}</p></div>)}</div>
    {report.rows.length === 0 ? <p className={panel}>Aún no hay grupos de formación para reportar.</p> : <div className="overflow-x-auto rounded-card border border-ink/10 bg-card"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-primary-50"><tr>{["Programa", "Grupo", "Facilitador", "Participantes", "Clases", "Asistencia", "Certificados"].map(label => <th className="p-3 font-semibold" key={label}>{label}</th>)}</tr></thead><tbody>{report.rows.map(row => <tr className="border-t border-ink/10" key={`${row.program}:${row.group}`}><td className="p-3"><strong>{row.program}</strong><br /><span className="text-xs text-ink/60">{row.school}</span></td><td className="p-3">{row.group}</td><td className="p-3">{row.facilitator}</td><td className="p-3 tabular-nums">{row.participants}</td><td className="p-3 tabular-nums">{row.classes}</td><td className="p-3 tabular-nums">{row.attendance}%</td><td className="p-3 tabular-nums">{row.certificates}</td></tr>)}</tbody></table></div>}
  </div>;
}

function CourseForm({ course, courses, onDone, ...context }: CampusContext & { course?: Doc<"trainingCourses">; courses: Doc<"trainingCourses">[]; onDone: () => void }) {
  const mutation = useMutation(api.training.saveCourse);
  const { save, error, busy } = useSave();
  return <form className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save(async () => {
      await mutation({
        ...context, courseId: course?._id, school: read(data, "school"), title: read(data, "title"),
        description: read(data, "description") || undefined, archived: data.get("archived") === "on",
        prerequisiteId: (read(data, "prerequisite") || undefined) as Id<"trainingCourses"> | undefined,
      });
      onDone();
    });
  }}>
    <label className="block text-sm font-semibold">Escuela<input className={field} name="school" required maxLength={80} defaultValue={course?.school} list="training-schools" /></label>
    <datalist id="training-schools">{[...new Set(courses.map((item) => item.school))].map((school) => <option value={school} key={school} />)}</datalist>
    <label className="block text-sm font-semibold">Nombre del curso<input className={field} name="title" required maxLength={120} defaultValue={course?.title} /></label>
    <label className="block text-sm font-semibold">Descripción<textarea className={field} name="description" maxLength={1000} defaultValue={course?.description} /></label>
    <label className="block text-sm font-semibold">Curso previo en la ruta<select className={field} name="prerequisite" defaultValue={course?.prerequisiteId ?? ""}>
      <option value="">Sin requisito</option>
      {courses.filter((item) => item._id !== course?._id).map((item) => <option value={item._id} key={item._id}>{item.school} · {item.title}</option>)}
    </select></label>
    {course && <label className="flex items-center gap-2 text-sm"><input name="archived" type="checkbox" defaultChecked={course.archived} />Archivar curso</label>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <button className={primary} disabled={busy}>Guardar curso</button>
  </form>;
}

function EditionForm({ courseId, onDone, ...context }: CampusContext & { courseId: Id<"trainingCourses">; onDone: (id: Id<"trainingEditions">) => void }) {
  const open = useMutation(api.training.openEdition);
  const { save, error, busy } = useSave();
  return <form className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save(async () => onDone(await open({ ...context, courseId, name: read(data, "name"), facilitatorEmail: read(data, "email") || undefined })));
  }}>
    <label className="block text-sm font-semibold">Nombre de la edición<input className={field} name="name" required maxLength={120} /></label>
    <label className="block text-sm font-semibold">Correo del facilitador<input className={field} name="email" type="email" placeholder="Déjalo vacío para asignarte" /></label>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <button className={primary} disabled={busy}>Abrir edición</button>
  </form>;
}

function EditionDetail({ editionId, manager, onClose, ...context }: CampusContext & { editionId: Id<"trainingEditions">; manager: boolean; onClose: () => void }) {
  const args = { ...context, editionId };
  const detail = useQuery(api.training.edition, args);
  const enroll = useMutation(api.training.enroll);
  const close = useMutation(api.training.close);
  const link = useMutation(api.training.linkParticipant);
  const [search, setSearch] = useState("");
  const [lessonForm, setLessonForm] = useState(false);
  const [enrollmentId, setEnrollmentId] = useState<Id<"trainingEnrollments">>();
  const { save, error, busy } = useSave();
  const found = useQuery(api.training.searchParticipants, search.trim().length >= 2 ? { ...args, search } : "skip");
  const [linkSaved, setLinkSaved] = useState(false);
  if (!detail) return <p role="status">Cargando edición…</p>;
  const { edition, course, facilitator, lessons, participants } = detail;
  const selected = participants.find((participant) => participant._id === enrollmentId);
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="text-xl font-bold">{course.title} · {edition.name}</h2><p className="text-sm">Facilitador: {facilitator || "Cuenta desactivada"} · {edition.state === "open" ? "Abierta" : "Cerrada"}</p></div>
      <button className={outline} onClick={onClose}>Volver a cursos</button>
    </div>
    <section className="space-y-2 border-t border-ink/10 pt-3">
      <div className="flex justify-between gap-2"><h3 className="font-bold">Clases</h3>
        {edition.state === "open" && <button className={outline} onClick={() => setLessonForm(true)}>Programar clase</button>}</div>
      {lessons.length ? <ul className="space-y-1 text-sm">{lessons.map((lesson) => <li key={lesson._id}>{lesson.date} · {lesson.title}{lesson.evaluation ? " · Con evaluación" : ""}</li>)}</ul> : <p className="text-sm">Aún no hay clases.</p>}
    </section>
    <section className="space-y-2 border-t border-ink/10 pt-3">
      <h3 className="font-bold">Participantes</h3>
      {edition.state === "open" && <form className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const personId = read(new FormData(form), "person") as Id<"people">;
        void save(async () => { setEnrollmentId(await enroll({ ...args, personId })); setSearch(""); });
      }}>
        <label className="text-sm font-semibold">Buscar persona<input className={field} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} /></label>
        <label className="text-sm font-semibold">Ficha<select className={field} name="person" key={search} defaultValue="" required><option value="" disabled>Seleccionar ficha</option>
          {(found ?? []).map((person) => <option value={person._id} key={person._id}>{person.firstName} {person.lastName}</option>)}</select></label>
        <button className={primary} disabled={busy}>Inscribir</button>
      </form>}
      <label className="block text-sm font-semibold">Consultar avance<select className={field} value={enrollmentId ?? ""} onChange={(event) => {
        setEnrollmentId((event.target.value || undefined) as Id<"trainingEnrollments"> | undefined); setLinkSaved(false);
      }}>
        <option value="">Selecciona un participante</option>
        {participants.map((participant) => <option key={participant._id} value={participant._id}>{participant.name}{participant.certificateCode ? " · Certificado emitido" : ""}</option>)}
      </select></label>
      {detail.truncated && <p className="text-sm">Se muestran las primeras 100 inscripciones.</p>}
      {selected && <>
        <EnrollmentDetail key={selected._id} {...args} enrollmentId={selected._id} lessons={lessons} open={edition.state === "open"} />
        {manager && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          const email = read(new FormData(event.currentTarget), "email") || undefined;
          void save(async () => { await link({ ...context, personId: selected.personId, email }); setLinkSaved(true); });
        }}>
          <label className="min-w-52 flex-1 text-sm font-semibold">Vincular cuenta del participante por correo<input className={field} name="email" type="email" placeholder="Vacío para desvincular" /></label>
          <button className={outline} disabled={busy}>Guardar vínculo</button>{linkSaved && <p role="status" className="text-sm">Vínculo actualizado.</p>}
        </form>}
      </>}
    </section>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    {edition.state === "open" && <button className={outline} disabled={busy} onClick={() => {
      if (window.confirm("¿Cerrar la edición? Se bloquearán las inscripciones, entregas y calificaciones.")) void save(() => close(args));
    }}>Cerrar edición</button>}
    {lessonForm && <ResponsiveSheet title="Programar clase" onClose={() => setLessonForm(false)}>
      <LessonForm {...args} onDone={() => setLessonForm(false)} />
    </ResponsiveSheet>}
  </section>;
}

function LessonForm({ editionId, onDone, ...context }: CampusContext & { editionId: Id<"trainingEditions">; onDone: () => void }) {
  const add = useMutation(api.training.addLesson);
  const { save, error, busy } = useSave();
  return <form className="space-y-3" onSubmit={(event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const score = read(data, "passingScore");
    void save(async () => {
      await add({ ...context, editionId, title: read(data, "title"), date: read(data, "date"), startTime: read(data, "start"), endTime: read(data, "end"),
        videoUrl: read(data, "video") || undefined, materialUrl: read(data, "material") || undefined,
        evaluation: read(data, "evaluation") || undefined, passingScore: score ? Number(score) : undefined });
      onDone();
    });
  }}>
    <label className="block text-sm font-semibold">Título<input className={field} name="title" required maxLength={120} /></label>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="text-sm font-semibold">Fecha<input className={field} name="date" type="date" required /></label>
      <label className="text-sm font-semibold">Hora de inicio<input className={field} name="start" type="time" required /></label>
      <label className="text-sm font-semibold">Hora de fin<input className={field} name="end" type="time" required /></label>
    </div>
    <label className="block text-sm font-semibold">Enlace del video<input className={field} name="video" type="url" maxLength={500} /></label>
    <label className="block text-sm font-semibold">Enlace del material<input className={field} name="material" type="url" maxLength={500} /></label>
    <label className="block text-sm font-semibold">Consigna de evaluación<textarea className={field} name="evaluation" maxLength={2000} /></label>
    <label className="block text-sm font-semibold">Nota mínima si hay evaluación<input className={field} name="passingScore" type="number" min={1} max={100} placeholder="70" /></label>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    <button className={primary} disabled={busy}>Guardar clase</button>
  </form>;
}

function EnrollmentDetail({ lessons, open, ...args }: CampusContext & { editionId: Id<"trainingEditions">; enrollmentId: Id<"trainingEnrollments">; lessons: Doc<"trainingLessons">[]; open: boolean }) {
  const result = useQuery(api.training.results, args);
  const mark = useMutation(api.training.mark);
  const issue = useMutation(api.training.issueCertificate);
  const { save, error, busy } = useSave();
  if (!result) return <p role="status">Cargando avance…</p>;
  return <div className="space-y-3 rounded-lg border border-ink/10 p-3">
    <ul className="space-y-3">{lessons.map((lesson) => {
      const row = result.progress.find((entry) => entry.lessonId === lesson._id);
      return <li key={lesson._id} className="space-y-1">
        <p className="font-semibold">{lesson.title}</p>
        {row?.answer && <p className="whitespace-pre-wrap break-words text-sm">Respuesta: {row.answer}</p>}
        {open ? <form className="flex flex-wrap items-end gap-2" key={row?.reportedAt ?? ""} onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const score = read(data, "score");
          void save(() => mark({ ...args, lessonId: lesson._id, attendance: read(data, "attendance") as keyof typeof statuses, score: score ? Number(score) : undefined }));
        }}>
          <label className="text-sm font-semibold">Asistencia<select className={field} name="attendance" defaultValue={row?.attendance ?? "present"}>
            {Object.entries(statuses).map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></label>
          {lesson.evaluation && <label className="text-sm font-semibold">Nota<input className={field} name="score" type="number" min={0} max={100} defaultValue={row?.score} /></label>}
          <button className={outline} disabled={busy}>Guardar avance</button>
        </form> : <p className="text-sm">{row?.attendance ? statuses[row.attendance] : "Pendiente"}{row?.score !== undefined ? ` · ${row.score}/100` : ""}</p>}
      </li>;
    })}</ul>
    {result.enrollment.certificateCode ? <p className="break-all text-sm">Certificado emitido · {result.enrollment.certificateCode}</p> :
      !open && <button className={primary} disabled={busy} onClick={() => void save(() => issue(args))}>Emitir certificado</button>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
  </div>;
}

export function MyTraining({ token }: { token: string }) {
  const courses = useQuery(api.training.myCourses, { token });
  const submit = useMutation(api.training.submitAnswer);
  const { save, error, busy } = useSave();
  if (courses === undefined) return <p role="status">Cargando mis cursos…</p>;
  return <div className="space-y-4">
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    {courses.length === 0 && <p className={panel}>No hay cursos asociados a tu cuenta.</p>}
    {courses.map((course) => <section key={course.enrollment._id} className={panel}>
      <p className="text-sm text-ink/70">{course.school} · {course.edition}</p><h2 className="text-xl font-bold">{course.title}</h2>
      <p className="text-sm">{course.lessons.filter((lesson) => course.progress.some((row) => row.lessonId === lesson._id && row.attendance === "present")).length} de {course.lessons.length} clases asistidas</p>
      {course.enrollment.certificateCode && <Certificate title={course.title} name={course.participant} code={course.enrollment.certificateCode} date={course.enrollment.completedAt?.slice(0, 10)} />}
      <ul className="space-y-3">{course.lessons.filter((lesson) => !lesson.canceled).map((lesson) => {
        const row = course.progress.find((entry) => entry.lessonId === lesson._id);
        return <li key={lesson._id} className="space-y-2 border-t border-ink/10 pt-3">
          <h3 className="font-semibold">{lesson.date} · {lesson.title}</h3>
          <p className="text-sm">{row?.attendance ? statuses[row.attendance] : "Asistencia pendiente"}{row?.score !== undefined ? ` · Nota ${row.score}/100` : ""}</p>
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            {lesson.videoUrl && <a className="underline" href={lesson.videoUrl} target="_blank" rel="noreferrer">Ver video de {lesson.title}</a>}
            {lesson.materialUrl && <a className="underline" href={lesson.materialUrl} target="_blank" rel="noreferrer">Abrir material de {lesson.title}</a>}
          </div>
          {lesson.evaluation && <p className="whitespace-pre-wrap break-words text-sm">{lesson.evaluation}</p>}
          {lesson.evaluation && !course.closed && row?.score === undefined && <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            const answer = read(new FormData(event.currentTarget), "answer");
            void save(() => submit({ token, enrollmentId: course.enrollment._id, lessonId: lesson._id, answer }));
          }}>
            <label className="block text-sm font-semibold">Tu respuesta para {lesson.title}<textarea className={field} name="answer" required maxLength={4000} defaultValue={row?.answer} /></label>
            <button className={outline} disabled={busy}>{row?.answer ? "Actualizar respuesta" : "Enviar evaluación"}</button>
          </form>}
        </li>;
      })}</ul>
    </section>)}
  </div>;
}

function Certificate({ title, name, code, date }: { title: string; name: string; code: string; date?: string }) {
  const [blocked, setBlocked] = useState(false);
  function printCertificate() {
    const printable = window.open("", "_blank");
    if (!printable) { setBlocked(true); return; }
    setBlocked(false);
    printable.opener = null;
    const doc = printable.document;
    doc.documentElement.lang = "es";
    doc.title = "Certificado de formación · Congregación Cristo Vive";
    const style = doc.createElement("style");
    style.textContent = "@page{size:A4 landscape;margin:18mm}body{font:18px system-ui,sans-serif;color:#21194d;margin:0}main{border:3px solid #5840bf;padding:48px;text-align:center}h1{font-size:38px}h2{font-size:30px}small{font-size:12px;overflow-wrap:anywhere}";
    doc.head.append(style);
    const page = doc.createElement("main");
    for (const [tag, value] of [["p", "Congregación Cristo Vive"], ["h1", "Certificado de formación"], ["h2", name], ["p", `Completó el curso ${title}`], ["p", date || ""], ["small", `Código de emisión: ${code}`]]) {
      const node = doc.createElement(tag);
      node.textContent = value;
      page.append(node);
    }
    doc.body.append(page);
    printable.focus();
    printable.print();
  }
  return <details className="space-y-2 rounded-lg border border-primary-200 p-3">
    <summary className="cursor-pointer font-semibold">Certificado emitido</summary>
    <p className="text-sm">{name} · {title} · {date}</p><p className="break-all text-xs">{code}</p>
    <button className={outline} onClick={printCertificate}>Imprimir o guardar PDF</button>
    {blocked && <p role="alert" className="text-sm">Habilita las ventanas emergentes para abrir el certificado.</p>}
  </details>;
}
