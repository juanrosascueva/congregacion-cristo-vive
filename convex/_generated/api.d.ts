/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as ai from "../ai.js";
import type * as analytics from "../analytics.js";
import type * as attendance from "../attendance.js";
import type * as auditLog from "../auditLog.js";
import type * as authHelper from "../authHelper.js";
import type * as authz from "../authz.js";
import type * as campus from "../campus.js";
import type * as chat from "../chat.js";
import type * as children from "../children.js";
import type * as churchAccess from "../churchAccess.js";
import type * as churchCalendar from "../churchCalendar.js";
import type * as churchFinance from "../churchFinance.js";
import type * as churchFinanceReports from "../churchFinanceReports.js";
import type * as contactLogs from "../contactLogs.js";
import type * as contacts from "../contacts.js";
import type * as crisis from "../crisis.js";
import type * as crons from "../crons.js";
import type * as customRoles from "../customRoles.js";
import type * as dashboard from "../dashboard.js";
import type * as financeAccess from "../financeAccess.js";
import type * as followUp from "../followUp.js";
import type * as group from "../group.js";
import type * as guardians from "../guardians.js";
import type * as http from "../http.js";
import type * as images from "../images.js";
import type * as integration from "../integration.js";
import type * as journal from "../journal.js";
import type * as leaderAssignment from "../leaderAssignment.js";
import type * as mcp from "../mcp.js";
import type * as mcpTools from "../mcpTools.js";
import type * as migration from "../migration.js";
import type * as ministry from "../ministry.js";
import type * as passwordReset from "../passwordReset.js";
import type * as passwordResetCrypto from "../passwordResetCrypto.js";
import type * as pastoralCases from "../pastoralCases.js";
import type * as pastoralPlans from "../pastoralPlans.js";
import type * as pastoralTasks from "../pastoralTasks.js";
import type * as people from "../people.js";
import type * as ppp from "../ppp.js";
import type * as seed from "../seed.js";
import type * as serviceDate from "../serviceDate.js";
import type * as services from "../services.js";
import type * as teens from "../teens.js";
import type * as training from "../training.js";
import type * as transitions from "../transitions.js";
import type * as userScopes from "../userScopes.js";
import type * as users from "../users.js";
import type * as visitorRegistration from "../visitorRegistration.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  ai: typeof ai;
  analytics: typeof analytics;
  attendance: typeof attendance;
  auditLog: typeof auditLog;
  authHelper: typeof authHelper;
  authz: typeof authz;
  campus: typeof campus;
  chat: typeof chat;
  children: typeof children;
  churchAccess: typeof churchAccess;
  churchCalendar: typeof churchCalendar;
  churchFinance: typeof churchFinance;
  churchFinanceReports: typeof churchFinanceReports;
  contactLogs: typeof contactLogs;
  contacts: typeof contacts;
  crisis: typeof crisis;
  crons: typeof crons;
  customRoles: typeof customRoles;
  dashboard: typeof dashboard;
  financeAccess: typeof financeAccess;
  followUp: typeof followUp;
  group: typeof group;
  guardians: typeof guardians;
  http: typeof http;
  images: typeof images;
  integration: typeof integration;
  journal: typeof journal;
  leaderAssignment: typeof leaderAssignment;
  mcp: typeof mcp;
  mcpTools: typeof mcpTools;
  migration: typeof migration;
  ministry: typeof ministry;
  passwordReset: typeof passwordReset;
  passwordResetCrypto: typeof passwordResetCrypto;
  pastoralCases: typeof pastoralCases;
  pastoralPlans: typeof pastoralPlans;
  pastoralTasks: typeof pastoralTasks;
  people: typeof people;
  ppp: typeof ppp;
  seed: typeof seed;
  serviceDate: typeof serviceDate;
  services: typeof services;
  teens: typeof teens;
  training: typeof training;
  transitions: typeof transitions;
  userScopes: typeof userScopes;
  users: typeof users;
  visitorRegistration: typeof visitorRegistration;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
