import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { FieldValue, FormRow } from "@/lib/investigations";

export type SirPoint = { day: number; susceptible: number; infected: number; removed: number };
export type SpeciesCalculation = {
  species: string;
  population: number;
  sick: number;
  dead: number;
  culled: number;
  healthy: number;
  morbidity: number | null;
  morbidityReason: string | null;
  mortality: number | null;
  mortalityReason: string | null;
  cfr: number | null;
  cfrReason: string | null;
  vaccinated: number | null;
  vaccinationCoverage: number | null;
  vaccinationReason: string | null;
  vaccinationExcess: boolean;
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: varchar("role", { length: 16 }).$type<"admin" | "petugas">().notNull().default("petugas"),
    isActive: boolean("is_active").notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_uq").on(table.email),
    check("users_role_check", sql`${table.role} in ('admin', 'petugas')`),
    check("users_failed_attempts_nonnegative", sql`${table.failedLoginAttempts} >= 0`),
  ],
);

export const investigations = pgTable(
  "investigations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    formNumber: varchar("nomor_formulir", { length: 32 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    fields: jsonb("fields").$type<Record<string, FieldValue>>().notNull(),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    validatedAt: timestamp("validated_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("investigations_form_number_uq").on(table.formNumber),
    index("investigations_status_idx").on(table.status),
    check("investigations_status_check", sql`${table.status} in ('draft', 'validated', 'archived')`),
  ],
);

export const investigationTables = pgTable(
  "investigation_tables",
  {
    investigationId: uuid("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" }),
    tableKey: varchar("table_key", { length: 64 }).notNull(),
    rows: jsonb("rows").$type<FormRow[]>().notNull().default([]),
  },
  (table) => [
    primaryKey({ columns: [table.investigationId, table.tableKey] }),
    index("investigation_tables_key_idx").on(table.tableKey),
  ],
);

export const caseCalculations = pgTable(
  "case_calculations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investigationId: uuid("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" }),
    morbidityPct: numeric("morbiditas_pct", { precision: 8, scale: 4 }),
    mortalityPct: numeric("mortalitas_pct", { precision: 8, scale: 4 }),
    cfrPct: numeric("cfr_pct", { precision: 8, scale: 4 }),
    perSpeciesJson: jsonb("per_spesies_json").$type<SpeciesCalculation[]>(),
    r0Estimate: numeric("r0_estimate", { precision: 8, scale: 4 }),
    sirDataJson: jsonb("sir_data_json").$type<SirPoint[]>(),
    peakInfected: integer("peak_infected"),
    peakDateEstimate: timestamp("peak_date_estimate", { mode: "date" }),
    calculatedAt: timestamp("calculated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("case_calculations_investigation_uq").on(table.investigationId),
    check("case_calculations_peak_nonnegative", sql`${table.peakInfected} is null or ${table.peakInfected} >= 0`),
  ],
);

export const reportLinks = pgTable(
  "report_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investigationId: uuid("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" }),
    token: varchar("token", { length: 32 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    viewCount: integer("view_count").notNull().default(0),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
    isRevoked: boolean("is_revoked").notNull().default(false),
  },
  (table) => [
    uniqueIndex("report_links_token_uq").on(table.token),
    index("report_links_investigation_idx").on(table.investigationId),
    check("report_links_view_count_nonnegative", sql`${table.viewCount} >= 0`),
  ],
);

export const emailRecipients = pgTable(
  "email_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    namaPenerima: varchar("nama_penerima", { length: 255 }),
    instansi: varchar("instansi", { length: 255 }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("email_recipients_email_uq").on(table.email),
  ],
);

export const reportSends = pgTable(
  "report_sends",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investigationId: uuid("investigation_id")
      .notNull()
      .references(() => investigations.id, { onDelete: "cascade" }),
    sentBy: uuid("sent_by"),
    recipients: jsonb("recipients").$type<string[]>().notNull().default([]),
    subject: varchar("subject", { length: 240 }).notNull(),
    outcome: varchar("outcome", { length: 16 }).notNull(),
    provider: varchar("provider", { length: 16 }).notNull().default("none"),
    attachmentName: varchar("attachment_name", { length: 255 }),
    reportUrl: text("report_url").notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("report_sends_investigation_idx").on(table.investigationId),
    index("report_sends_created_at_idx").on(table.createdAt),
    check(
      "report_sends_outcome_check",
      sql`${table.outcome} in ('delivered', 'not_configured', 'failed')`,
    ),
  ],
);
