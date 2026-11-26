CREATE TYPE "public"."lab_test_result" AS ENUM('pending', 'pass', 'fail');--> statement-breakpoint
CREATE TYPE "public"."lab_test_type" AS ENUM('concrete', 'steel', 'soil', 'other');--> statement-breakpoint
CREATE TABLE "lab_tests" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"test_type" "lab_test_type" DEFAULT 'concrete' NOT NULL,
	"sample_reference" text,
	"sampled_at" timestamp with time zone,
	"tested_at" timestamp with time zone,
	"laboratory_id" uuid,
	"result" "lab_test_result" DEFAULT 'pending' NOT NULL,
	"measurements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"certificate_document_id" uuid,
	"notes" text,
	"building_id" uuid,
	"floor_id" uuid,
	"zone_id" uuid,
	"room_id" uuid,
	"lot_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "lab_tests_dates_ck" CHECK ("lab_tests"."tested_at" is null or "lab_tests"."sampled_at" is null or "lab_tests"."tested_at" >= "lab_tests"."sampled_at")
);
--> statement-breakpoint
ALTER TABLE "snags" ADD COLUMN "stakeholder_id" uuid;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_laboratory_fk" FOREIGN KEY ("tenant_id","laboratory_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_certificate_fk" FOREIGN KEY ("tenant_id","project_id","certificate_document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_room_fk" FOREIGN KEY ("tenant_id","project_id","room_id") REFERENCES "public"."rooms"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lab_tests_tenant_project_reference_uq" ON "lab_tests" USING btree ("tenant_id","project_id",lower("reference")) WHERE "lab_tests"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "lab_tests_tenant_project_id_uq" ON "lab_tests" USING btree ("tenant_id","project_id","id");--> statement-breakpoint
CREATE INDEX "lab_tests_tenant_project_result_idx" ON "lab_tests" USING btree ("tenant_id","project_id","result");--> statement-breakpoint
CREATE INDEX "lab_tests_tenant_project_type_idx" ON "lab_tests" USING btree ("tenant_id","project_id","test_type");--> statement-breakpoint
CREATE INDEX "lab_tests_tenant_project_lot_idx" ON "lab_tests" USING btree ("tenant_id","project_id","lot_id");--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snags_tenant_project_stakeholder_idx" ON "snags" USING btree ("tenant_id","project_id","stakeholder_id");--> statement-breakpoint
ALTER TABLE lab_tests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE lab_tests FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY lab_tests_select ON lab_tests FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY lab_tests_insert ON lab_tests FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY lab_tests_update ON lab_tests FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON lab_tests TO app_user;--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON lab_tests
  FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();