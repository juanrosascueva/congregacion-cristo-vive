export type McpToolKind = "query" | "mutation" | "action";

// ponytail: static allowlist keeps dispatch small; un-tokened routes are admin-gated, and new public routes need an explicit entry here.
const entries: Array<[string, McpToolKind]> = [
  ["ai.analyzeJournalEntry", "action"], ["ai.getAllAnalyses", "query"], ["ai.reviewAnalysis", "mutation"],
  ["ai.getAnalysisByEntry", "query"], ["ai.getAnalysisByTeen", "query"], ["ai.getCrisisAnalyses", "query"],
  ["ai.generateWeeklySummary", "action"], ["ai.generateTeenSummary", "action"], ["ai.predictDropout", "action"],
  ["ai.getDropoutPrediction", "query"], ["ai.getAllDropoutPredictions", "query"], ["ai.getTeenSummary", "query"],
  ["ai.chatWithAI", "action"], ["ai.generateActivityRecommendations", "action"],
  ["ai.generatePersonalizedMessage", "action"], ["ai.structureTranscription", "action"],
  ["ai.storeWeeklySummary", "mutation"], ["ai.getLatestWeeklySummary", "query"], ["ai.storeActivityRecommendations", "mutation"],
  ["ai.updateRecommendationStatus", "mutation"], ["ai.getActivityRecommendations", "query"],
  ["analytics.getLevel2Summary", "query"],
  ["attendance.list", "query"], ["attendance.listSessions", "query"], ["attendance.createSession", "mutation"],
  ["attendance.completeSession", "mutation"], ["attendance.getSessionSummary", "query"],
  ["attendance.retentionSummary", "query"], ["attendance.mark", "mutation"],
  ["attendance.qrCheckIn", "mutation"],
  ["attendance.getNeedsContact", "query"], ["attendance.getByDate", "query"], ["attendance.getByTeen", "query"],
  ["attendance.deleteDate", "mutation"], ["attendance.updateDate", "mutation"],
  ["auditLog.log", "mutation"], ["auditLog.recordExport", "mutation"], ["auditLog.recordJournalView", "mutation"], ["auditLog.list", "query"],
  ["campus.list", "query"], ["campus.get", "query"], ["campus.create", "mutation"],
  ["campus.update", "mutation"], ["campus.remove", "mutation"],
  ["contactLogs.listByTeen", "query"], ["contactLogs.getContactContext", "query"], ["contactLogs.create", "mutation"],
  ["contacts.listByWeek", "query"], ["contacts.getCounts", "query"], ["contacts.upsert", "mutation"],
  ["contacts.markContacted", "mutation"], ["contacts.markSkipped", "mutation"], ["contacts.resetToPending", "mutation"], ["contacts.autoPopulate", "mutation"],
  ["chat.createSession", "mutation"], ["chat.addMessage", "mutation"], ["chat.getMessages", "query"], ["chat.getLatestSession", "query"],
  ["crisis.updateStatus", "mutation"], ["crisis.reviewAlert", "mutation"], ["crisis.markAttended", "mutation"],
  ["crisis.getUnattendedAlerts", "query"], ["crisis.getAllAlerts", "query"], ["crisis.getAlertsByTeen", "query"],
  ["crisis.listActions", "query"],
  ["customRoles.list", "query"], ["customRoles.create", "mutation"], ["customRoles.update", "mutation"], ["customRoles.remove", "mutation"],
  ["dashboard.getRoleSummary", "query"], ["followUp.getQueue", "query"],
  ["group.list", "query"], ["group.get", "query"], ["group.create", "mutation"], ["group.update", "mutation"], ["group.remove", "mutation"],
  ["guardians.listByTeen", "query"], ["images.generateUploadUrl", "mutation"], ["images.generateCloudinarySignature", "mutation"],
  ["integration.listByTeen", "query"], ["integration.complete", "mutation"],
  ["journal.list", "query"], ["journal.create", "mutation"], ["journal.remove", "mutation"],
  ["journal.listAll", "query"], ["journal.listFollowUps", "query"],
  ["ministry.list", "query"], ["ministry.get", "query"], ["ministry.create", "mutation"], ["ministry.update", "mutation"], ["ministry.remove", "mutation"],
  ["pastoralCases.listByTeen", "query"], ["pastoralCases.listActions", "query"], ["pastoralCases.create", "mutation"],
  ["pastoralCases.addAction", "mutation"], ["pastoralCases.updateStatus", "mutation"], ["pastoralCases.reassign", "mutation"],
  ["pastoralPlans.getByTeen", "query"], ["pastoralPlans.upsertActive", "mutation"], ["pastoralPlans.complete", "mutation"], ["pastoralPlans.listByPriority", "query"],
  ["pastoralTasks.listAssignableUsers", "query"], ["pastoralTasks.listByTeen", "query"], ["pastoralTasks.listOpenForDashboard", "query"],
  ["pastoralTasks.create", "mutation"], ["pastoralTasks.updateStatus", "mutation"], ["pastoralTasks.reassign", "mutation"], ["pastoralTasks.remove", "mutation"],
  ["migration.assignLegacyTeens", "mutation"], ["people.getByTeen", "query"],
  ["ppp.calculateAllPpp", "action"], ["ppp.getPppRanking", "query"], ["ppp.getTeenPpp", "query"],
  ["teens.list", "query"], ["teens.get", "query"], ["teens.create", "mutation"], ["teens.update", "mutation"], ["teens.remove", "mutation"],
  ["teens.bulkAssignLeader", "mutation"], ["teens.listLeaderAssignments", "query"], ["teens.detectDuplicates", "query"],
  ["teens.removeAll", "mutation"], ["teens.migrateNotasToJournal", "mutation"], ["teens.migrateTeenProfiles", "mutation"],
  ["teens.migrateFamilyRecords", "mutation"], ["teens.migratePeopleEnrollments", "mutation"],
  ["teens.createPublicRegistrationLink", "mutation"],
  ["transitions.listByTeen", "query"], ["transitions.create", "mutation"], ["transitions.complete", "mutation"], ["transitions.cancel", "mutation"],
  ["users.listUsers", "query"], ["users.updateUser", "mutation"], ["users.updateSessionDevice", "mutation"], ["users.updateMe", "mutation"], ["users.deleteUser", "mutation"],
  ["userScopes.list", "query"], ["userScopes.create", "mutation"], ["userScopes.remove", "mutation"],
  ["userScopes.myScopes", "query"], ["userScopes.assignMe", "mutation"],
];

