/**
 * FamDocs schema (SPEC §6). Phase 3 (better-auth, drizzle adapter provider "pg") must configure:
 *  - drizzleAdapter(db, { provider: "pg", schema, usePlural: true })  -> user->users, session->sessions,
 *    account->accounts, verification->verifications, twoFactor->twoFactors (!), passkey->passkeys,
 *    rateLimit->rateLimits (!). The last two differ from our snake_case names, so also pass explicit
 *    modelName mappings or an adapter `schema` object keyed user/session/account/verification/twoFactor/passkey/rateLimit.
 *  - advanced.database.generateId: "uuid" (all ids are uuid; DB also has defaultRandom()).
 *  - user.additionalFields: locale (string), instanceRole (string, input:false), pdpConsentAt (date),
 *    pdpConsentVersion (string); twoFactor plugin adds users.twoFactorEnabled (already here).
 *  - rateLimit: { storage: "database" }.
 * Column names are snake_case in DB; drizzle keys are camelCase = better-auth field names.
 * Audit tables intentionally have NO FKs: audit_logs is append-only, and ON DELETE SET NULL would be an UPDATE.
 */
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  fromDriver: (v) => new Uint8Array(v),
  toDriver: (v) => Buffer.from(v),
});
const citext = customType<{ data: string }>({ dataType: () => "citext" });

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at").notNull().defaultNow().$onUpdate(() => new Date());
const id = () => uuid("id").primaryKey().defaultRandom();

export const roleEnum = pgEnum("role", ["owner", "admin", "editor", "viewer"]);
export const memberStatusEnum = pgEnum("member_status", ["pending_key", "active"]);
export const instanceRoleEnum = pgEnum("instance_role", ["owner", "user"]);
export const fileStatusEnum = pgEnum("file_status", ["pending", "ready"]);
export const categoryEnum = pgEnum("doc_category", [
  "ktp", "kk", "sim", "stnk", "bpkb", "passport", "visa", "birth_cert",
  "marriage_cert", "npwp", "bpjs", "insurance", "diploma", "property", "other",
]);

// ---- better-auth ----
export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(), // better-auth lowercases emails
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  locale: text("locale").notNull().default("id"),
  instanceRole: instanceRoleEnum("instance_role").notNull().default("user"),
  pdpConsentAt: ts("pdp_consent_at"),
  pdpConsentVersion: text("pdp_consent_version"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  // At most one instance owner: makes the concurrent "first signup" race fail closed (Phase 3).
  uniqueIndex("users_single_owner_idx").on(t.instanceRole).where(sql`${t.instanceRole} = 'owner'`),
]);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const twoFactors = pgTable(
  "two_factors",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: ts("locked_until"),
  },
  (t) => [index("two_factors_user_id_idx").on(t.userId), index("two_factors_secret_idx").on(t.secret)],
);

export const passkeys = pgTable(
  "passkeys",
  {
    id: id(),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    aaguid: text("aaguid"),
    createdAt: ts("created_at").defaultNow(),
  },
  (t) => [index("passkeys_user_id_idx").on(t.userId), index("passkeys_credential_id_idx").on(t.credentialID)],
);

export const rateLimits = pgTable("rate_limits", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---- E2E keys ----
export const userKeys = pgTable("user_keys", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  publicKey: bytea("public_key").notNull(),
  wrappedPrivateKey: bytea("wrapped_private_key").notNull(),
  recoveryWrappedPrivateKey: bytea("recovery_wrapped_private_key").notNull(),
  kdfAlg: text("kdf_alg").notNull(),
  kdfSalt: bytea("kdf_salt").notNull(),
  kdfIterations: integer("kdf_iterations").notNull(),
  keyVersion: integer("key_version").notNull().default(1),
  // Phase 14: ECDSA P-256 grant-signing key. NULL until the user's first unlock after upgrading (created client-side).
  signingPublicKey: bytea("signing_public_key"),
  wrappedSigningKey: bytea("wrapped_signing_key"),
  createdAt: createdAt(),
}, (t) => [check("user_keys_signing_pair", sql`(${t.signingPublicKey} IS NULL) = (${t.wrappedSigningKey} IS NULL)`)]);

// ---- families ----
export const families = pgTable("families", {
  id: id(),
  name: text("name").notNull(),
  require2fa: boolean("require_2fa").notNull().default(true),
  storageQuotaBytes: bigint("storage_quota_bytes", { mode: "number" }).notNull().default(1073741824),
  storageUsedBytes: bigint("storage_used_bytes", { mode: "number" }).notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: ts("deleted_at"),
}, (t) => [check("families_storage_used_nonneg", sql`${t.storageUsedBytes} >= 0`)]);

export const memberships = pgTable(
  "memberships",
  {
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    status: memberStatusEnum("status").notNull().default("pending_key"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.familyId, t.userId] }), index("memberships_user_id_idx").on(t.userId)],
);

export const familyKeyGrants = pgTable(
  "family_key_grants",
  {
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    keyVersion: integer("key_version").notNull().default(1),
    wrappedVaultKey: bytea("wrapped_vault_key").notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    // Phase 14: ECDSA signature by granted_by, replaced by the recipient's own once they confirmed it. NULL = legacy.
    signature: bytea("signature"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.familyId, t.userId, t.keyVersion] })],
);

