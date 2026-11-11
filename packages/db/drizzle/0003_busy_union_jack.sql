CREATE TYPE "public"."decision_status" AS ENUM('open', 'in_progress', 'done', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."meeting_status" AS ENUM('scheduled', 'held', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."meeting_type" AS ENUM('coordination', 'site', 'technical', 'steering', 'other');
--> statement-breakpoint
CREATE TYPE "public"."task_priority" AS ENUM('low', 'medium', 'high', 'critical');
--> statement-breakpoint
CREATE TYPE "public"."task_source" AS ENUM('manual', 'decision', 'snag', 'observation', 'quality_check', 'meeting');
--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('todo', 'in_progress', 'blocked', 'done', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."correspondence_direction" AS ENUM('incoming', 'outgoing');
--> statement-breakpoint
CREATE TYPE "public"."document_confidentiality" AS ENUM('internal', 'restricted', 'confidential');
--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('draft', 'in_review', 'approved', 'rejected', 'superseded', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('plan', 'report', 'minutes', 'correspondence', 'technical_sheet', 'notice', 'certificate', 'calculation_note', 'administrative', 'contractual', 'other');
--> statement-breakpoint
CREATE TYPE "public"."file_scan_status" AS ENUM('pending_upload', 'pending_scan', 'clean', 'infected', 'failed');
--> statement-breakpoint
CREATE TYPE "public"."visa_decision" AS ENUM('approved', 'rejected', 'approved_with_comments');
--> statement-breakpoint
CREATE TYPE "public"."observation_severity" AS ENUM('low', 'medium', 'high', 'critical');
--> statement-breakpoint
CREATE TYPE "public"."observation_status" AS ENUM('open', 'in_progress', 'resolved', 'closed');
--> statement-breakpoint
CREATE TYPE "public"."photo_role" AS ENUM('evidence', 'proof');
--> statement-breakpoint
CREATE TYPE "public"."quality_check_result" AS ENUM('pending', 'pass', 'fail', 'partial');
--> statement-breakpoint
CREATE TYPE "public"."quality_check_status" AS ENUM('planned', 'completed', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."snag_priority" AS ENUM('low', 'medium', 'high', 'critical');
--> statement-breakpoint
CREATE TYPE "public"."snag_status" AS ENUM('open', 'raised', 'verified', 'closed');
--> statement-breakpoint
CREATE TYPE "public"."visit_status" AS ENUM('planned', 'completed', 'cancelled');
--> statement-breakpoint
CREATE TABLE "decisions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"meeting_id" uuid,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "decision_status" DEFAULT 'open' NOT NULL,
	"owner_id" uuid,
	"due_date" timestamp with time zone,
	"decided_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "meetings" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"type" "meeting_type" DEFAULT 'coordination' NOT NULL,
	"status" "meeting_status" DEFAULT 'scheduled' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"location" text,
	"agenda" text,
	"attendees" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"minutes_document_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "task_status" DEFAULT 'todo' NOT NULL,
	"priority" "task_priority" DEFAULT 'medium' NOT NULL,
	"assignee_id" uuid,
	"due_date" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"source" "task_source" DEFAULT 'manual' NOT NULL,
	"source_id" uuid,
	"meeting_id" uuid,
	"decision_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "tasks_completion_ck" CHECK (("tasks"."status" = 'done' and "tasks"."completed_at" is not null)
          or ("tasks"."status" <> 'done' and "tasks"."completed_at" is null))
);
--> statement-breakpoint
CREATE TABLE "document_versions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"revision" text NOT NULL,
	"notes" text,
	"is_current" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "document_visas" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"document_version_id" uuid NOT NULL,
	"decision" "visa_decision" NOT NULL,
	"comment" text,
	"file_checksum_sha256" char(64),
	"decided_by" uuid,
	"decided_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "document_visas_checksum_ck" CHECK ("document_visas"."file_checksum_sha256" is null or "document_visas"."file_checksum_sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" "document_type" DEFAULT 'other' NOT NULL,
	"status" "document_status" DEFAULT 'draft' NOT NULL,
	"confidentiality" "document_confidentiality" DEFAULT 'internal' NOT NULL,
	"discipline" text,
	"category" text,
	"plan_type" text,
	"direction" "correspondence_direction",
	"counterparty" text,
	"reference" text,
	"correspondence_date" timestamp with time zone,
	"building_id" uuid,
	"lot_id" uuid,
	"issued_at" timestamp with time zone,
	"current_version_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "documents_direction_ck" CHECK ("documents"."type" <> 'correspondence' or "documents"."direction" is not null)
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"checksum_sha256" char(64),
	"scan_status" "file_scan_status" DEFAULT 'pending_upload' NOT NULL,
	"scan_message" text,
	"scanned_at" timestamp with time zone,
	"uploaded_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "files_size_bytes_ck" CHECK ("files"."size_bytes" > 0),
	CONSTRAINT "files_checksum_ck" CHECK ("files"."checksum_sha256" is null or "files"."checksum_sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "observations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"visit_id" uuid,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"severity" "observation_severity" DEFAULT 'medium' NOT NULL,
	"status" "observation_status" DEFAULT 'open' NOT NULL,
	"building_id" uuid,
	"floor_id" uuid,
	"zone_id" uuid,
	"room_id" uuid,
	"lot_id" uuid,
	"assigned_to" uuid,
	"due_date" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"visit_id" uuid,
	"observation_id" uuid,
	"snag_id" uuid,
	"quality_check_id" uuid,
	"role" "photo_role" DEFAULT 'evidence' NOT NULL,
	"caption" text,
	"taken_at" timestamp with time zone,
	"gps_latitude" numeric(9, 6),
	"gps_longitude" numeric(9, 6),
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "photos_context_ck" CHECK ("photos"."visit_id" is not null
          or "photos"."observation_id" is not null
          or "photos"."snag_id" is not null
          or "photos"."quality_check_id" is not null),
	CONSTRAINT "photos_gps_ck" CHECK (("photos"."gps_latitude" is null or "photos"."gps_latitude" between -90 and 90)
          and ("photos"."gps_longitude" is null or "photos"."gps_longitude" between -180 and 180))
);
--> statement-breakpoint
CREATE TABLE "quality_checks" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"checklist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"result" "quality_check_result" DEFAULT 'pending' NOT NULL,
	"status" "quality_check_status" DEFAULT 'planned' NOT NULL,
	"checked_at" timestamp with time zone,
	"inspector_id" uuid,
	"building_id" uuid,
	"floor_id" uuid,
	"zone_id" uuid,
	"room_id" uuid,
	"lot_id" uuid,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "site_visits" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"purpose" text,
	"visit_date" timestamp with time zone NOT NULL,
	"weather" text,
	"attendees" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"status" "visit_status" DEFAULT 'planned' NOT NULL,
	"report_document_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "snags" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"observation_id" uuid,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"priority" "snag_priority" DEFAULT 'medium' NOT NULL,
	"status" "snag_status" DEFAULT 'open' NOT NULL,
	"building_id" uuid,
	"floor_id" uuid,
	"zone_id" uuid,
	"room_id" uuid,
	"lot_id" uuid,
	"assigned_to" uuid,
	"due_date" timestamp with time zone,
	"raised_at" timestamp with time zone,
	"raised_by" uuid,
	"verified_at" timestamp with time zone,
	"verified_by" uuid,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "decisions_tenant_project_reference_uq" ON "decisions" USING btree ("tenant_id","project_id",lower("reference")) WHERE "decisions"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "decisions_tenant_project_id_uq" ON "decisions" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "decisions_tenant_project_status_idx" ON "decisions" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "decisions_tenant_project_meeting_idx" ON "decisions" USING btree ("tenant_id","project_id","meeting_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_tenant_project_reference_uq" ON "meetings" USING btree ("tenant_id","project_id",lower("reference")) WHERE "meetings"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_tenant_project_id_uq" ON "meetings" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "meetings_tenant_project_date_idx" ON "meetings" USING btree ("tenant_id","project_id","scheduled_at");
--> statement-breakpoint
CREATE INDEX "meetings_tenant_project_status_idx" ON "meetings" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_tenant_project_reference_uq" ON "tasks" USING btree ("tenant_id","project_id",lower("reference")) WHERE "tasks"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_tenant_project_id_uq" ON "tasks" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "tasks_tenant_project_status_idx" ON "tasks" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "tasks_tenant_project_assignee_idx" ON "tasks" USING btree ("tenant_id","project_id","assignee_id");
--> statement-breakpoint
CREATE INDEX "tasks_tenant_project_due_idx" ON "tasks" USING btree ("tenant_id","project_id","due_date");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_versions_tenant_project_id_uq" ON "document_versions" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_versions_tenant_file_uq" ON "document_versions" USING btree ("tenant_id","file_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_versions_tenant_document_revision_uq" ON "document_versions" USING btree ("tenant_id","document_id",lower("revision")) WHERE "document_versions"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "document_versions_current_uq" ON "document_versions" USING btree ("tenant_id","document_id") WHERE "document_versions"."is_current" and "document_versions"."deleted_at" is null;
--> statement-breakpoint
CREATE INDEX "document_versions_tenant_document_idx" ON "document_versions" USING btree ("tenant_id","document_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "document_visas_tenant_version_uq" ON "document_visas" USING btree ("tenant_id","document_version_id");
--> statement-breakpoint
CREATE INDEX "document_visas_tenant_document_idx" ON "document_visas" USING btree ("tenant_id","project_id","document_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "documents_tenant_project_code_uq" ON "documents" USING btree ("tenant_id","project_id",lower("code")) WHERE "documents"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "documents_tenant_project_id_uq" ON "documents" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "documents_tenant_project_type_idx" ON "documents" USING btree ("tenant_id","project_id","type");
--> statement-breakpoint
CREATE INDEX "documents_tenant_project_status_idx" ON "documents" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "documents_tenant_project_created_idx" ON "documents" USING btree ("tenant_id","project_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "files_tenant_storage_key_uq" ON "files" USING btree ("tenant_id","storage_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "files_tenant_project_id_uq" ON "files" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "files_tenant_project_scan_idx" ON "files" USING btree ("tenant_id","project_id","scan_status");
--> statement-breakpoint
CREATE INDEX "files_tenant_project_created_idx" ON "files" USING btree ("tenant_id","project_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "observations_tenant_project_reference_uq" ON "observations" USING btree ("tenant_id","project_id",lower("reference")) WHERE "observations"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "observations_tenant_project_id_uq" ON "observations" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "observations_tenant_project_status_idx" ON "observations" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "observations_tenant_project_severity_idx" ON "observations" USING btree ("tenant_id","project_id","severity");
--> statement-breakpoint
CREATE INDEX "observations_tenant_project_due_idx" ON "observations" USING btree ("tenant_id","project_id","due_date");
--> statement-breakpoint
CREATE UNIQUE INDEX "photos_tenant_file_uq" ON "photos" USING btree ("tenant_id","file_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "photos_tenant_project_id_uq" ON "photos" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "photos_tenant_project_visit_idx" ON "photos" USING btree ("tenant_id","project_id","visit_id");
--> statement-breakpoint
CREATE INDEX "photos_tenant_project_observation_idx" ON "photos" USING btree ("tenant_id","project_id","observation_id");
--> statement-breakpoint
CREATE INDEX "photos_tenant_project_snag_idx" ON "photos" USING btree ("tenant_id","project_id","snag_id");
--> statement-breakpoint
CREATE INDEX "photos_tenant_project_quality_idx" ON "photos" USING btree ("tenant_id","project_id","quality_check_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "quality_checks_tenant_project_reference_uq" ON "quality_checks" USING btree ("tenant_id","project_id",lower("reference")) WHERE "quality_checks"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "quality_checks_tenant_project_id_uq" ON "quality_checks" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "quality_checks_tenant_project_status_idx" ON "quality_checks" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "quality_checks_tenant_project_result_idx" ON "quality_checks" USING btree ("tenant_id","project_id","result");
--> statement-breakpoint
CREATE UNIQUE INDEX "site_visits_tenant_project_reference_uq" ON "site_visits" USING btree ("tenant_id","project_id",lower("reference")) WHERE "site_visits"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "site_visits_tenant_project_id_uq" ON "site_visits" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "site_visits_tenant_project_date_idx" ON "site_visits" USING btree ("tenant_id","project_id","visit_date");
--> statement-breakpoint
CREATE INDEX "site_visits_tenant_project_status_idx" ON "site_visits" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "snags_tenant_project_reference_uq" ON "snags" USING btree ("tenant_id","project_id",lower("reference")) WHERE "snags"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "snags_tenant_project_id_uq" ON "snags" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE INDEX "snags_tenant_project_status_idx" ON "snags" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "snags_tenant_project_priority_idx" ON "snags" USING btree ("tenant_id","project_id","priority");
--> statement-breakpoint
CREATE INDEX "snags_tenant_project_due_idx" ON "snags" USING btree ("tenant_id","project_id","due_date");
--> statement-breakpoint
CREATE INDEX "snags_tenant_project_lot_idx" ON "snags" USING btree ("tenant_id","project_id","lot_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "lots_tenant_project_id_uq" ON "lots" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_tenant_project_id_uq" ON "rooms" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_meeting_fk" FOREIGN KEY ("tenant_id","project_id","meeting_id") REFERENCES "public"."meetings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_meeting_fk" FOREIGN KEY ("tenant_id","project_id","meeting_id") REFERENCES "public"."meetings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_decision_fk" FOREIGN KEY ("tenant_id","project_id","decision_id") REFERENCES "public"."decisions"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_fk" FOREIGN KEY ("tenant_id","project_id","document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_visas" ADD CONSTRAINT "document_visas_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_visas" ADD CONSTRAINT "document_visas_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_visas" ADD CONSTRAINT "document_visas_document_fk" FOREIGN KEY ("tenant_id","project_id","document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_visas" ADD CONSTRAINT "document_visas_version_fk" FOREIGN KEY ("tenant_id","project_id","document_version_id") REFERENCES "public"."document_versions"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_visit_fk" FOREIGN KEY ("tenant_id","project_id","visit_id") REFERENCES "public"."site_visits"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_room_fk" FOREIGN KEY ("tenant_id","project_id","room_id") REFERENCES "public"."rooms"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_file_fk" FOREIGN KEY ("tenant_id","project_id","file_id") REFERENCES "public"."files"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_visit_fk" FOREIGN KEY ("tenant_id","project_id","visit_id") REFERENCES "public"."site_visits"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_observation_fk" FOREIGN KEY ("tenant_id","project_id","observation_id") REFERENCES "public"."observations"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_snag_fk" FOREIGN KEY ("tenant_id","project_id","snag_id") REFERENCES "public"."snags"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_quality_check_fk" FOREIGN KEY ("tenant_id","project_id","quality_check_id") REFERENCES "public"."quality_checks"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_inspector_id_users_id_fk" FOREIGN KEY ("inspector_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_room_fk" FOREIGN KEY ("tenant_id","project_id","room_id") REFERENCES "public"."rooms"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_raised_by_users_id_fk" FOREIGN KEY ("raised_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_observation_fk" FOREIGN KEY ("tenant_id","project_id","observation_id") REFERENCES "public"."observations"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_zone_fk" FOREIGN KEY ("tenant_id","project_id","zone_id") REFERENCES "public"."zones"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_room_fk" FOREIGN KEY ("tenant_id","project_id","room_id") REFERENCES "public"."rooms"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "snags" ADD CONSTRAINT "snags_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
-- P2 document and field collaboration layer. Every table is tenant-scoped and
-- project-scoped through app.can_access_project so RLS remains fail-closed even
-- when a caller guesses a project identifier.
ALTER TABLE "documents" ADD CONSTRAINT "documents_current_version_fk" FOREIGN KEY ("tenant_id","project_id","current_version_id") REFERENCES "public"."document_versions"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_report_document_fk" FOREIGN KEY ("tenant_id","project_id","report_document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_minutes_document_fk" FOREIGN KEY ("tenant_id","project_id","minutes_document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON files TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documents TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON document_versions TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT ON document_visas TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON site_visits TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON observations TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON snags TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON quality_checks TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON photos TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON meetings TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON decisions TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON tasks TO app_user;
--> statement-breakpoint
ALTER TABLE files ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE files FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documents FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE document_versions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE document_versions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE document_visas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE document_visas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE site_visits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE site_visits FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE observations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE observations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE snags ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE snags FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE quality_checks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE quality_checks FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE photos FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE meetings FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE decisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE decisions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY files_select ON files FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY files_insert ON files FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY files_update ON files FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY documents_select ON documents FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY documents_insert ON documents FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY documents_update ON documents FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY document_versions_select ON document_versions FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY document_versions_insert ON document_versions FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY document_versions_update ON document_versions FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY document_visas_select ON document_visas FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY document_visas_insert ON document_visas FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY site_visits_select ON site_visits FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY site_visits_insert ON site_visits FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY site_visits_update ON site_visits FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY observations_select ON observations FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY observations_insert ON observations FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY observations_update ON observations FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY snags_select ON snags FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY snags_insert ON snags FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY snags_update ON snags FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY quality_checks_select ON quality_checks FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY quality_checks_insert ON quality_checks FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY quality_checks_update ON quality_checks FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY photos_select ON photos FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY photos_insert ON photos FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY photos_update ON photos FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY meetings_select ON meetings FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY meetings_insert ON meetings FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY meetings_update ON meetings FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY decisions_select ON decisions FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY decisions_insert ON decisions FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY decisions_update ON decisions FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY tasks_select ON tasks FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY tasks_insert ON tasks FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY tasks_update ON tasks FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