const adminOnlyEntries: Array<[string, McpToolKind]> = [
  ["ai.getAnalysisByEntry", "query"], ["ai.getAnalysisByTeen", "query"], ["ai.getCrisisAnalyses", "query"],
  ["ai.generateWeeklySummary", "action"], ["ai.generateTeenSummary", "action"], ["ai.predictDropout", "action"],
  ["ai.getDropoutPrediction", "query"], ["ai.getAllDropoutPredictions", "query"], ["ai.getTeenSummary", "query"],
  ["ai.generatePersonalizedMessage", "action"], ["ai.structureTranscription", "action"],
  ["ai.storeWeeklySummary", "mutation"], ["ai.getLatestWeeklySummary", "query"], ["ai.storeActivityRecommendations", "mutation"],
  ["ai.updateRecommendationStatus", "mutation"], ["ai.getActivityRecommendations", "query"],
  ["contacts.listByWeek", "query"], ["contacts.getCounts", "query"], ["contacts.upsert", "mutation"],
  ["contacts.markContacted", "mutation"], ["contacts.markSkipped", "mutation"], ["contacts.resetToPending", "mutation"], ["contacts.autoPopulate", "mutation"],
  ["chat.createSession", "mutation"], ["chat.addMessage", "mutation"], ["chat.getMessages", "query"], ["chat.getLatestSession", "query"],
  ["attendance.getByDate", "query"], ["attendance.getByTeen", "query"], ["auditLog.log", "mutation"],
  ["migration.assignLegacyTeens", "mutation"],
  ["ppp.calculateAllPpp", "action"], ["ppp.getPppRanking", "query"], ["ppp.getTeenPpp", "query"],
  ["teens.get", "query"], ["teens.detectDuplicates", "query"], ["teens.migrateNotasToJournal", "mutation"], ["teens.migrateTeenProfiles", "mutation"],
  ["teens.migrateFamilyRecords", "mutation"], ["teens.migratePeopleEnrollments", "mutation"],
];
const adminOnly = new Set(adminOnlyEntries.map(([path]) => path));
const tokenAware = new Set([
  "ai.analyzeJournalEntry", "ai.getAllAnalyses", "ai.generateTeenSummary", "ai.reviewAnalysis", "ai.predictDropout", "ai.chatWithAI", "ai.generateActivityRecommendations",
  "analytics.getLevel2Summary", "attendance.list", "attendance.listSessions", "attendance.createSession", "attendance.completeSession", "attendance.getSessionSummary",
  "attendance.retentionSummary", "attendance.qrCheckIn", "attendance.mark", "attendance.getNeedsContact", "attendance.deleteDate", "attendance.updateDate",
  "auditLog.log", "auditLog.recordExport", "auditLog.recordJournalView", "auditLog.list", "campus.list", "campus.get", "campus.create", "campus.update", "campus.remove",
  "contactLogs.listByTeen", "contactLogs.getContactContext", "contactLogs.create", "crisis.updateStatus", "crisis.reviewAlert", "crisis.markAttended",
  "crisis.getUnattendedAlerts", "crisis.getAllAlerts", "crisis.getAlertsByTeen", "crisis.listActions", "customRoles.list", "customRoles.create", "customRoles.update",
  "customRoles.remove", "dashboard.getRoleSummary", "followUp.getQueue", "group.list", "group.get", "group.create", "group.update", "group.remove",
  "guardians.listByTeen", "images.generateUploadUrl", "images.generateCloudinarySignature", "integration.listByTeen", "integration.complete", "journal.list", "journal.create",
  "journal.remove", "journal.listAll", "journal.listFollowUps", "ministry.list", "ministry.get", "ministry.create", "ministry.update", "ministry.remove",
  "pastoralCases.listByTeen", "pastoralCases.listActions", "pastoralCases.create", "pastoralCases.addAction", "pastoralCases.updateStatus", "pastoralCases.reassign",
  "pastoralPlans.getByTeen", "pastoralPlans.upsertActive", "pastoralPlans.complete", "pastoralPlans.listByPriority", "pastoralTasks.listAssignableUsers", "pastoralTasks.listByTeen",
  "pastoralTasks.listOpenForDashboard", "pastoralTasks.create", "pastoralTasks.updateStatus", "pastoralTasks.reassign", "pastoralTasks.remove", "people.getByTeen", "teens.list", "teens.create",
  "teens.update", "teens.bulkAssignLeader", "teens.listLeaderAssignments", "teens.createPublicRegistrationLink", "teens.remove", "teens.removeAll", "transitions.listByTeen",
  "transitions.create", "transitions.complete", "transitions.cancel", "users.listUsers", "users.updateUser", "users.updateSessionDevice", "users.updateMe", "users.deleteUser", "userScopes.list",
  "userScopes.create", "userScopes.remove", "userScopes.myScopes", "userScopes.assignMe",
]);