export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    email: citext("email").notNull(),
    role: roleEnum("role").notNull(),
    tokenHash: bytea("token_hash").notNull().unique(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: ts("expires_at").notNull(),
    acceptedAt: ts("accepted_at"),
  },
  (t) => [
    index("invitations_family_id_idx").on(t.familyId),
    // One open invitation per (family, email): concurrent re-invites fail closed (Phase 5).
    uniqueIndex("invitations_family_email_open_uq").on(t.familyId, t.email).where(sql`${t.acceptedAt} IS NULL`),
  ],
);

export const persons = pgTable(
  "persons",
  {
    id: id(),
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    encryptedProfile: bytea("encrypted_profile").notNull(),
    linkedUserId: uuid("linked_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts("deleted_at"),
  },
  (t) => [index("persons_family_id_idx").on(t.familyId).where(sql`${t.deletedAt} IS NULL`)],
);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    personId: uuid("person_id").references(() => persons.id), // NULL = family-wide document (e.g. KK)
    category: categoryEnum("category").notNull(),
    wrappedDek: bytea("wrapped_dek").notNull(),
    encryptedMeta: bytea("encrypted_meta").notNull(),
    issuedAt: date("issued_at", { mode: "string" }),
    expiresAt: date("expires_at", { mode: "string" }),
    // Unused since Phase 7: reminder steps are per recipient (notification_prefs.reminder_days).
    reminderDays: integer("reminder_days").array().notNull().default(sql`'{90,30,7,1,0}'`),
    renewedFromId: uuid("renewed_from_id").references((): AnyPgColumn => documents.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts("deleted_at"),
  },
  (t) => [
    index("documents_family_expires_idx").on(t.familyId, t.expiresAt).where(sql`${t.deletedAt} IS NULL`),
    index("documents_family_person_idx").on(t.familyId, t.personId),
    index("documents_expires_idx").on(t.expiresAt).where(sql`${t.deletedAt} IS NULL AND ${t.expiresAt} IS NOT NULL`),
  ],
);

export const documentFiles = pgTable(
  "document_files",
  {
    id: id(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull().unique(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    mimeType: text("mime_type").notNull(),
    encryptedName: bytea("encrypted_name"),
    position: smallint("position").notNull().default(0),
    status: fileStatusEnum("status").notNull().default("pending"),
    createdAt: createdAt(),
  },
  (t) => [index("document_files_document_id_idx").on(t.documentId), index("document_files_family_id_idx").on(t.familyId)],
);

export const reminderLogs = pgTable(
  "reminder_logs",
  {
    id: id(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    daysBefore: integer("days_before").notNull(),
    expiresAt: date("expires_at", { mode: "string" }).notNull(),
    sentAt: ts("sent_at").notNull().defaultNow(),
  },
  // Idempotency per recipient: the cron claims a row (ON CONFLICT DO NOTHING) before sending.
  (t) => [
    uniqueIndex("reminder_logs_doc_user_days_exp_uq").on(t.documentId, t.userId, t.daysBefore, t.expiresAt),
    index("reminder_logs_user_id_idx").on(t.userId),
  ],
);

export const notificationPrefs = pgTable("notification_prefs", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  emailEnabled: boolean("email_enabled").notNull().default(true),
  digest: boolean("digest").notNull().default(false),
  reminderDays: integer("reminder_days").array().notNull().default(sql`'{90,30,7,1,0}'`),
}, (t) => [
  check("notification_prefs_reminder_days_valid", sql`cardinality(${t.reminderDays}) <= 10
    AND array_position(${t.reminderDays}, NULL) IS NULL AND 0 <= ALL(${t.reminderDays}) AND 365 >= ALL(${t.reminderDays})`),
]);

/**
 * Phase 21B: opt-in birthday / death-anniversary email reminders. Holds ONLY month-day + kind per person (no name,
 * no year); the real dates stay in the encrypted profile. A row exists only while someone with person.manage has
 * switched the reminder on; the client keeps it in sync with the profile (see UpcomingDates).
 */
export const personReminders = pgTable(
  "person_reminders",
  {
    personId: uuid("person_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    familyId: uuid("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["birthday", "death"] }).notNull(),
    monthDay: text("month_day").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.personId, t.kind] }),
    index("person_reminders_month_day_idx").on(t.monthDay),
    index("person_reminders_family_id_idx").on(t.familyId),
    check("person_reminders_kind_valid", sql`${t.kind} IN ('birthday', 'death')`),
    check("person_reminders_month_day_valid", sql`${t.monthDay} ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'`),
  ],
);

/** Claim-then-send dedupe for anniversary emails, per recipient + occurrence + step (same pattern as reminder_logs). */
export const personReminderLogs = pgTable(
  "person_reminder_logs",
  {
    id: id(),
    personId: uuid("person_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["birthday", "death"] }).notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    occursOn: date("occurs_on", { mode: "string" }).notNull(),
    daysBefore: integer("days_before").notNull(),
    sentAt: ts("sent_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("person_reminder_logs_uq").on(t.personId, t.kind, t.userId, t.occursOn, t.daysBefore),
    index("person_reminder_logs_user_id_idx").on(t.userId),
  ],
);

// Append-only (see audit_append_only migration). No FKs on purpose.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    familyId: uuid("family_id"),
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ipHash: bytea("ip_hash"),
    userAgent: text("user_agent"),
    metadata: jsonb("metadata"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_family_created_idx").on(t.familyId, t.createdAt.desc()),
    index("audit_logs_actor_created_idx").on(t.actorUserId, t.createdAt.desc()),
  ],
);
