CREATE TYPE "public"."daily_report_status" AS ENUM('draft', 'submitted', 'approved');--> statement-breakpoint
CREATE TABLE "daily_reports" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"report_date" date NOT NULL,
	"weather" text,
	"temperature_celsius" numeric(5, 2),
	"workforce_count" integer DEFAULT 0 NOT NULL,
	"equipment_count" integer DEFAULT 0 NOT NULL,
	"works_executed" text,
	"incidents" text,
	"deliveries" text,
	"notes" text,
	"status" "daily_report_status" DEFAULT 'draft' NOT NULL,
	"prepared_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "daily_reports_counts_ck" CHECK ("daily_reports"."workforce_count" >= 0 and "daily_reports"."equipment_count" >= 0),
	CONSTRAINT "daily_reports_temperature_ck" CHECK ("daily_reports"."temperature_celsius" is null or "daily_reports"."temperature_celsius" between -80 and 80)
);
--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_prepared_by_users_id_fk" FOREIGN KEY ("prepared_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_reports_tenant_project_date_uq" ON "daily_reports" USING btree ("tenant_id","project_id","report_date") WHERE "daily_reports"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_reports_tenant_project_id_uq" ON "daily_reports" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "daily_reports_tenant_project_status_idx" ON "daily_reports" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
ALTER TABLE daily_reports ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE daily_reports FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY daily_reports_select ON daily_reports FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY daily_reports_insert ON daily_reports FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY daily_reports_update ON daily_reports FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON daily_reports TO app_user;--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON daily_reports
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();