const stringField = { type: "string" };
const optionalStringFields = (names: string[]) => Object.fromEntries(names.map(name => [name, stringField]));
const objectSchema = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: true,
});
const schemas: Record<string, object> = {
  "teens.list": objectSchema({ includeArchived: { type: "boolean" } }),
  "teens.get": objectSchema({ id: stringField }, ["id"]),
  "teens.create": objectSchema({
    nombre: stringField, apellido: stringField, nacimiento: stringField, telefono: stringField, telefonoPadre: stringField,
    gustos: stringField, notas: stringField, foto: stringField,
    ...optionalStringFields(["sexo", "telefonoSecundario", "nombreEncargado", "parentescoEncargado", "contactoEmergenciaNombre", "contactoEmergenciaTelefono", "observacionInicial", "fechaIngreso", "estado", "fuenteIngreso", "primeraVisita", "nivelIntegracion", "invitadoPor", "edadAproximada", "motivoInactividad", "colegio", "gradoEscolar", "barrio", "viveCon", "decisionEspiritual", "campusId", "ministryId", "groupId"]),
    permiteMensajes: { type: "boolean" }, fichaCompleta: { type: "boolean" }, requiereSeguimientoEspecial: { type: "boolean" },
    consentimientoDatos: { type: "boolean" }, consentimientoFoto: { type: "boolean" }, confirmDuplicate: { type: "boolean" },
  }, ["nombre", "apellido", "nacimiento", "telefono", "telefonoPadre", "gustos", "notas", "foto"]),
  "teens.update": objectSchema({ id: stringField, ...optionalStringFields(["nombre", "apellido", "nacimiento", "telefono", "telefonoPadre", "gustos", "notas", "foto", "estado", "campusId", "ministryId", "groupId"]) }, ["id"]),
  "teens.remove": objectSchema({ id: stringField, reason: stringField }, ["id"]),
  "attendance.list": objectSchema({ date: stringField, campusId: stringField, ministryId: stringField, groupId: stringField }),
  "attendance.createSession": objectSchema({ date: stringField, type: { type: "string", enum: ["culto_adolescentes", "celula", "discipulado", "ensayo", "evento_especial", "campamento"] }, campusId: stringField, ministryId: stringField, groupId: stringField, title: stringField, objective: stringField, expectedAttendance: { type: "number" } }, ["date", "type"]),
  "attendance.mark": objectSchema({ sessionId: stringField, date: stringField, teenId: stringField, status: { type: "string", enum: ["present", "absent", "excused"] }, excuseReason: stringField, absenceComment: stringField }, ["date", "teenId", "status"]),
  "journal.list": objectSchema({ teenId: stringField }, ["teenId"]),
  "journal.create": objectSchema({ teenId: stringField, entryDate: stringField, content: stringField, category: { type: "string", enum: ["call", "visit", "chat", "counseling", "prayer", "other"] }, leaderName: stringField, followUp: { type: "boolean" }, isConfidential: { type: "boolean" } }, ["teenId", "entryDate", "content", "category", "leaderName", "followUp"]),
  "journal.remove": objectSchema({ id: stringField }, ["id"]),
  "pastoralTasks.create": objectSchema({ teenId: stringField, source: { type: "string", enum: ["manual", "plan", "crisis", "ai"] }, title: stringField, description: stringField, assignedToUserId: stringField, dueDate: stringField, priority: { type: "string", enum: ["low", "medium", "high", "critical"] } }, ["teenId", "source", "title", "priority"]),
  "pastoralTasks.updateStatus": objectSchema({ taskId: stringField, status: { type: "string", enum: ["pending", "in_progress", "done", "rescheduled", "canceled", "escalated"] } }, ["taskId", "status"]),
  "pastoralCases.create": objectSchema({ teenId: stringField, title: stringField, priority: { type: "string", enum: ["low", "medium", "high", "critical"] }, assignedToUserId: stringField, supervisorUserId: stringField, reviewDueDate: stringField }, ["teenId", "title", "priority"]),
};

export const MCP_TOOLS = entries.map(([path, kind]) => {
  const [module, operation] = path.split(".");
  const adminGate = adminOnly.has(path);
  return {
    path,
    kind,
    adminOnly: adminGate,
    acceptsToken: tokenAware.has(path),
    name: `faro__${module}__${operation}`,
    description: `${kind === "query" ? "Consulta" : kind === "action" ? "Ejecuta" : "Modifica"} ${module}.${operation} en FARO. Los parámetros usan los campos de FARO; el token se agrega de forma privada. ${adminGate ? "Solo disponible para cuentas administradoras, pastorales o directoras." : "Se aplican el rol y alcance de la cuenta conectada."}`,
    inputSchema: schemas[path] ?? objectSchema({}),
    annotations: {
      readOnlyHint: kind === "query",
      destructiveHint: kind === "mutation" && /(?:remove|delete|complete|updateStatus)/i.test(operation),
      idempotentHint: kind === "query",
      openWorldHint: kind === "action",
    },
  };
});

export const MCP_TOOL_BY_NAME = new Map<string, (typeof MCP_TOOLS)[number]>(MCP_TOOLS.map(tool => [tool.name, tool]));
