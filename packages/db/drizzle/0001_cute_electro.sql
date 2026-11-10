CREATE TYPE "public"."project_role" AS ENUM('manager', 'engineer', 'supervisor', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('design', 'execution', 'suspended', 'completed', 'closed');--> statement-breakpoint
CREATE TABLE "buildings" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"floor_count" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "buildings_floor_count_ck" CHECK ("buildings"."floor_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "floors" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"level" integer DEFAULT 0 NOT NULL,
	"elevation" numeric(8, 3),
	"area" numeric(14, 4),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "floors_area_ck" CHECK ("floors"."area" is null or "floors"."area" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lots" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"description" text,
	"budget" numeric(18, 4),
	"currency" char(3),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "lots_budget_ck" CHECK ("lots"."budget" is null or "lots"."budget" >= 0),
	CONSTRAINT "lots_currency_ck" CHECK ("lots"."currency" is null or "lots"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "project_memberships" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"project_role" "project_role" DEFAULT 'viewer' NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"client_name" text,
	"client_contact" text,
	"status" "project_status" DEFAULT 'design' NOT NULL,
	"planned_start_date" timestamp with time zone,
	"planned_end_date" timestamp with time zone,
	"budget" numeric(18, 4),
	"currency" char(3) NOT NULL,
	"site_address" text,
	"site_latitude" numeric(9, 6),
	"site_longitude" numeric(9, 6),
	"site_boundary" jsonb,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "projects_currency_ck" CHECK ("projects"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "projects_budget_ck" CHECK ("projects"."budget" is null or "projects"."budget" >= 0),
	CONSTRAINT "projects_latitude_ck" CHECK ("projects"."site_latitude" is null or "projects"."site_latitude" between -90 and 90),
	CONSTRAINT "projects_longitude_ck" CHECK ("projects"."site_longitude" is null or "projects"."site_longitude" between -180 and 180),
	CONSTRAINT "projects_dates_ck" CHECK ("projects"."planned_start_date" is null
          or "projects"."planned_end_date" is null
          or "projects"."planned_end_date" >= "projects"."planned_start_date")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"floor_id" uuid NOT NULL,
	"zone_id" uuid,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"usage" text,
	"area" numeric(14, 4),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "rooms_area_ck" CHECK ("rooms"."area" is null or "rooms"."area" >= 0)
);
--> statement-breakpoint
CREATE TABLE "zones" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"floor_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"usage" text,
	"area" numeric(14, 4),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "zones_area_ck" CHECK ("zones"."area" is null or "zones"."area" >= 0)
);
--> statement-breakpoint
-- Unique indexes backing the composite foreign keys below must exist before the
-- constraints are added, so they are declared ahead of the ALTER TABLE block.
CREATE UNIQUE INDEX "projects_tenant_id_uq" ON "projects" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "buildings_tenant_project_id_uq" ON "buildings" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "floors_tenant_project_id_uq" ON "floors" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "zones_tenant_project_id_uq" ON "zones" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "floors" ADD CONSTRAINT "floors_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "floors" ADD CONSTRAINT "floors_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "floors" ADD CONSTRAINT "floors_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zones" ADD CONSTRAINT "zones_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zones" ADD CONSTRAINT "zones_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zones" ADD CONSTRAINT "zones_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "buildings_tenant_project_code_uq" ON "buildings" USING btree ("tenant_id","project_id",lower("code")) WHERE "buildings"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "buildings_tenant_project_sort_idx" ON "buildings" USING btree ("tenant_id","project_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "floors_tenant_building_code_uq" ON "floors" USING btree ("tenant_id","building_id",lower("code")) WHERE "floors"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "floors_tenant_building_level_idx" ON "floors" USING btree ("tenant_id","building_id","level","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "lots_tenant_project_code_uq" ON "lots" USING btree ("tenant_id","project_id",lower("code")) WHERE "lots"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "lots_tenant_project_sort_idx" ON "lots" USING btree ("tenant_id","project_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "project_memberships_tenant_project_membership_uq" ON "project_memberships" USING btree ("tenant_id","project_id","membership_id");--> statement-breakpoint
CREATE INDEX "project_memberships_tenant_membership_idx" ON "project_memberships" USING btree ("tenant_id","membership_id");--> statement-breakpoint
CREATE INDEX "project_memberships_tenant_project_idx" ON "project_memberships" USING btree ("tenant_id","project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_tenant_code_uq" ON "projects" USING btree ("tenant_id",lower("code")) WHERE "projects"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "projects_tenant_status_idx" ON "projects" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "projects_tenant_created_idx" ON "projects" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_tenant_floor_code_uq" ON "rooms" USING btree ("tenant_id","floor_id",lower("code")) WHERE "rooms"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "rooms_tenant_floor_sort_idx" ON "rooms" USING btree ("tenant_id","floor_id","sort_order");--> statement-breakpoint
CREATE INDEX "rooms_tenant_zone_idx" ON "rooms" USING btree ("tenant_id","zone_id");--> statement-breakpoint
CREATE UNIQUE INDEX "zones_tenant_floor_code_uq" ON "zones" USING btree ("tenant_id","floor_id",lower("code")) WHERE "zones"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "zones_tenant_floor_sort_idx" ON "zones" USING btree ("tenant_id","floor_id","sort_order");
--> statement-breakpoint

-- P1 project-scoped security layer. Tenant isolation stays enforced by RLS on every
-- table; project visibility additionally requires an explicit project membership
-- unless the caller holds project:read_all.
CREATE OR REPLACE FUNCTION app.current_user_has_permission(
  p_tenant_id uuid,
  p_permission text
) RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM memberships m
    JOIN membership_roles mr ON mr.membership_id = m.id AND mr.tenant_id = m.tenant_id
    JOIN role_permissions rp ON rp.role_id = mr.role_id AND rp.tenant_id = m.tenant_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE m.tenant_id = p_tenant_id
      AND m.user_id = app.current_user_id()
      AND m.status = 'active'
      AND m.deleted_at IS NULL
      AND p.key = p_permission
  )
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.can_access_project(
  p_tenant_id uuid,
  p_project_id uuid
) RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT app.current_user_has_permission(p_tenant_id, 'project:read_all')
    OR EXISTS (
      SELECT 1
      FROM project_memberships pm
      JOIN memberships m ON m.id = pm.membership_id AND m.tenant_id = pm.tenant_id
      WHERE pm.tenant_id = p_tenant_id
        AND pm.project_id = p_project_id
        AND m.user_id = app.current_user_id()
        AND m.status = 'active'
        AND m.deleted_at IS NULL
    )
$$;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION app.current_user_has_permission(uuid, text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.can_access_project(uuid, uuid) TO app_user;
--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE ON projects TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON buildings TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON floors TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON zones TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON rooms TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON lots TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON project_memberships TO app_user;
--> statement-breakpoint

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE buildings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE buildings FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE floors ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE floors FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE zones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE zones FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE rooms FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lots ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lots FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE project_memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE project_memberships FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY projects_select ON projects FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
    AND app.can_access_project(tenant_id, id)
  );
--> statement-breakpoint
CREATE POLICY projects_insert ON projects FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
  );
--> statement-breakpoint
CREATE POLICY projects_update ON projects FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
    AND app.can_access_project(tenant_id, id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
    AND app.can_access_project(tenant_id, id)
  );
--> statement-breakpoint

CREATE POLICY buildings_select ON buildings FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY buildings_insert ON buildings FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY buildings_update ON buildings FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint

CREATE POLICY floors_select ON floors FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY floors_insert ON floors FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY floors_update ON floors FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint

CREATE POLICY zones_select ON zones FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY zones_insert ON zones FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY zones_update ON zones FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint

CREATE POLICY rooms_select ON rooms FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY rooms_insert ON rooms FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY rooms_update ON rooms FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint

CREATE POLICY lots_select ON lots FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY lots_insert ON lots FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY lots_update ON lots FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint

CREATE POLICY project_memberships_select ON project_memberships FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
-- Insertion is tenant-scoped only because the creator of a project must be able to
-- bootstrap the first membership before the project becomes visible to them. The API
-- guard requires project:manage_members and the service verifies actor access.
CREATE POLICY project_memberships_insert ON project_memberships FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
  );
--> statement-breakpoint
CREATE POLICY project_memberships_update ON project_memberships FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );
--> statement-breakpoint
CREATE POLICY project_memberships_delete ON project_memberships FOR DELETE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND app.can_access_project(tenant_id, project_id)
  );