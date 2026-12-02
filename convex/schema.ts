import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    name: v.string(),
    role: v.string(),
    hashedPassword: v.string(),
    salt: v.string(),
    isActive: v.boolean(),
    permissions: v.optional(v.array(v.string())),
    avatar: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    phone: v.optional(v.string()),
    birthDate: v.optional(v.string()),
    pastoralCapacity: v.optional(v.number()),
    createdAt: v.string(),
  })
    .index("by_email", ["email"]),

  sessions: defineTable({
    userId: v.id("users"),
    token: v.string(),
    expiresAt: v.string(),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"]),

  passwordResetTokens: defineTable({
    userId: v.id("users"),
    email: v.string(),
    tokenHash: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_tokenHash", ["tokenHash"]),

  organizations: defineTable({
    slug: v.string(),
    name: v.string(),
    pilotCampusId: v.optional(v.id("campus")),
    createdAt: v.string(),
  }).index("by_slug", ["slug"]),

  campus: defineTable({
    organizationId: v.optional(v.id("organizations")),
    name: v.string(),
    address: v.optional(v.string()),
    createdAt: v.string(),
  }),

  ministry: defineTable({
    campusId: v.id("campus"),
    name: v.string(),
    createdAt: v.string(),
  })
    .index("by_campusId", ["campusId"]),

  group: defineTable({
    ministryId: v.id("ministry"),
    name: v.string(),
    leaderId: v.optional(v.id("users")),
    createdAt: v.string(),
  })
    .index("by_ministryId", ["ministryId"])
    .index("by_leaderId", ["leaderId"]),

  userScopes: defineTable({
    userId: v.id("users"),
    role: v.string(),
    campusId: v.optional(v.id("campus")),
    ministryId: v.optional(v.id("ministry")),
    groupId: v.optional(v.id("group")),
    assignedBy: v.optional(v.id("users")),
    createdAt: v.string(),
  })
    .index("by_userId", ["userId"])
    .index("by_campusId", ["campusId"])
    .index("by_ministryId", ["ministryId"])
    .index("by_groupId", ["groupId"]),

  customRoles: defineTable({
    name: v.string(),
    permissions: v.array(v.string()),
    createdAt: v.string(),
  })
    .index("by_name", ["name"]),

  teens: defineTable({
    personId: v.optional(v.id("people")),
    nombre: v.string(),
    apellido: v.string(),
    nacimiento: v.string(),
    sexo: v.optional(
      v.union(
        v.literal("masculino"),
        v.literal("femenino"),
        v.literal("otro"),
        v.literal("prefiero_no_decir")
      )
    ),
    telefono: v.string(),
    telefonoPadre: v.string(),
    telefonoSecundario: v.optional(v.string()),
    nombreEncargado: v.optional(v.string()),
    parentescoEncargado: v.optional(v.string()),
    contactoEmergenciaNombre: v.optional(v.string()),
    contactoEmergenciaTelefono: v.optional(v.string()),
    permiteMensajes: v.optional(v.boolean()),
    gustos: v.string(),
    notas: v.string(),
    observacionInicial: v.optional(v.string()),
    foto: v.string(),
    fotoStorageId: v.optional(v.id("_storage")),
    fechaIngreso: v.optional(v.string()),
    estado: v.optional(
      v.union(
        v.literal("activo"),
        v.literal("visitante"),
        v.literal("nuevo"),
        v.literal("seguimiento"),
        v.literal("inactivo"),
        v.literal("trasladado"),
        v.literal("archivado"),
        v.literal("eliminado"),
        v.literal("egresado")
      )
    ),
    fuenteIngreso: v.optional(
      v.union(
        v.literal("amigo"),
        v.literal("familiar"),
        v.literal("campaña"),
        v.literal("culto"),
        v.literal("escuela_biblica"),
        v.literal("otro")
      )
    ),
    primeraVisita: v.optional(v.string()),
    liderPrincipalId: v.optional(v.id("users")),
    nivelIntegracion: v.optional(
      v.union(
        v.literal("nuevo"),
        v.literal("en_proceso"),
        v.literal("integrado"),
        v.literal("necesita_acompañamiento")
      )
    ),
    invitadoPor: v.optional(v.string()),
    edadAproximada: v.optional(v.string()),
    registroRapido: v.optional(v.boolean()),
    fichaCompleta: v.optional(v.boolean()),
    completedBy: v.optional(v.union(v.literal("teen"), v.literal("guardian"), v.literal("leader"))),
    motivoInactividad: v.optional(v.string()),
    colegio: v.optional(v.string()),
    gradoEscolar: v.optional(v.string()),
    barrio: v.optional(v.string()),
    viveCon: v.optional(v.string()),
    decisionEspiritual: v.optional(
      v.union(
        v.literal("nuevo"),
        v.literal("conociendo"),
        v.literal("afirmando_fe"),
        v.literal("bautizado"),
        v.literal("sirviendo")
      )
    ),
    requiereSeguimientoEspecial: v.optional(v.boolean()),
    consentimientoDatos: v.optional(v.boolean()),
    consentimientoFoto: v.optional(v.boolean()),
    fechaConsentimiento: v.optional(v.string()),
    campusId: v.optional(v.id("campus")),
    ministryId: v.optional(v.id("ministry")),
    groupId: v.optional(v.id("group")),
    archivedAt: v.optional(v.string()),
    archivedBy: v.optional(v.id("users")),
    deletedAt: v.optional(v.string()),
    deletedBy: v.optional(v.id("users")),
    deleteReason: v.optional(v.string()),
  })
    .index("by_campusId", ["campusId"])
    .index("by_ministryId", ["ministryId"])
    .index("by_groupId", ["groupId"])
    .index("by_estado", ["estado"])
    .index("by_fechaIngreso", ["fechaIngreso"]),

  people: defineTable({
    organizationId: v.optional(v.id("organizations")),
    campusId: v.optional(v.id("campus")),
    directoryName: v.optional(v.string()),
    email: v.optional(v.string()),
    portalUserId: v.optional(v.id("users")),
    firstVisit: v.optional(v.string()),
    integrationStage: v.optional(v.union(v.literal("visit"), v.literal("contacted"), v.literal("connected"), v.literal("member"))),
    responsibleUserId: v.optional(v.id("users")),
    serviceRoles: v.optional(v.array(v.object({ team: v.string(), duty: v.string() }))),
    nextAction: v.optional(v.string()),
    nextActionDate: v.optional(v.string()),
    firstName: v.string(),
    lastName: v.string(),
    birthDate: v.optional(v.string()),
    gender: v.optional(v.union(v.literal("masculino"), v.literal("femenino"), v.literal("otro"), v.literal("prefiero_no_decir"))),
    primaryPhone: v.optional(v.string()),
    secondaryPhone: v.optional(v.string()),
    photoStorageId: v.optional(v.id("_storage")),
    status: v.union(v.literal("active"), v.literal("archived")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_name", ["firstName", "lastName"])
    .index("by_status", ["status"])
    .index("by_directory", ["organizationId", "campusId", "status"])
    .index("by_directory_name", ["organizationId", "campusId", "directoryName"])
    .index("by_portal_user", ["portalUserId"])
    .searchIndex("search_directory", { searchField: "directoryName", filterFields: ["organizationId", "campusId", "status"] }),

  familyRelationships: defineTable({
    personId: v.id("people"),
    relativeId: v.id("people"),
    relationship: v.union(v.literal("partner"), v.literal("parent"), v.literal("child"), v.literal("sibling"), v.literal("guardian"), v.literal("dependent"), v.literal("other")),
    createdAt: v.string(),
  }).index("by_person", ["personId"]).index("by_pair", ["personId", "relativeId"]),

  personConsents: defineTable({
    personId: v.id("people"),
    purpose: v.union(v.literal("contact"), v.literal("email"), v.literal("whatsapp"), v.literal("photo")),
    granted: v.boolean(),
    policyVersion: v.string(),
    recordedBy: v.optional(v.id("users")),
    recordedAt: v.string(),
  }).index("by_person", ["personId"]),

  visitorLinks: defineTable({
    organizationId: v.id("organizations"),
    campusId: v.id("campus"),
    secretHash: v.string(),
    expiresAt: v.number(),
    enabled: v.boolean(),
    submissions: v.number(),
  }).index("by_hash", ["secretHash"]).index("by_campus", ["campusId"]),

  visitorIntake: defineTable({
    organizationId: v.id("organizations"),
    campusId: v.id("campus"),
    linkId: v.id("visitorLinks"),
    requestId: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    phone: v.string(),
    policyVersion: v.string(),
    status: v.union(v.literal("pending"), v.literal("accepted"), v.literal("discarded")),
    personId: v.optional(v.id("people")),
    submittedAt: v.string(),
    expiresAt: v.number(),
  }).index("by_campus_status", ["campusId", "status"])
    .index("by_link_request", ["linkId", "requestId"]),

  churchActivities: defineTable({
    servicePlan: v.optional(v.string()),
    childrenService: v.optional(v.boolean()),
    childrenMaterials: v.optional(v.string()),
    organizationId: v.id("organizations"),
    campusId: v.id("campus"),
    groupId: v.optional(v.id("group")),
    trainingLessonId: v.optional(v.id("trainingLessons")),
    date: v.string(),
    startTime: v.string(),
    endTime: v.string(),
    title: v.string(),
    type: v.union(v.literal("service"), v.literal("cell"), v.literal("class"), v.literal("rehearsal"), v.literal("event")),
    place: v.optional(v.string()),
    seriesKey: v.string(),
    status: v.union(v.literal("planned"), v.literal("canceled")),
    createdBy: v.id("users"),
    createdAt: v.string(),
  }).index("by_campus_date", ["organizationId", "campusId", "date"])
    .index("by_series", ["organizationId", "campusId", "seriesKey"])
    .index("by_group", ["groupId"]),

  churchAccounts: defineTable({
    organizationId: v.id("organizations"), campusId: v.id("campus"), name: v.string(), institution: v.optional(v.string()),
    type: v.union(v.literal("cash"), v.literal("bank")), currency: v.string(), openingBalanceCents: v.number(), active: v.boolean(), createdBy: v.id("users"), createdAt: v.string(),
  }).index("by_campus", ["organizationId", "campusId"]),
  churchLedger: defineTable({
    accountId: v.optional(v.id("churchAccounts")), transferId: v.optional(v.string()),
    organizationId: v.id("organizations"), campusId: v.id("campus"), kind: v.union(v.literal("income"), v.literal("expense"), v.literal("transfer_in"), v.literal("transfer_out")),
    amountCents: v.number(), category: v.string(), description: v.string(), date: v.string(),
    reference: v.optional(v.string()), createdBy: v.id("users"), createdAt: v.string(),
  }).index("by_campus_date", ["organizationId", "campusId", "date"]),
  churchInventory: defineTable({
    organizationId: v.id("organizations"), campusId: v.id("campus"), name: v.string(), category: v.string(),
    quantity: v.number(), unit: v.string(), location: v.string(), condition: v.union(v.literal("good"), v.literal("repair"), v.literal("retired")),
    updatedBy: v.id("users"), updatedAt: v.string(),
  }).index("by_campus", ["organizationId", "campusId"]),

  childrenCollectors: defineTable({ personId: v.id("people"), collectorId: v.id("people") })
    .index("by_child", ["personId"]).index("by_pair", ["personId", "collectorId"]),
  childrenVisits: defineTable({
    campusId: v.id("campus"), personId: v.id("people"), collectorId: v.id("people"), activityId: v.optional(v.id("churchActivities")), room: v.string(), date: v.string(),
    arrivedAt: v.string(), recordedBy: v.id("users"), departedAt: v.optional(v.string()),
    departedWith: v.optional(v.id("people")), releasedBy: v.optional(v.id("users")),
  }).index("by_campus_date", ["campusId", "date"]).index("by_person_open", ["personId", "departedAt"]),

  serviceAvailability: defineTable({
    userId: v.id("users"), date: v.string(), available: v.boolean(),
  }).index("by_user_date", ["userId", "date"]),

  serviceShifts: defineTable({
    notice: v.optional(v.union(v.literal("queued"), v.literal("sent"), v.literal("failed"))),
    activityId: v.id("churchActivities"),
    userId: v.id("users"),
    team: v.string(),
    duty: v.string(),
    state: v.union(v.literal("pending"), v.literal("confirmed"), v.literal("declined"), v.literal("canceled")),
  }).index("by_activity", ["activityId"]).index("by_user", ["userId"]),

  activityCheckins: defineTable({ activityId: v.id("churchActivities"), code: v.string(), expires: v.number() })
    .index("by_activity", ["activityId"]).index("by_code", ["code"]),

  activityAttendance: defineTable({
    activityId: v.id("churchActivities"),
    personId: v.id("people"),
    status: v.union(v.literal("present"), v.literal("absent"), v.literal("excused")),
    recordedBy: v.id("users"),
    updatedAt: v.string(),
  }).index("by_activity_person", ["activityId", "personId"]),

  cellParticipants: defineTable({
    groupId: v.id("group"),
    personId: v.id("people"),
    joinedAt: v.string(),
    endedAt: v.optional(v.string()),
  }).index("by_group_person", ["groupId", "personId"])
    .index("by_person", ["personId"]),

  trainingCourses: defineTable({
    organizationId: v.id("organizations"),
    campusId: v.id("campus"),
    school: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    prerequisiteId: v.optional(v.id("trainingCourses")),
    archived: v.boolean(),
    createdAt: v.string(),
  }).index("by_campus", ["organizationId", "campusId"]),

  trainingEditions: defineTable({
    organizationId: v.id("organizations"),
    campusId: v.id("campus"),
    courseId: v.id("trainingCourses"),
    name: v.string(),
    facilitatorId: v.id("users"),
    state: v.union(v.literal("open"), v.literal("closed")),
    createdAt: v.string(),
  }).index("by_course", ["courseId"]).index("by_facilitator", ["facilitatorId"]),

  trainingLessons: defineTable({
    editionId: v.id("trainingEditions"),
    activityId: v.id("churchActivities"),
    title: v.string(),
    videoUrl: v.optional(v.string()),
    materialUrl: v.optional(v.string()),
    evaluation: v.optional(v.string()),
    passingScore: v.optional(v.number()),
  }).index("by_edition", ["editionId"]).index("by_activity", ["activityId"]),

  trainingEnrollments: defineTable({
    editionId: v.id("trainingEditions"),
    courseId: v.id("trainingCourses"),
    personId: v.id("people"),
    joinedAt: v.string(),
    certificateCode: v.optional(v.string()),
    completedAt: v.optional(v.string()),
  }).index("by_edition_person", ["editionId", "personId"]).index("by_person_course", ["personId", "courseId"]),

  trainingProgress: defineTable({
    enrollmentId: v.id("trainingEnrollments"),
    lessonId: v.id("trainingLessons"),
    attendance: v.optional(v.union(v.literal("present"), v.literal("absent"), v.literal("excused"))),
    score: v.optional(v.number()),
    answer: v.optional(v.string()),
    reportedAt: v.string(),
  }).index("by_enrollment_lesson", ["enrollmentId", "lessonId"]),

  ministryEnrollments: defineTable({
    personId: v.id("people"),
    teenId: v.optional(v.id("teens")),
    ministryKey: v.literal("teens"),
    campusId: v.optional(v.id("campus")),
    ministryId: v.optional(v.id("ministry")),
    groupId: v.optional(v.id("group")),
    role: v.literal("participant"),
    status: v.union(v.literal("active"), v.literal("paused"), v.literal("transferred"), v.literal("graduated"), v.literal("archived")),
    startedAt: v.optional(v.string()),
    endedAt: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_personId", ["personId"])
    .index("by_teenId", ["teenId"])
    .index("by_groupId", ["groupId"])
    .index("by_status", ["status"]),

  ministryTransitions: defineTable({
    personId: v.id("people"),
    teenId: v.id("teens"),
    fromMinistryKey: v.literal("teens"),
    toMinistryKey: v.string(),
    fromGroupId: v.optional(v.id("group")),
    toGroupId: v.optional(v.id("group")),
    status: v.union(v.literal("planned"), v.literal("completed"), v.literal("canceled")),
    reason: v.optional(v.string()),
    targetDate: v.optional(v.string()),
    completedAt: v.optional(v.string()),
    createdByUserId: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_personId", ["personId"])
    .index("by_status", ["status"]),

  teenGroupHistory: defineTable({
    teenId: v.id("teens"),
    previousGroupId: v.optional(v.id("group")),
    newGroupId: v.optional(v.id("group")),
    changedByUserId: v.optional(v.id("users")),
    reason: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_teenId", ["teenId"]),

  publicRegistrationLinks: defineTable({
    token: v.string(),
    shortCode: v.optional(v.string()),
    scopeMode: v.optional(v.union(v.literal("general"), v.literal("fixed"))),
    campusId: v.optional(v.id("campus")),
    ministryId: v.optional(v.id("ministry")),
    groupId: v.optional(v.id("group")),
    createdByUserId: v.optional(v.id("users")),
    enabled: v.boolean(),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_token", ["token"])
    .index("by_shortCode", ["shortCode"])
    .index("by_createdByUserId", ["createdByUserId"]),

  guardians: defineTable({
    teenId: v.id("teens"),
    name: v.string(),
    relationship: v.optional(v.string()),
    phone: v.optional(v.string()),
    secondaryPhone: v.optional(v.string()),
    emergencyName: v.optional(v.string()),
    emergencyPhone: v.optional(v.string()),
    isPrimary: v.boolean(),
    canReceiveMessages: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"]),

  consents: defineTable({
    teenId: v.id("teens"),
    type: v.union(v.literal("data"), v.literal("photo")),
    status: v.union(v.literal("granted"), v.literal("pending"), v.literal("declined")),
    guardianName: v.optional(v.string()),
    guardianId: v.optional(v.id("guardians")),
    grantedAt: v.optional(v.string()),
    recordedByUserId: v.optional(v.id("users")),
    notes: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_teen_type", ["teenId", "type"]),

  meetingSessions: defineTable({
    date: v.string(),
    type: v.union(
      v.literal("culto_adolescentes"),
      v.literal("celula"),
      v.literal("discipulado"),
      v.literal("ensayo"),
      v.literal("evento_especial"),
      v.literal("campamento")
    ),
    campusId: v.optional(v.id("campus")),
    ministryId: v.optional(v.id("ministry")),
    groupId: v.optional(v.id("group")),
    title: v.optional(v.string()),
    objective: v.optional(v.string()),
    expectedAttendance: v.optional(v.number()),
    status: v.optional(v.union(v.literal("planned"), v.literal("completed"), v.literal("canceled"))),
    completionState: v.optional(v.union(v.literal("complete"), v.literal("incomplete"))),
    unmarkedCount: v.optional(v.number()),
    resultNotes: v.optional(v.string()),
    completedAt: v.optional(v.string()),
    checkInToken: v.optional(v.string()),
    checkInEnabled: v.optional(v.boolean()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
  })
    .index("by_date", ["date"])
    .index("by_campus_date", ["campusId", "date"])
    .index("by_groupId", ["groupId"])
    .index("by_checkInToken", ["checkInToken"])
    .index("by_date_type", ["date", "type"]),

  attendance: defineTable({
    sessionId: v.optional(v.id("meetingSessions")),
    date: v.string(),
    teenId: v.id("teens"),
    status: v.union(
      v.literal("present"),
      v.literal("absent"),
      v.literal("excused")
    ),
    excuseReason: v.optional(v.string()),
    absenceComment: v.optional(v.string()),
    checkInMethod: v.optional(
      v.union(v.literal("manual"), v.literal("mobile"), v.literal("qr"))
    ),
  })
    .index("by_date", ["date"])
    .index("by_teenId", ["teenId"])
    .index("by_date_and_teen", ["date", "teenId"])
    .index("by_sessionId", ["sessionId"])
    .index("by_session_and_teen", ["sessionId", "teenId"]),

  journal: defineTable({
    teenId: v.id("teens"),
    entryDate: v.string(),
    content: v.string(),
    category: v.union(
      v.literal("call"),
      v.literal("visit"),
      v.literal("chat"),
      v.literal("counseling"),
      v.literal("prayer"),
      v.literal("other")
    ),
    leaderName: v.optional(v.string()),
    followUp: v.optional(v.boolean()),
    isConfidential: v.optional(v.boolean()),
    createdBy: v.optional(v.string()),
  })
    .index("by_teenId", ["teenId"])
    .index("by_teenId_and_date", ["teenId", "entryDate"])
    .index("by_followUp", ["followUp"]),

  contacts: defineTable({
    weekStart: v.string(),
    teenId: v.id("teens"),
    status: v.union(
      v.literal("pending"),
      v.literal("contacted"),
      v.literal("skipped")
    ),
    contactedAt: v.optional(v.string()),
    leaderName: v.optional(v.string()),
    notes: v.optional(v.string()),
  })
    .index("by_weekStart", ["weekStart"])
    .index("by_teenId", ["teenId"])
    .index("by_weekStart_and_teenId", ["weekStart", "teenId"]),

  integrationMilestones: defineTable({
    teenId: v.id("teens"),
    type: v.union(v.literal("registered"), v.literal("guardian_confirmed"), v.literal("first_attendance"), v.literal("group_assigned"), v.literal("first_contact"), v.literal("three_attendances"), v.literal("pastoral_conversation"), v.literal("discipleship_or_service")),
    completedAt: v.string(),
    completedByUserId: v.optional(v.id("users")),
    notes: v.optional(v.string()),
  }).index("by_teenId", ["teenId"]).index("by_teen_type", ["teenId", "type"]),

  contactLogs: defineTable({
    teenId: v.id("teens"),
    guardianId: v.optional(v.id("guardians")),
    channel: v.union(v.literal("whatsapp"), v.literal("call"), v.literal("visit"), v.literal("other")),
    outcome: v.union(v.literal("prepared"), v.literal("contacted"), v.literal("no_response"), v.literal("rescheduled"), v.literal("not_applicable")),
    contactDate: v.string(),
    notes: v.optional(v.string()),
    nextAction: v.optional(v.string()),
    relatedTaskId: v.optional(v.id("pastoralTasks")),
    createdByUserId: v.optional(v.id("users")),
    createdAt: v.string(),
  }).index("by_teenId", ["teenId"]).index("by_contactDate", ["contactDate"]),

  journalAnalysis: defineTable({
    entryId: v.id("journal"),
    teenId: v.id("teens"),
    vulnerabilityTags: v.array(v.string()),
    riskLevel: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    suggestedActions: v.array(v.string()),
    suggestedVerses: v.array(v.string()),
    summary: v.string(),
    confidence: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"))),
    humanReviewRequired: v.optional(v.boolean()),
    reasoningSummary: v.optional(v.string()),
    usedDataSources: v.optional(v.array(v.string())),
    pastoralDisclaimer: v.optional(v.string()),
    reviewStatus: v.optional(v.union(v.literal("pending"), v.literal("reviewed"), v.literal("dismissed"), v.literal("escalated"))),
    reviewedByUserId: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    reviewNotes: v.optional(v.string()),
    isCrisis: v.optional(v.boolean()),
    analyzedAt: v.string(),
    modelUsed: v.string(),
  })
    .index("by_entryId", ["entryId"])
    .index("by_teenId", ["teenId"])
    .index("by_riskLevel", ["riskLevel"])
    .index("by_isCrisis", ["isCrisis"]),

  teenSummaries: defineTable({
    teenId: v.id("teens"),
    summary: v.string(),
    pastoralMomentum: v.string(),
    mainChallenge: v.string(),
    recommendedFocus: v.string(),
    generatedAt: v.string(),
    modelUsed: v.string(),
  })
    .index("by_teenId", ["teenId"]),

  dropoutPredictions: defineTable({
    teenId: v.id("teens"),
    probability: v.number(),
    riskLevel: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    primaryFactor: v.string(),
    recommendation: v.string(),
    generatedAt: v.string(),
    modelUsed: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_riskLevel", ["riskLevel"]),

  chatSessions: defineTable({
    createdAt: v.string(),
    updatedAt: v.string(),
  }),

  chatMessages: defineTable({
    sessionId: v.id("chatSessions"),
    role: v.string(),
    content: v.string(),
    createdAt: v.string(),
  })
    .index("by_sessionId", ["sessionId"]),

  auditLog: defineTable({
    action: v.string(),
    userId: v.optional(v.id("users")),
    userName: v.optional(v.string()),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    targetType: v.string(),
    targetId: v.optional(v.string()),
    previousValue: v.optional(v.string()),
    newValue: v.optional(v.string()),
    changedFields: v.optional(v.array(v.string())),
    sensitivityLevel: v.optional(v.union(v.literal("basic"), v.literal("contact"), v.literal("pastoral"), v.literal("sensitive"))),
    redactedPreviousValue: v.optional(v.string()),
    redactedNewValue: v.optional(v.string()),
    details: v.optional(v.string()),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_action", ["action"])
    .index("by_userId", ["userId"])
    .index("by_entityType", ["entityType"]),

  crisisAlerts: defineTable({
    analysisId: v.id("journalAnalysis"),
    teenId: v.id("teens"),
    summary: v.string(),
    source: v.optional(v.union(v.literal("ai"), v.literal("manual"), v.literal("journal"), v.literal("attendance"))),
    humanReviewRequired: v.optional(v.boolean()),
    aiSuggestedSeverity: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical"))),
    finalSeverity: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical"))),
    reviewedByUserId: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    reviewNotes: v.optional(v.string()),
    severity: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical"))),
    assignedToUserId: v.optional(v.id("users")),
    status: v.union(
      v.literal("unattended"),
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("attended"),
      v.literal("referred"),
      v.literal("follow_up")
    ),
    decisionNotes: v.optional(v.string()),
    createdAt: v.string(),
    lastActionAt: v.optional(v.string()),
    closedAt: v.optional(v.string()),
    attendedAt: v.optional(v.string()),
    attendedBy: v.optional(v.string()),
  })
    .index("by_teenId", ["teenId"])
    .index("by_status", ["status"]),

  crisisActions: defineTable({
    alertId: v.id("crisisAlerts"),
    actorUserId: v.optional(v.id("users")),
    actionType: v.union(
      v.literal("created"),
      v.literal("assigned"),
      v.literal("task_created"),
      v.literal("attended"),
      v.literal("referred"),
      v.literal("follow_up"),
      v.literal("note")
    ),
    notes: v.string(),
    createdAt: v.string(),
  })
    .index("by_alertId", ["alertId"]),

  pastoralCases: defineTable({
    teenId: v.id("teens"), title: v.string(), priority: v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical")),
    status: v.union(v.literal("open"), v.literal("in_progress"), v.literal("referred"), v.literal("review_pending"), v.literal("closed")),
    assignedToUserId: v.optional(v.id("users")), supervisorUserId: v.optional(v.id("users")), reviewDueDate: v.optional(v.string()), relatedCrisisAlertId: v.optional(v.id("crisisAlerts")),
    createdByUserId: v.id("users"), createdAt: v.string(), updatedAt: v.string(), closedAt: v.optional(v.string()),
  }).index("by_teenId", ["teenId"]).index("by_status", ["status"]),
  pastoralCaseActions: defineTable({
    caseId: v.id("pastoralCases"), actorUserId: v.id("users"), type: v.union(v.literal("note"), v.literal("assigned"), v.literal("reviewed"), v.literal("referred"), v.literal("closed")), notes: v.string(), createdAt: v.string(),
  }).index("by_caseId", ["caseId"]),

  pastoralPlans: defineTable({
    teenId: v.id("teens"),
    currentState: v.string(),
    mainNeed: v.string(),
    monthlyGoal: v.string(),
    recommendedAction: v.string(),
    assignedToUserId: v.optional(v.id("users")),
    dueDate: v.optional(v.string()),
    followUpResult: v.optional(v.string()),
    priority: v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical")),
    status: v.union(v.literal("active"), v.literal("completed"), v.literal("paused")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_teenId_status", ["teenId", "status"])
    .index("by_priority", ["priority"]),

  pastoralTasks: defineTable({
    teenId: v.id("teens"),
    source: v.union(v.literal("manual"), v.literal("plan"), v.literal("crisis"), v.literal("ai")),
    title: v.string(),
    description: v.optional(v.string()),
    assignedToUserId: v.optional(v.id("users")),
    dueDate: v.optional(v.string()),
    priority: v.union(v.literal("low"), v.literal("medium"), v.literal("high"), v.literal("critical")),
    status: v.union(
      v.literal("pending"),
      v.literal("in_progress"),
      v.literal("done"),
      v.literal("rescheduled"),
      v.literal("canceled"),
      v.literal("escalated")
    ),
    relatedPlanId: v.optional(v.id("pastoralPlans")),
    relatedCrisisAlertId: v.optional(v.id("crisisAlerts")),
    completedAt: v.optional(v.string()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_status", ["status"])
    .index("by_priority", ["priority"]),

  teenPpp: defineTable({
    teenId: v.id("teens"),
    ppp: v.number(),
    dropoutRisk: v.number(),
    vulnerabilityLevel: v.number(),
    daysWithoutContact: v.number(),
    consecutiveAbsences: v.number(),
    daysSinceLastJournal: v.number(),
    calculatedAt: v.string(),
  })
    .index("by_teenId", ["teenId"])
    .index("by_ppp", ["ppp"]),

  weeklySummaries: defineTable({
    totalEntries: v.number(),
    mainConcerns: v.string(),
    emotionalClimate: v.string(),
    riskDistribution: v.object({
      low: v.number(),
      medium: v.number(),
      high: v.number(),
    }),
    topTags: v.array(v.string()),
    recommendation: v.string(),
    generatedAt: v.string(),
    modelUsed: v.string(),
  })
    .index("by_generatedAt", ["generatedAt"]),

  activityRecommendations: defineTable({
    title: v.string(),
    type: v.string(),
    description: v.string(),
    bibleVerse: v.optional(v.string()),
    targetTags: v.optional(v.array(v.string())),
    urgency: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("implemented"),
      v.literal("dismissed")
    ),
    generatedAt: v.string(),
    modelUsed: v.optional(v.string()),
  })
    .index("by_status", ["status"]),
});
