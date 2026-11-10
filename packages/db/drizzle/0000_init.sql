-- Base schema: UUIDv7 generator, tenant context helpers and the audit hash chain.
CREATE SCHEMA IF NOT EXISTS app;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.uuid_v7() RETURNS uuid
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  ts bytea;
  raw bytea;
BEGIN
  ts := substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3 FOR 6);
  raw := ts || substring(uuid_send(gen_random_uuid()) FROM 7 FOR 10);
  raw := set_byte(raw, 6, (get_byte(raw, 6) & 15) | 112);
  raw := set_byte(raw, 8, (get_byte(raw, 8) & 63) | 128);
  RETURN encode(raw, 'hex')::uuid;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;
--> statement-breakpoint

CREATE SCHEMA "auth";
--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('invited', 'active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."tenant_status" AS ENUM('active', 'suspended', 'archived');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid,
	"project_id" uuid,
	"actor_user_id" uuid,
	"impersonator_user_id" uuid,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"ip" text,
	"user_agent" text,
	"prev_hash" text DEFAULT '' NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_hash_ck" CHECK ("audit_log"."hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "auth"."accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."rate_limits" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"last_request" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."two_factors" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "membership_roles" (
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_roles_pk" PRIMARY KEY("membership_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"department_id" uuid,
	"status" "membership_status" DEFAULT 'active' NOT NULL,
	"job_title" text,
	"invited_by" uuid,
	"invited_at" timestamp with time zone,
	"joined_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"key" text NOT NULL,
	"domain" text NOT NULL,
	"description" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"tenant_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_permissions_pk" PRIMARY KEY("role_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"legal_name" text,
	"registration_number" text,
	"tax_id" text,
	"currency" char(3) DEFAULT 'MAD' NOT NULL,
	"default_locale" text DEFAULT 'ar' NOT NULL,
	"timezone" text DEFAULT 'Africa/Casablanca' NOT NULL,
	"status" "tenant_status" DEFAULT 'active' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "tenants_currency_ck" CHECK ("tenants"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "tenants_locale_ck" CHECK ("tenants"."default_locale" in ('ar', 'fr', 'en'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone_number" text,
	"phone_number_verified" boolean DEFAULT false NOT NULL,
	"locale" text DEFAULT 'ar' NOT NULL,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_locale_ck" CHECK ("users"."locale" in ('ar', 'fr', 'en'))
);
--> statement-breakpoint
ALTER TABLE "auth"."accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."two_factors" ADD CONSTRAINT "two_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_tenant_created_idx" ON "audit_log" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_tenant_resource_idx" ON "audit_log" USING btree ("tenant_id","resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_account_uq" ON "auth"."accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_accounts_user_idx" ON "auth"."accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_rate_limits_key_uq" ON "auth"."rate_limits" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_token_uq" ON "auth"."sessions" USING btree ("token");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_idx" ON "auth"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_expires_idx" ON "auth"."sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_two_factors_user_uq" ON "auth"."two_factors" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth"."verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "auth_verifications_expires_idx" ON "auth"."verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_tenant_code_uq" ON "departments" USING btree ("tenant_id","code") WHERE "departments"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "departments_tenant_sort_idx" ON "departments" USING btree ("tenant_id","sort_order");--> statement-breakpoint
CREATE INDEX "membership_roles_tenant_idx" ON "membership_roles" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "membership_roles_role_idx" ON "membership_roles" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_tenant_user_uq" ON "memberships" USING btree ("tenant_id","user_id") WHERE "memberships"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "memberships_tenant_status_idx" ON "memberships" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "memberships_user_idx" ON "memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "memberships_tenant_department_idx" ON "memberships" USING btree ("tenant_id","department_id");--> statement-breakpoint
CREATE UNIQUE INDEX "permissions_key_uq" ON "permissions" USING btree ("key");--> statement-breakpoint
CREATE INDEX "permissions_domain_idx" ON "permissions" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "role_permissions_tenant_idx" ON "role_permissions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "role_permissions_permission_idx" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_tenant_code_uq" ON "roles" USING btree ("tenant_id","code") WHERE "roles"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "roles_tenant_idx" ON "roles" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_slug_uq" ON "tenants" USING btree ("slug") WHERE "tenants"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "tenants_status_idx" ON "tenants" USING btree ("status");--> statement-breakpoint
CREATE INDEX "tenants_created_by_idx" ON "tenants" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uq" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_deleted_at_idx" ON "users" USING btree ("deleted_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.is_tenant_member(p_tenant_id uuid) RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM memberships m
    WHERE m.tenant_id = p_tenant_id
      AND m.user_id = app.current_user_id()
      AND m.status = 'active'
      AND m.deleted_at IS NULL
  )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.can_view_user(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_user_id = app.current_user_id()
    OR EXISTS (
      SELECT 1
      FROM memberships target
      JOIN memberships viewer ON viewer.tenant_id = target.tenant_id
      WHERE target.user_id = p_user_id
        AND target.deleted_at IS NULL
        AND viewer.user_id = app.current_user_id()
        AND viewer.status = 'active'
        AND viewer.deleted_at IS NULL
    )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.find_user_by_email(p_email text)
RETURNS TABLE (id uuid, name text, email text)
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.name, u.email
  FROM users u
  WHERE lower(u.email) = lower(p_email)
    AND u.deleted_at IS NULL
  LIMIT 1
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.create_tenant(
  p_user_id uuid,
  p_name text,
  p_slug text,
  p_default_locale text,
  p_currency text,
  p_timezone text
)
RETURNS TABLE (tenant_id uuid, membership_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tenant_id uuid;
  v_membership_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'A user is required to create a tenant' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM users u WHERE u.id = p_user_id AND u.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User does not exist' USING ERRCODE = 'P0002';
  END IF;
  IF p_default_locale NOT IN ('ar', 'fr', 'en') THEN
    RAISE EXCEPTION 'Unsupported locale' USING ERRCODE = '22023';
  END IF;
  IF p_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid currency' USING ERRCODE = '22023';
  END IF;

  INSERT INTO tenants (name, slug, default_locale, currency, timezone, created_by, updated_by)
  VALUES (p_name, p_slug, p_default_locale, p_currency::char(3), p_timezone, p_user_id, p_user_id)
  RETURNING id INTO v_tenant_id;

  INSERT INTO memberships (tenant_id, user_id, status, joined_at, created_by, updated_by)
  VALUES (v_tenant_id, p_user_id, 'active', now(), p_user_id, p_user_id)
  RETURNING id INTO v_membership_id;

  RETURN QUERY SELECT v_tenant_id, v_membership_id;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.append_audit(
  p_tenant_id uuid,
  p_project_id uuid,
  p_actor_user_id uuid,
  p_action text,
  p_resource_type text,
  p_resource_id text,
  p_before jsonb,
  p_after jsonb,
  p_ip text,
  p_user_agent text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_prev_hash text;
  v_hash text;
  v_payload text;
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtextextended(coalesce(p_tenant_id::text, 'global'), 0)
  );

  SELECT a.hash INTO v_prev_hash
  FROM audit_log a
  WHERE a.tenant_id IS NOT DISTINCT FROM p_tenant_id
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT 1;

  v_prev_hash := coalesce(v_prev_hash, '');
  v_id := app.uuid_v7();
  v_payload := concat_ws(
    '|',
    v_prev_hash,
    v_id::text,
    coalesce(p_tenant_id::text, ''),
    coalesce(p_project_id::text, ''),
    coalesce(p_actor_user_id::text, ''),
    p_action,
    p_resource_type,
    p_resource_id,
    coalesce(p_before::text, ''),
    coalesce(p_after::text, ''),
    coalesce(p_ip, ''),
    coalesce(p_user_agent, '')
  );
  v_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');

  INSERT INTO audit_log (
    id, tenant_id, project_id, actor_user_id, action, resource_type, resource_id,
    before, after, ip, user_agent, prev_hash, hash
  ) VALUES (
    v_id, p_tenant_id, p_project_id, p_actor_user_id, p_action, p_resource_type, p_resource_id,
    p_before, p_after, p_ip, p_user_agent, v_prev_hash, v_hash
  );

  RETURN v_id;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.verify_audit_chain(p_tenant_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  entry record;
  v_prev_hash text := '';
  v_hash text;
BEGIN
  FOR entry IN
    SELECT a.*
    FROM audit_log a
    WHERE a.tenant_id IS NOT DISTINCT FROM p_tenant_id
    ORDER BY a.created_at ASC, a.id ASC
  LOOP
    v_hash := encode(
      sha256(
        convert_to(
          concat_ws(
            '|',
            v_prev_hash,
            entry.id::text,
            coalesce(entry.tenant_id::text, ''),
            coalesce(entry.project_id::text, ''),
            coalesce(entry.actor_user_id::text, ''),
            entry.action,
            entry.resource_type,
            entry.resource_id,
            coalesce(entry.before::text, ''),
            coalesce(entry.after::text, ''),
            coalesce(entry.ip, ''),
            coalesce(entry.user_agent, '')
          ),
          'UTF8'
        )
      ),
      'hex'
    );
    IF entry.prev_hash <> v_prev_hash OR entry.hash <> v_hash THEN
      RETURN entry.id;
    END IF;
    v_prev_hash := entry.hash;
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.audit_log_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = '42501';
END;
$$;
--> statement-breakpoint

-- Security layer: role grants, row-level security policies and append-only audit guard.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_auth') THEN
    CREATE ROLE app_auth LOGIN;
  END IF;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO app_user, app_auth;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO app_user, app_auth;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth TO app_auth;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.uuid_v7() TO app_user, app_auth;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.current_user_id() TO app_user, app_auth;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.current_tenant_id() TO app_user, app_auth;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.is_tenant_member(uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.can_view_user(uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.find_user_by_email(text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_tenant(uuid, text, text, text, text, text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.append_audit(uuid, uuid, uuid, text, text, text, jsonb, jsonb, text, text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.verify_audit_chain(uuid) TO app_user;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_user, app_auth;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM app_user, app_auth;
--> statement-breakpoint
GRANT SELECT ON users TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON users TO app_auth;
--> statement-breakpoint
GRANT SELECT ON permissions TO app_user;
--> statement-breakpoint
GRANT SELECT ON tenants TO app_user;
--> statement-breakpoint
GRANT UPDATE ON tenants TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON departments TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON memberships TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON roles TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON role_permissions TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON membership_roles TO app_user;
--> statement-breakpoint
GRANT SELECT ON audit_log TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO app_auth;
--> statement-breakpoint
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE departments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE roles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE permissions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE membership_roles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE membership_roles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenants_select ON tenants FOR SELECT TO app_user
  USING (app.is_tenant_member(id));
--> statement-breakpoint
CREATE POLICY tenants_update ON tenants FOR UPDATE TO app_user
  USING (id = app.current_tenant_id() AND app.is_tenant_member(id))
  WITH CHECK (id = app.current_tenant_id() AND app.is_tenant_member(id));
--> statement-breakpoint
CREATE POLICY departments_select ON departments FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY departments_insert ON departments FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY departments_update ON departments FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY memberships_select ON memberships FOR SELECT TO app_user
  USING (
    user_id = app.current_user_id()
    OR (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id))
  );
--> statement-breakpoint
CREATE POLICY memberships_insert ON memberships FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY memberships_update ON memberships FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY roles_select ON roles FOR SELECT TO app_user
  USING (app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY roles_insert ON roles FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY roles_update ON roles FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY permissions_select ON permissions FOR SELECT TO app_user
  USING (true);
--> statement-breakpoint
CREATE POLICY role_permissions_select ON role_permissions FOR SELECT TO app_user
  USING (app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY role_permissions_insert ON role_permissions FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY role_permissions_delete ON role_permissions FOR DELETE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY membership_roles_select ON membership_roles FOR SELECT TO app_user
  USING (app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY membership_roles_insert ON membership_roles FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY membership_roles_delete ON membership_roles FOR DELETE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE POLICY users_select ON users FOR SELECT TO app_user
  USING (app.can_view_user(id));
--> statement-breakpoint
CREATE POLICY users_auth_all ON users FOR ALL TO app_auth
  USING (true)
  WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY audit_log_select ON audit_log FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.is_tenant_member(tenant_id));
--> statement-breakpoint
CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION app.audit_log_immutable();