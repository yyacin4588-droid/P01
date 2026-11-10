CREATE TYPE "public"."notification_severity" AS ENUM('info', 'warning', 'critical');--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"type" text NOT NULL,
	"title" text,
	"body" text,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"severity" "notification_severity" DEFAULT 'info' NOT NULL,
	"read_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_type_ck" CHECK ("notifications"."type" ~ '^[a-z][a-z0-9_.]*$'),
	CONSTRAINT "notifications_content_ck" CHECK ("notifications"."title" is not null or "notifications"."body" is not null or "notifications"."data" <> '{}'::jsonb)
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_tenant_user_created_idx" ON "notifications" USING btree ("tenant_id","user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_tenant_user_unread_idx" ON "notifications" USING btree ("tenant_id","user_id") WHERE "notifications"."read_at" is null;--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE ON notifications TO app_user;
--> statement-breakpoint

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Notifications are personal: a member can only read and acknowledge their own rows.
-- Insertion is tenant-scoped because domain services deliver notifications to other
-- members; the API and services decide the recipient and the audit trail records the actor.
CREATE POLICY notifications_select ON notifications FOR SELECT TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND user_id = app.current_user_id()
  );
--> statement-breakpoint
CREATE POLICY notifications_insert ON notifications FOR INSERT TO app_user
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND app.is_tenant_member(tenant_id)
  );
--> statement-breakpoint
CREATE POLICY notifications_update ON notifications FOR UPDATE TO app_user
  USING (
    tenant_id = app.current_tenant_id()
    AND user_id = app.current_user_id()
  )
  WITH CHECK (
    tenant_id = app.current_tenant_id()
    AND user_id = app.current_user_id()
  );
