CREATE TYPE "public"."acceptance_status" AS ENUM('planned', 'in_progress', 'passed', 'with_reservations', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."acceptance_type" AS ENUM('partial', 'provisional', 'final');--> statement-breakpoint
CREATE TYPE "public"."library_category" AS ENUM('standard', 'dtr', 'regulation', 'guide', 'material', 'detail', 'control_sheet', 'pv_template', 'report_template', 'technical_solution', 'feedback');--> statement-breakpoint
CREATE TYPE "public"."library_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."maintenance_status" AS ENUM('planned', 'in_progress', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."maintenance_type" AS ENUM('preventive', 'corrective');--> statement-breakpoint
CREATE TYPE "public"."warranty_status" AS ENUM('active', 'expired', 'claimed');--> statement-breakpoint
CREATE TYPE "public"."warranty_type" AS ENUM('perfect_completion', 'good_operation', 'decennial', 'maintenance');--> statement-breakpoint
CREATE TABLE "acceptance_snags" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"acceptance_id" uuid NOT NULL,
	"snag_id" uuid NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "acceptances" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"type" "acceptance_type" DEFAULT 'provisional' NOT NULL,
	"status" "acceptance_status" DEFAULT 'planned' NOT NULL,
	"building_id" uuid,
	"zone_id" uuid,
	"lot_id" uuid,
	"planned_date" timestamp with time zone,
	"actual_date" timestamp with time zone,
	"participants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"protocol_document_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "acceptances_tenant_project_id_uq" ON "acceptances" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "library_resources" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"reference" text,
	"category" "library_category" DEFAULT 'guide' NOT NULL,
	"status" "library_status" DEFAULT 'published' NOT NULL,
	"issuer" text,
	"version" text,
	"language" char(2) DEFAULT 'fr' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"file_id" uuid,
	"external_url" text,
	"published_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "library_resources_language_ck" CHECK ("library_resources"."language" ~ '^(ar|fr|en)$')
);
--> statement-breakpoint
CREATE TABLE "maintenance_interventions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"type" "maintenance_type" DEFAULT 'corrective' NOT NULL,
	"status" "maintenance_status" DEFAULT 'planned' NOT NULL,
	"building_id" uuid,
	"lot_id" uuid,
	"equipment_id" uuid,
	"scheduled_date" timestamp with time zone,
	"completed_date" timestamp with time zone,
	"technician" text,
	"assigned_to" uuid,
	"cost" numeric(18, 4) DEFAULT '0' NOT NULL,
	"currency" char(3) NOT NULL,
	"description" text,
	"report_document_id" uuid,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "maintenance_interventions_cost_ck" CHECK ("maintenance_interventions"."cost" >= 0),
	CONSTRAINT "maintenance_interventions_currency_ck" CHECK ("maintenance_interventions"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "warranties" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"type" "warranty_type" DEFAULT 'perfect_completion' NOT NULL,
	"status" "warranty_status" DEFAULT 'active' NOT NULL,
	"building_id" uuid,
	"lot_id" uuid,
	"equipment_id" uuid,
	"stakeholder_id" uuid,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"document_id" uuid,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "warranties_period_ck" CHECK ("warranties"."end_date" >= "warranties"."start_date")
);
--> statement-breakpoint
ALTER TABLE "acceptance_snags" ADD CONSTRAINT "acceptance_snags_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptance_snags" ADD CONSTRAINT "acceptance_snags_acceptance_fk" FOREIGN KEY ("tenant_id","project_id","acceptance_id") REFERENCES "public"."acceptances"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptance_snags" ADD CONSTRAINT "acceptance_snags_snag_fk" FOREIGN KEY ("tenant_id","project_id","snag_id") REFERENCES "public"."snags"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acceptances" ADD CONSTRAINT "acceptances_protocol_document_fk" FOREIGN KEY ("tenant_id","project_id","protocol_document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_equipment_fk" FOREIGN KEY ("tenant_id","project_id","equipment_id") REFERENCES "public"."equipment"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_report_document_fk" FOREIGN KEY ("tenant_id","project_id","report_document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_equipment_fk" FOREIGN KEY ("tenant_id","project_id","equipment_id") REFERENCES "public"."equipment"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_document_fk" FOREIGN KEY ("tenant_id","project_id","document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "acceptance_snags_tenant_acceptance_snag_uq" ON "acceptance_snags" USING btree ("tenant_id","acceptance_id","snag_id");--> statement-breakpoint
CREATE INDEX "acceptance_snags_tenant_project_idx" ON "acceptance_snags" USING btree ("tenant_id","project_id","acceptance_id");--> statement-breakpoint
CREATE UNIQUE INDEX "acceptances_tenant_project_reference_uq" ON "acceptances" USING btree ("tenant_id","project_id",lower("reference")) WHERE "acceptances"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "acceptances_tenant_project_status_idx" ON "acceptances" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "acceptances_tenant_project_planned_idx" ON "acceptances" USING btree ("tenant_id","project_id","planned_date");--> statement-breakpoint
CREATE UNIQUE INDEX "api_keys_prefix_uq" ON "api_keys" USING btree ("prefix");--> statement-breakpoint
CREATE UNIQUE INDEX "api_keys_tenant_id_uq" ON "api_keys" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE INDEX "api_keys_tenant_created_idx" ON "api_keys" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "library_resources_tenant_project_id_uq" ON "library_resources" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "library_resources_tenant_project_category_idx" ON "library_resources" USING btree ("tenant_id","project_id","category");--> statement-breakpoint
CREATE INDEX "library_resources_tenant_project_status_idx" ON "library_resources" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "library_resources_tenant_project_title_idx" ON "library_resources" USING btree ("tenant_id","project_id","title");--> statement-breakpoint
CREATE UNIQUE INDEX "maintenance_interventions_tenant_project_reference_uq" ON "maintenance_interventions" USING btree ("tenant_id","project_id",lower("reference")) WHERE "maintenance_interventions"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "maintenance_interventions_tenant_project_id_uq" ON "maintenance_interventions" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "maintenance_interventions_tenant_project_status_idx" ON "maintenance_interventions" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "maintenance_interventions_tenant_project_scheduled_idx" ON "maintenance_interventions" USING btree ("tenant_id","project_id","scheduled_date");--> statement-breakpoint
CREATE UNIQUE INDEX "warranties_tenant_project_reference_uq" ON "warranties" USING btree ("tenant_id","project_id",lower("reference")) WHERE "warranties"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "warranties_tenant_project_id_uq" ON "warranties" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "warranties_tenant_project_status_idx" ON "warranties" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "warranties_tenant_project_end_idx" ON "warranties" USING btree ("tenant_id","project_id","end_date");
ALTER TABLE acceptances ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE acceptances FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY acceptances_select ON acceptances FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY acceptances_insert ON acceptances FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY acceptances_update ON acceptances FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON acceptances TO app_user;--> statement-breakpoint
ALTER TABLE acceptance_snags ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE acceptance_snags FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY acceptance_snags_select ON acceptance_snags FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY acceptance_snags_insert ON acceptance_snags FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY acceptance_snags_update ON acceptance_snags FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY acceptance_snags_delete ON acceptance_snags FOR DELETE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON acceptance_snags TO app_user;--> statement-breakpoint
ALTER TABLE warranties ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE warranties FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY warranties_select ON warranties FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY warranties_insert ON warranties FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY warranties_update ON warranties FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON warranties TO app_user;--> statement-breakpoint
ALTER TABLE maintenance_interventions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE maintenance_interventions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY maintenance_interventions_select ON maintenance_interventions FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY maintenance_interventions_insert ON maintenance_interventions FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY maintenance_interventions_update ON maintenance_interventions FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON maintenance_interventions TO app_user;--> statement-breakpoint
ALTER TABLE library_resources ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE library_resources FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY library_resources_select ON library_resources FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY library_resources_insert ON library_resources FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY library_resources_update ON library_resources FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON library_resources TO app_user;--> statement-breakpoint
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE api_keys FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY api_keys_select ON api_keys FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY api_keys_insert ON api_keys FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY api_keys_update ON api_keys FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON api_keys TO app_user;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.resolve_api_key(p_key_hash text)
RETURNS TABLE (
  api_key_id uuid,
  tenant_id uuid,
  created_by uuid,
  scopes jsonb,
  expires_at timestamp with time zone,
  revoked_at timestamp with time zone
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT k.id, k.tenant_id, k.created_by, k.scopes, k.expires_at, k.revoked_at
  FROM public.api_keys k
  WHERE k.key_hash = p_key_hash AND k.deleted_at IS NULL
  LIMIT 1;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.resolve_api_key(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.resolve_api_key(text) TO app_user;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.touch_api_key(p_api_key_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.api_keys SET last_used_at = now() WHERE id = p_api_key_id;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.touch_api_key(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.touch_api_key(uuid) TO app_user;--> statement-breakpoint

