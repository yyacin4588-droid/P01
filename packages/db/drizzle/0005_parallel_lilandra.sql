CREATE TYPE "public"."certification_status" AS ENUM('draft', 'submitted', 'verified', 'rejected', 'certified');
--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('draft', 'received', 'approved', 'paid', 'disputed', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('bank_transfer', 'cheque', 'cash', 'other');
--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'completed', 'failed');
--> statement-breakpoint
CREATE TYPE "public"."penalty_status" AS ENUM('draft', 'applied', 'waived');
--> statement-breakpoint
CREATE TYPE "public"."retention_status" AS ENUM('held', 'released');
--> statement-breakpoint
CREATE TYPE "public"."statement_status" AS ENUM('draft', 'submitted', 'approved', 'paid', 'rejected');
--> statement-breakpoint
CREATE TYPE "public"."contract_status" AS ENUM('draft', 'active', 'suspended', 'completed', 'terminated');
--> statement-breakpoint
CREATE TYPE "public"."contract_type" AS ENUM('works', 'services', 'supply', 'consultancy');
--> statement-breakpoint
CREATE TYPE "public"."stakeholder_type" AS ENUM('client', 'bet', 'contractor', 'subcontractor', 'supplier', 'laboratory', 'control_body', 'partner');
--> statement-breakpoint
CREATE TYPE "public"."dependency_type" AS ENUM('FS', 'SS', 'FF', 'SF');
--> statement-breakpoint
CREATE TYPE "public"."schedule_activity_status" AS ENUM('not_started', 'in_progress', 'completed', 'delayed', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."equipment_ownership" AS ENUM('owned', 'rented');
--> statement-breakpoint
CREATE TYPE "public"."equipment_status" AS ENUM('available', 'in_use', 'maintenance', 'out_of_service');
--> statement-breakpoint
CREATE TYPE "public"."stock_movement_type" AS ENUM('in', 'out', 'adjustment', 'waste');
--> statement-breakpoint
CREATE TYPE "public"."workforce_status" AS ENUM('planned', 'active', 'demobilized');
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"stakeholder_id" uuid NOT NULL,
	"statement_id" uuid,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"invoice_date" timestamp with time zone NOT NULL,
	"due_date" timestamp with time zone,
	"amount" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"status" "invoice_status" DEFAULT 'received' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "invoices_amount_ck" CHECK ("invoices"."amount" > 0),
	CONSTRAINT "invoices_currency_ck" CHECK ("invoices"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"payment_date" timestamp with time zone NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"method" "payment_method" DEFAULT 'bank_transfer' NOT NULL,
	"status" "payment_status" DEFAULT 'completed' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "payments_amount_ck" CHECK ("payments"."amount" > 0),
	CONSTRAINT "payments_currency_ck" CHECK ("payments"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "penalties" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"contract_id" uuid,
	"stakeholder_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"reason" text NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"applied_date" timestamp with time zone NOT NULL,
	"status" "penalty_status" DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "penalties_amount_ck" CHECK ("penalties"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "progress_statement_lines" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"statement_id" uuid NOT NULL,
	"certification_id" uuid NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "progress_statement_lines_amount_ck" CHECK ("progress_statement_lines"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "progress_statements" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"status" "statement_status" DEFAULT 'draft' NOT NULL,
	"total_work" numeric(18, 4) DEFAULT '0' NOT NULL,
	"retention_rate" numeric(5, 2) DEFAULT '5' NOT NULL,
	"retention_amount" numeric(18, 4) DEFAULT '0' NOT NULL,
	"discount_amount" numeric(18, 4) DEFAULT '0' NOT NULL,
	"net_amount" numeric(18, 4) DEFAULT '0' NOT NULL,
	"currency" char(3) DEFAULT 'MAD' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "progress_statements_dates_ck" CHECK ("progress_statements"."period_end" >= "progress_statements"."period_start"),
	CONSTRAINT "progress_statements_retention_rate_ck" CHECK ("progress_statements"."retention_rate" >= 0 and "progress_statements"."retention_rate" <= 100),
	CONSTRAINT "progress_statements_total_ck" CHECK ("progress_statements"."total_work" >= 0),
	CONSTRAINT "progress_statements_net_ck" CHECK ("progress_statements"."net_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quantities" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"lot_id" uuid,
	"code" text NOT NULL,
	"description" text NOT NULL,
	"unit" text NOT NULL,
	"contract_quantity" numeric(18, 4) NOT NULL,
	"unit_price" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"executed_quantity" numeric(18, 4) DEFAULT '0' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "quantities_contract_quantity_ck" CHECK ("quantities"."contract_quantity" > 0),
	CONSTRAINT "quantities_unit_price_ck" CHECK ("quantities"."unit_price" >= 0),
	CONSTRAINT "quantities_executed_quantity_ck" CHECK ("quantities"."executed_quantity" >= 0),
	CONSTRAINT "quantities_currency_ck" CHECK ("quantities"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "retentions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"statement_id" uuid NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"status" "retention_status" DEFAULT 'held' NOT NULL,
	"released_at" timestamp with time zone,
	"released_by" uuid,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "retentions_amount_ck" CHECK ("retentions"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "work_certification_lines" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"certification_id" uuid NOT NULL,
	"quantity_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	"unit_price" numeric(18, 4) NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_certification_lines_quantity_ck" CHECK ("work_certification_lines"."quantity" > 0),
	CONSTRAINT "work_certification_lines_amount_ck" CHECK ("work_certification_lines"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "work_certifications" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"lot_id" uuid,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"status" "certification_status" DEFAULT 'draft' NOT NULL,
	"total_amount" numeric(18, 4) DEFAULT '0' NOT NULL,
	"currency" char(3) DEFAULT 'MAD' NOT NULL,
	"submitted_by" uuid,
	"verified_by" uuid,
	"verified_at" timestamp with time zone,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "work_certifications_dates_ck" CHECK ("work_certifications"."period_end" >= "work_certifications"."period_start"),
	CONSTRAINT "work_certifications_total_ck" CHECK ("work_certifications"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"stakeholder_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"title" text NOT NULL,
	"type" "contract_type" DEFAULT 'works' NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"currency" char(3) NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone,
	"signed_at" timestamp with time zone,
	"status" "contract_status" DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "contracts_amount_ck" CHECK ("contracts"."amount" >= 0),
	CONSTRAINT "contracts_currency_ck" CHECK ("contracts"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "contracts_dates_ck" CHECK ("contracts"."end_date" is null or "contracts"."end_date" >= "contracts"."start_date")
);
--> statement-breakpoint
CREATE TABLE "stakeholders" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"type" "stakeholder_type" DEFAULT 'contractor' NOT NULL,
	"legal_id" text,
	"contact_name" text,
	"email" text,
	"phone" text,
	"address" text,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "schedule_activities" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"parent_id" uuid,
	"lot_id" uuid,
	"building_id" uuid,
	"floor_id" uuid,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"progress" numeric(5, 2) DEFAULT '0' NOT NULL,
	"status" "schedule_activity_status" DEFAULT 'not_started' NOT NULL,
	"is_milestone" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "schedule_activities_dates_ck" CHECK ("schedule_activities"."end_date" >= "schedule_activities"."start_date"),
	CONSTRAINT "schedule_activities_progress_ck" CHECK ("schedule_activities"."progress" >= 0 and "schedule_activities"."progress" <= 100)
);
--> statement-breakpoint
CREATE TABLE "schedule_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"predecessor_id" uuid NOT NULL,
	"successor_id" uuid NOT NULL,
	"type" "dependency_type" DEFAULT 'FS' NOT NULL,
	"lag_days" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_dependencies_not_self_ck" CHECK ("schedule_dependencies"."predecessor_id" <> "schedule_dependencies"."successor_id")
);
--> statement-breakpoint
CREATE TABLE "equipment" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"status" "equipment_status" DEFAULT 'available' NOT NULL,
	"ownership" "equipment_ownership" DEFAULT 'owned' NOT NULL,
	"location" text,
	"daily_cost" numeric(18, 4) DEFAULT '0' NOT NULL,
	"currency" char(3) NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "equipment_daily_cost_ck" CHECK ("equipment"."daily_cost" >= 0),
	CONSTRAINT "equipment_currency_ck" CHECK ("equipment"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "materials" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"specification" text,
	"unit_cost" numeric(18, 4) DEFAULT '0' NOT NULL,
	"currency" char(3) NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "materials_unit_cost_ck" CHECK ("materials"."unit_cost" >= 0),
	CONSTRAINT "materials_currency_ck" CHECK ("materials"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "stock_items" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"material_id" uuid NOT NULL,
	"location" text,
	"quantity" numeric(18, 4) DEFAULT '0' NOT NULL,
	"min_quantity" numeric(18, 4) DEFAULT '0' NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "stock_items_quantity_ck" CHECK ("stock_items"."quantity" >= 0),
	CONSTRAINT "stock_items_min_quantity_ck" CHECK ("stock_items"."min_quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"stock_item_id" uuid NOT NULL,
	"type" "stock_movement_type" NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	"reference" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_quantity_ck" CHECK ("stock_movements"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "workforce_assignments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"stakeholder_id" uuid,
	"name" text NOT NULL,
	"role" text,
	"headcount" integer DEFAULT 1 NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"status" "workforce_status" DEFAULT 'planned' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "workforce_assignments_headcount_ck" CHECK ("workforce_assignments"."headcount" > 0),
	CONSTRAINT "workforce_assignments_dates_ck" CHECK ("workforce_assignments"."end_date" is null or "workforce_assignments"."end_date" >= "workforce_assignments"."start_date")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_tenant_project_reference_uq" ON "invoices" USING btree ("tenant_id","project_id",lower("reference")) WHERE "invoices"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_tenant_project_id_uq" ON "invoices" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "payments_tenant_project_reference_uq" ON "payments" USING btree ("tenant_id","project_id",lower("reference")) WHERE "payments"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "payments_tenant_project_id_uq" ON "payments" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "penalties_tenant_project_reference_uq" ON "penalties" USING btree ("tenant_id","project_id",lower("reference")) WHERE "penalties"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "penalties_tenant_project_id_uq" ON "penalties" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "progress_statement_lines_statement_certification_uq" ON "progress_statement_lines" USING btree ("tenant_id","statement_id","certification_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "progress_statements_tenant_project_reference_uq" ON "progress_statements" USING btree ("tenant_id","project_id",lower("reference")) WHERE "progress_statements"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "progress_statements_tenant_project_id_uq" ON "progress_statements" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "quantities_tenant_project_code_uq" ON "quantities" USING btree ("tenant_id","project_id",lower("code")) WHERE "quantities"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "quantities_tenant_project_id_uq" ON "quantities" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "retentions_statement_uq" ON "retentions" USING btree ("tenant_id","statement_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "retentions_tenant_project_id_uq" ON "retentions" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "work_certification_lines_certification_quantity_uq" ON "work_certification_lines" USING btree ("tenant_id","certification_id","quantity_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "work_certifications_tenant_project_reference_uq" ON "work_certifications" USING btree ("tenant_id","project_id",lower("reference")) WHERE "work_certifications"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "work_certifications_tenant_project_id_uq" ON "work_certifications" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_tenant_project_reference_uq" ON "contracts" USING btree ("tenant_id","project_id",lower("reference")) WHERE "contracts"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_tenant_project_id_uq" ON "contracts" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "stakeholders_tenant_code_uq" ON "stakeholders" USING btree ("tenant_id",lower("code")) WHERE "stakeholders"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "stakeholders_tenant_id_uq" ON "stakeholders" USING btree ("tenant_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_activities_tenant_project_code_uq" ON "schedule_activities" USING btree ("tenant_id","project_id",lower("code")) WHERE "schedule_activities"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_activities_tenant_project_id_uq" ON "schedule_activities" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_dependencies_tenant_project_pair_uq" ON "schedule_dependencies" USING btree ("tenant_id","project_id","predecessor_id","successor_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_tenant_project_code_uq" ON "equipment" USING btree ("tenant_id","project_id",lower("code")) WHERE "equipment"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_tenant_project_id_uq" ON "equipment" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "materials_tenant_project_code_uq" ON "materials" USING btree ("tenant_id","project_id",lower("code")) WHERE "materials"."deleted_at" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "materials_tenant_project_id_uq" ON "materials" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_tenant_project_material_uq" ON "stock_items" USING btree ("tenant_id","project_id","material_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_tenant_project_id_uq" ON "stock_items" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "workforce_assignments_tenant_project_id_uq" ON "workforce_assignments" USING btree ("tenant_id","project_id","id");
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_statement_fk" FOREIGN KEY ("tenant_id","project_id","statement_id") REFERENCES "public"."progress_statements"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_fk" FOREIGN KEY ("tenant_id","project_id","invoice_id") REFERENCES "public"."invoices"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_contract_fk" FOREIGN KEY ("tenant_id","project_id","contract_id") REFERENCES "public"."contracts"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statement_lines" ADD CONSTRAINT "progress_statement_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statement_lines" ADD CONSTRAINT "progress_statement_lines_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statement_lines" ADD CONSTRAINT "progress_statement_lines_statement_fk" FOREIGN KEY ("tenant_id","project_id","statement_id") REFERENCES "public"."progress_statements"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statement_lines" ADD CONSTRAINT "progress_statement_lines_certification_fk" FOREIGN KEY ("tenant_id","project_id","certification_id") REFERENCES "public"."work_certifications"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statements" ADD CONSTRAINT "progress_statements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statements" ADD CONSTRAINT "progress_statements_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "progress_statements" ADD CONSTRAINT "progress_statements_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quantities" ADD CONSTRAINT "quantities_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quantities" ADD CONSTRAINT "quantities_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "quantities" ADD CONSTRAINT "quantities_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retentions" ADD CONSTRAINT "retentions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retentions" ADD CONSTRAINT "retentions_released_by_users_id_fk" FOREIGN KEY ("released_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retentions" ADD CONSTRAINT "retentions_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "retentions" ADD CONSTRAINT "retentions_statement_fk" FOREIGN KEY ("tenant_id","project_id","statement_id") REFERENCES "public"."progress_statements"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certification_lines" ADD CONSTRAINT "work_certification_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certification_lines" ADD CONSTRAINT "work_certification_lines_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certification_lines" ADD CONSTRAINT "work_certification_lines_certification_fk" FOREIGN KEY ("tenant_id","project_id","certification_id") REFERENCES "public"."work_certifications"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certification_lines" ADD CONSTRAINT "work_certification_lines_quantity_fk" FOREIGN KEY ("tenant_id","project_id","quantity_id") REFERENCES "public"."quantities"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certifications" ADD CONSTRAINT "work_certifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certifications" ADD CONSTRAINT "work_certifications_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certifications" ADD CONSTRAINT "work_certifications_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certifications" ADD CONSTRAINT "work_certifications_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "work_certifications" ADD CONSTRAINT "work_certifications_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stakeholders" ADD CONSTRAINT "stakeholders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_parent_fk" FOREIGN KEY ("tenant_id","project_id","parent_id") REFERENCES "public"."schedule_activities"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_lot_fk" FOREIGN KEY ("tenant_id","project_id","lot_id") REFERENCES "public"."lots"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_building_fk" FOREIGN KEY ("tenant_id","project_id","building_id") REFERENCES "public"."buildings"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_activities" ADD CONSTRAINT "schedule_activities_floor_fk" FOREIGN KEY ("tenant_id","project_id","floor_id") REFERENCES "public"."floors"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_predecessor_fk" FOREIGN KEY ("tenant_id","project_id","predecessor_id") REFERENCES "public"."schedule_activities"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_successor_fk" FOREIGN KEY ("tenant_id","project_id","successor_id") REFERENCES "public"."schedule_activities"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_material_fk" FOREIGN KEY ("tenant_id","project_id","material_id") REFERENCES "public"."materials"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_stock_item_fk" FOREIGN KEY ("tenant_id","project_id","stock_item_id") REFERENCES "public"."stock_items"("tenant_id","project_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workforce_assignments" ADD CONSTRAINT "workforce_assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workforce_assignments" ADD CONSTRAINT "workforce_assignments_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workforce_assignments" ADD CONSTRAINT "workforce_assignments_stakeholder_fk" FOREIGN KEY ("tenant_id","stakeholder_id") REFERENCES "public"."stakeholders"("tenant_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "invoices_tenant_project_status_idx" ON "invoices" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "invoices_tenant_stakeholder_idx" ON "invoices" USING btree ("tenant_id","stakeholder_id");
--> statement-breakpoint
CREATE INDEX "payments_tenant_project_status_idx" ON "payments" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "payments_tenant_invoice_idx" ON "payments" USING btree ("tenant_id","invoice_id");
--> statement-breakpoint
CREATE INDEX "penalties_tenant_project_status_idx" ON "penalties" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "progress_statements_tenant_project_status_idx" ON "progress_statements" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "quantities_tenant_project_lot_idx" ON "quantities" USING btree ("tenant_id","project_id","lot_id");
--> statement-breakpoint
CREATE INDEX "retentions_tenant_project_status_idx" ON "retentions" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "work_certifications_tenant_project_status_idx" ON "work_certifications" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "contracts_tenant_project_status_idx" ON "contracts" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "contracts_tenant_stakeholder_idx" ON "contracts" USING btree ("tenant_id","stakeholder_id");
--> statement-breakpoint
CREATE INDEX "stakeholders_tenant_type_idx" ON "stakeholders" USING btree ("tenant_id","type");
--> statement-breakpoint
CREATE INDEX "stakeholders_tenant_name_idx" ON "stakeholders" USING btree ("tenant_id","name");
--> statement-breakpoint
CREATE INDEX "schedule_activities_tenant_project_dates_idx" ON "schedule_activities" USING btree ("tenant_id","project_id","start_date","end_date");
--> statement-breakpoint
CREATE INDEX "schedule_activities_tenant_project_lot_idx" ON "schedule_activities" USING btree ("tenant_id","project_id","lot_id");
--> statement-breakpoint
CREATE INDEX "schedule_activities_tenant_project_building_idx" ON "schedule_activities" USING btree ("tenant_id","project_id","building_id");
--> statement-breakpoint
CREATE INDEX "schedule_dependencies_tenant_project_successor_idx" ON "schedule_dependencies" USING btree ("tenant_id","project_id","successor_id");
--> statement-breakpoint
CREATE INDEX "equipment_tenant_project_status_idx" ON "equipment" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "stock_movements_tenant_project_item_idx" ON "stock_movements" USING btree ("tenant_id","project_id","stock_item_id","occurred_at");
--> statement-breakpoint
CREATE INDEX "stock_movements_tenant_project_type_idx" ON "stock_movements" USING btree ("tenant_id","project_id","type");
--> statement-breakpoint
CREATE INDEX "workforce_assignments_tenant_project_status_idx" ON "workforce_assignments" USING btree ("tenant_id","project_id","status");
--> statement-breakpoint
CREATE INDEX "workforce_assignments_tenant_project_dates_idx" ON "workforce_assignments" USING btree ("tenant_id","project_id","start_date","end_date");
GRANT SELECT, INSERT, UPDATE ON stakeholders TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contracts TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON schedule_activities TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON schedule_dependencies TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON quantities TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON work_certifications TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON work_certification_lines TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON progress_statements TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON progress_statement_lines TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON invoices TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON payments TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON retentions TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON penalties TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON materials TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON stock_items TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON stock_movements TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON equipment TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workforce_assignments TO app_user;
--> statement-breakpoint
ALTER TABLE stakeholders ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE stakeholders FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY stakeholders_select ON stakeholders FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id());
--> statement-breakpoint
CREATE POLICY stakeholders_insert ON stakeholders FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
CREATE POLICY stakeholders_update ON stakeholders FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE contracts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY contracts_select ON contracts FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY contracts_insert ON contracts FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY contracts_update ON contracts FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE schedule_activities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE schedule_activities FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY schedule_activities_select ON schedule_activities FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY schedule_activities_insert ON schedule_activities FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY schedule_activities_update ON schedule_activities FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE schedule_dependencies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE schedule_dependencies FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY schedule_dependencies_select ON schedule_dependencies FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY schedule_dependencies_insert ON schedule_dependencies FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY schedule_dependencies_update ON schedule_dependencies FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE quantities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE quantities FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY quantities_select ON quantities FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY quantities_insert ON quantities FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY quantities_update ON quantities FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE work_certifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE work_certifications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY work_certifications_select ON work_certifications FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY work_certifications_insert ON work_certifications FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY work_certifications_update ON work_certifications FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE work_certification_lines ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE work_certification_lines FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY work_certification_lines_select ON work_certification_lines FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY work_certification_lines_insert ON work_certification_lines FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY work_certification_lines_update ON work_certification_lines FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE progress_statements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE progress_statements FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY progress_statements_select ON progress_statements FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY progress_statements_insert ON progress_statements FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY progress_statements_update ON progress_statements FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE progress_statement_lines ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE progress_statement_lines FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY progress_statement_lines_select ON progress_statement_lines FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY progress_statement_lines_insert ON progress_statement_lines FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY progress_statement_lines_update ON progress_statement_lines FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY invoices_select ON invoices FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY invoices_insert ON invoices FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY invoices_update ON invoices FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY payments_select ON payments FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY payments_insert ON payments FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY payments_update ON payments FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE retentions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE retentions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY retentions_select ON retentions FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY retentions_insert ON retentions FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY retentions_update ON retentions FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE penalties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE penalties FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY penalties_select ON penalties FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY penalties_insert ON penalties FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY penalties_update ON penalties FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE materials ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE materials FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY materials_select ON materials FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY materials_insert ON materials FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY materials_update ON materials FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE stock_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE stock_items FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY stock_items_select ON stock_items FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY stock_items_insert ON stock_items FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY stock_items_update ON stock_items FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE stock_movements FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY stock_movements_select ON stock_movements FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY stock_movements_insert ON stock_movements FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY stock_movements_update ON stock_movements FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE equipment FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY equipment_select ON equipment FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY equipment_insert ON equipment FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY equipment_update ON equipment FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
ALTER TABLE workforce_assignments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE workforce_assignments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workforce_assignments_select ON workforce_assignments FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY workforce_assignments_insert ON workforce_assignments FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
--> statement-breakpoint
CREATE POLICY workforce_assignments_update ON workforce_assignments FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));
