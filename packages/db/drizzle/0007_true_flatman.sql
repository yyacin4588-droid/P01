CREATE TYPE "public"."bim_clash_severity" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."bim_clash_status" AS ENUM('open', 'reviewed', 'resolved', 'ignored');--> statement-breakpoint
CREATE TYPE "public"."bim_discipline" AS ENUM('architecture', 'structure', 'mep', 'vrd', 'other');--> statement-breakpoint
CREATE TYPE "public"."bim_model_status" AS ENUM('uploaded', 'processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."bim_point_cloud_status" AS ENUM('uploaded', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."bim_progress_render_status" AS ENUM('processing', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "bim_clashes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"model_a_id" uuid NOT NULL,
	"model_b_id" uuid NOT NULL,
	"element_a_id" uuid NOT NULL,
	"element_b_id" uuid NOT NULL,
	"overlap_volume" numeric(18, 6) NOT NULL,
	"severity" "bim_clash_severity" DEFAULT 'medium' NOT NULL,
	"status" "bim_clash_status" DEFAULT 'open' NOT NULL,
	"snag_id" uuid,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bim_clashes_overlap_ck" CHECK ("bim_clashes"."overlap_volume" >= 0),
	CONSTRAINT "bim_clashes_distinct_elements_ck" CHECK ("bim_clashes"."element_a_id" <> "bim_clashes"."element_b_id")
);
--> statement-breakpoint
CREATE TABLE "bim_element_links" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"element_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "bim_elements" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"building_id" uuid,
	"express_id" integer NOT NULL,
	"global_id" text,
	"ifc_type" text NOT NULL,
	"name" text,
	"storey_express_id" integer,
	"storey_name" text,
	"quantities" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"bounds" jsonb,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bim_elements_express_id_ck" CHECK ("bim_elements"."express_id" > 0)
);
--> statement-breakpoint
CREATE TABLE "bim_models" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"building_id" uuid,
	"file_id" uuid NOT NULL,
	"name" text NOT NULL,
	"discipline" "bim_discipline" DEFAULT 'other' NOT NULL,
	"schema" text,
	"status" "bim_model_status" DEFAULT 'uploaded' NOT NULL,
	"project_name" text,
	"element_count" integer DEFAULT 0 NOT NULL,
	"storey_count" integer DEFAULT 0 NOT NULL,
	"bounds" jsonb,
	"processing_error" text,
	"processed_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bim_models_counts_ck" CHECK ("bim_models"."element_count" >= 0 and "bim_models"."storey_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "bim_point_clouds" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"name" text NOT NULL,
	"format" text NOT NULL,
	"point_count" integer DEFAULT 0 NOT NULL,
	"bounds" jsonb,
	"status" "bim_point_cloud_status" DEFAULT 'uploaded' NOT NULL,
	"error_message" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bim_point_clouds_format_ck" CHECK ("bim_point_clouds"."format" in ('xyz', 'pts')),
	CONSTRAINT "bim_point_clouds_count_ck" CHECK ("bim_point_clouds"."point_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "bim_progress_renders" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"frame_count" integer DEFAULT 0 NOT NULL,
	"file_id" uuid,
	"status" "bim_progress_render_status" DEFAULT 'processing' NOT NULL,
	"error_message" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bim_progress_renders_dates_ck" CHECK ("bim_progress_renders"."end_date" >= "bim_progress_renders"."start_date"),
	CONSTRAINT "bim_progress_renders_frames_ck" CHECK ("bim_progress_renders"."frame_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "bim_elements_tenant_project_id_uq" ON "bim_elements" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_models_tenant_project_id_uq" ON "bim_models" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_model_a_fk" FOREIGN KEY ("tenant_id","project_id","model_a_id") REFERENCES "public"."bim_models"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_model_b_fk" FOREIGN KEY ("tenant_id","project_id","model_b_id") REFERENCES "public"."bim_models"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_element_a_fk" FOREIGN KEY ("tenant_id","project_id","element_a_id") REFERENCES "public"."bim_elements"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_element_b_fk" FOREIGN KEY ("tenant_id","project_id","element_b_id") REFERENCES "public"."bim_elements"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_clashes" ADD CONSTRAINT "bim_clashes_snag_fk" FOREIGN KEY ("tenant_id","project_id","snag_id") REFERENCES "public"."snags"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_element_links" ADD CONSTRAINT "bim_element_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_element_links" ADD CONSTRAINT "bim_element_links_element_fk" FOREIGN KEY ("tenant_id","project_id","element_id") REFERENCES "public"."bim_elements"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_element_links" ADD CONSTRAINT "bim_element_links_activity_fk" FOREIGN KEY ("tenant_id","project_id","activity_id") REFERENCES "public"."schedule_activities"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_elements" ADD CONSTRAINT "bim_elements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_elements" ADD CONSTRAINT "bim_elements_model_fk" FOREIGN KEY ("tenant_id","project_id","model_id") REFERENCES "public"."bim_models"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_elements" ADD CONSTRAINT "bim_elements_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_models" ADD CONSTRAINT "bim_models_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_models" ADD CONSTRAINT "bim_models_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_models" ADD CONSTRAINT "bim_models_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_models" ADD CONSTRAINT "bim_models_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_point_clouds" ADD CONSTRAINT "bim_point_clouds_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_point_clouds" ADD CONSTRAINT "bim_point_clouds_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_point_clouds" ADD CONSTRAINT "bim_point_clouds_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_progress_renders" ADD CONSTRAINT "bim_progress_renders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_progress_renders" ADD CONSTRAINT "bim_progress_renders_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bim_progress_renders" ADD CONSTRAINT "bim_progress_renders_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bim_clashes_tenant_project_pair_uq" ON "bim_clashes" USING btree ("tenant_id","project_id","model_a_id","model_b_id","element_a_id","element_b_id") WHERE "bim_clashes"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "bim_clashes_tenant_project_id_uq" ON "bim_clashes" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "bim_clashes_tenant_project_status_idx" ON "bim_clashes" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "bim_clashes_tenant_project_severity_idx" ON "bim_clashes" USING btree ("tenant_id","project_id","severity");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_element_links_tenant_project_pair_uq" ON "bim_element_links" USING btree ("tenant_id","project_id","element_id","activity_id") WHERE "bim_element_links"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "bim_element_links_tenant_project_id_uq" ON "bim_element_links" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "bim_element_links_tenant_project_activity_idx" ON "bim_element_links" USING btree ("tenant_id","project_id","activity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_elements_tenant_project_model_express_uq" ON "bim_elements" USING btree ("tenant_id","project_id","model_id","express_id");--> statement-breakpoint
CREATE INDEX "bim_elements_tenant_project_model_idx" ON "bim_elements" USING btree ("tenant_id","project_id","model_id");--> statement-breakpoint
CREATE INDEX "bim_elements_tenant_project_type_idx" ON "bim_elements" USING btree ("tenant_id","project_id","ifc_type");--> statement-breakpoint
CREATE INDEX "bim_elements_tenant_project_storey_idx" ON "bim_elements" USING btree ("tenant_id","project_id","storey_express_id");--> statement-breakpoint
CREATE INDEX "bim_elements_tenant_project_global_idx" ON "bim_elements" USING btree ("tenant_id","project_id","global_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_models_tenant_project_file_uq" ON "bim_models" USING btree ("tenant_id","project_id","file_id");--> statement-breakpoint
CREATE INDEX "bim_models_tenant_project_status_idx" ON "bim_models" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE INDEX "bim_models_tenant_project_discipline_idx" ON "bim_models" USING btree ("tenant_id","project_id","discipline");--> statement-breakpoint
CREATE INDEX "bim_models_tenant_project_created_idx" ON "bim_models" USING btree ("tenant_id","project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_point_clouds_tenant_project_file_uq" ON "bim_point_clouds" USING btree ("tenant_id","project_id","file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_point_clouds_tenant_project_id_uq" ON "bim_point_clouds" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "bim_point_clouds_tenant_project_status_idx" ON "bim_point_clouds" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "bim_progress_renders_tenant_project_id_uq" ON "bim_progress_renders" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "bim_progress_renders_tenant_project_status_idx" ON "bim_progress_renders" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_models TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_elements TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_element_links TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_clashes TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_point_clouds TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bim_progress_renders TO app_user;--> statement-breakpoint
ALTER TABLE bim_models ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_models FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_models_select ON bim_models FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_models_insert ON bim_models FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_models_update ON bim_models FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE bim_elements ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_elements FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_elements_select ON bim_elements FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_elements_insert ON bim_elements FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_elements_update ON bim_elements FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE bim_element_links ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_element_links FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_element_links_select ON bim_element_links FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_element_links_insert ON bim_element_links FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_element_links_update ON bim_element_links FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE bim_clashes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_clashes FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_clashes_select ON bim_clashes FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_clashes_insert ON bim_clashes FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_clashes_update ON bim_clashes FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE bim_point_clouds ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_point_clouds FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_point_clouds_select ON bim_point_clouds FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_point_clouds_insert ON bim_point_clouds FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_point_clouds_update ON bim_point_clouds FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE bim_progress_renders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bim_progress_renders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY bim_progress_renders_select ON bim_progress_renders FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_progress_renders_insert ON bim_progress_renders FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY bim_progress_renders_update ON bim_progress_renders FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));