CREATE TABLE "videos" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"visit_id" uuid,
	"observation_id" uuid,
	"snag_id" uuid,
	"quality_check_id" uuid,
	"caption" text,
	"recorded_at" timestamp with time zone,
	"duration_seconds" integer,
	"gps_latitude" numeric(9, 6),
	"gps_longitude" numeric(9, 6),
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "videos_context_ck" CHECK ("videos"."visit_id" is not null
          or "videos"."observation_id" is not null
          or "videos"."snag_id" is not null
          or "videos"."quality_check_id" is not null),
	CONSTRAINT "videos_duration_ck" CHECK ("videos"."duration_seconds" is null or "videos"."duration_seconds" >= 0),
	CONSTRAINT "videos_gps_ck" CHECK (("videos"."gps_latitude" is null or "videos"."gps_latitude" between -90 and 90)
          and ("videos"."gps_longitude" is null or "videos"."gps_longitude" between -180 and 180))
);
--> statement-breakpoint
CREATE TABLE "sync_operations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"client_operation_id" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"action" text NOT NULL,
	"result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_visit_fk" FOREIGN KEY ("tenant_id","project_id","visit_id") REFERENCES "public"."site_visits"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_observation_fk" FOREIGN KEY ("tenant_id","project_id","observation_id") REFERENCES "public"."observations"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_snag_fk" FOREIGN KEY ("tenant_id","project_id","snag_id") REFERENCES "public"."snags"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_quality_check_fk" FOREIGN KEY ("tenant_id","project_id","quality_check_id") REFERENCES "public"."quality_checks"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_operations" ADD CONSTRAINT "sync_operations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "videos_tenant_file_uq" ON "videos" USING btree ("tenant_id","file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "videos_tenant_project_id_uq" ON "videos" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "videos_tenant_project_recorded_idx" ON "videos" USING btree ("tenant_id","project_id","recorded_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_operations_tenant_project_client_uq" ON "sync_operations" USING btree ("tenant_id","project_id","client_operation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_operations_tenant_project_id_uq" ON "sync_operations" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "sync_operations_tenant_project_entity_idx" ON "sync_operations" USING btree ("tenant_id","project_id","entity","entity_id");--> statement-breakpoint
ALTER TABLE videos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE videos FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY videos_select ON videos FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY videos_insert ON videos FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY videos_update ON videos FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON videos TO app_user;--> statement-breakpoint
ALTER TABLE sync_operations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE sync_operations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY sync_operations_select ON sync_operations FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY sync_operations_insert ON sync_operations FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT ON sync_operations TO app_user;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;--> statement-breakpoint
DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND c.column_name = 'updated_at'
      AND t.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', target.table_name);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at()',
      target.table_name
    );
  END LOOP;
END;
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.touch_updated_at() TO app_user, app_auth;
