ALTER TABLE "quality_checks" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quality_checks" ADD COLUMN "closed_by" uuid;--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quality_checks_tenant_project_closed_idx" ON "quality_checks" USING btree ("tenant_id","project_id","result","closed_at");