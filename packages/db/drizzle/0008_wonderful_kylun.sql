CREATE TYPE "public"."ai_ingestion_status" AS ENUM('pending', 'processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."ai_message_role" AS ENUM('system', 'user', 'assistant', 'tool');--> statement-breakpoint
CREATE TYPE "public"."ai_recommendation_severity" AS ENUM('info', 'low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."ai_recommendation_status" AS ENUM('new', 'acknowledged', 'dismissed', 'actioned');--> statement-breakpoint
CREATE TYPE "public"."ai_recommendation_type" AS ENUM('alert', 'prediction', 'recommendation', 'anomaly', 'risk');--> statement-breakpoint
CREATE TYPE "public"."ai_tool_call_status" AS ENUM('success', 'error');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_message_status" AS ENUM('queued', 'sent', 'delivered', 'read', 'failed', 'received');--> statement-breakpoint
CREATE TABLE "ai_citations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid,
	"message_id" uuid NOT NULL,
	"source_type" text NOT NULL,
	"source_id" uuid,
	"label" text NOT NULL,
	"snippet" text NOT NULL,
	"page" integer,
	"score" numeric(6, 4),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_citations_source_type_ck" CHECK ("ai_citations"."source_type" in ('document','snag','task','meeting','kpi','bim_element','photo','recommendation','tool')),
	CONSTRAINT "ai_citations_page_ck" CHECK ("ai_citations"."page" is null or "ai_citations"."page" > 0)
);
--> statement-breakpoint
CREATE TABLE "ai_conversations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid,
	"user_id" uuid NOT NULL,
	"assistant_key" text DEFAULT 'general' NOT NULL,
	"title" text NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ai_conversations_title_ck" CHECK (length("ai_conversations"."title") > 0)
);
--> statement-breakpoint
CREATE TABLE "ai_document_chunks" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"heading" text,
	"page" integer,
	"content" text NOT NULL,
	"content_hash" char(64) NOT NULL,
	"token_count" integer DEFAULT 0 NOT NULL,
	"embedding" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ai_document_chunks_index_ck" CHECK ("ai_document_chunks"."chunk_index" >= 0),
	CONSTRAINT "ai_document_chunks_tokens_ck" CHECK ("ai_document_chunks"."token_count" >= 0),
	CONSTRAINT "ai_document_chunks_embedding_ck" CHECK (jsonb_typeof("ai_document_chunks"."embedding") = 'array'),
	CONSTRAINT "ai_document_chunks_hash_ck" CHECK ("ai_document_chunks"."content_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "ai_ingestion_jobs" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"status" "ai_ingestion_status" DEFAULT 'pending' NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"character_count" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ai_ingestion_jobs_counts_ck" CHECK ("ai_ingestion_jobs"."chunk_count" >= 0 and "ai_ingestion_jobs"."character_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ai_messages" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid,
	"conversation_id" uuid NOT NULL,
	"role" "ai_message_role" NOT NULL,
	"content" text NOT NULL,
	"language" text,
	"provider" text,
	"model" text,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"completion_tokens" integer DEFAULT 0 NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_messages_tokens_ck" CHECK ("ai_messages"."prompt_tokens" >= 0 and "ai_messages"."completion_tokens" >= 0 and "ai_messages"."latency_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ai_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"type" "ai_recommendation_type" DEFAULT 'recommendation' NOT NULL,
	"severity" "ai_recommendation_severity" DEFAULT 'medium' NOT NULL,
	"status" "ai_recommendation_status" DEFAULT 'new' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"source" text DEFAULT 'rule' NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"confidence" numeric(5, 4),
	"due_date" timestamp with time zone,
	"assigned_to" uuid,
	"action_url" text,
	"fingerprint" text NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ai_recommendations_confidence_ck" CHECK ("ai_recommendations"."confidence" is null or ("ai_recommendations"."confidence" >= 0 and "ai_recommendations"."confidence" <= 1)),
	CONSTRAINT "ai_recommendations_title_ck" CHECK (length("ai_recommendations"."title") > 0)
);
--> statement-breakpoint
CREATE TABLE "ai_tool_calls" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid,
	"conversation_id" uuid NOT NULL,
	"message_id" uuid,
	"tool_name" text NOT NULL,
	"arguments" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result_summary" jsonb,
	"status" "ai_tool_call_status" DEFAULT 'success' NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_tool_calls_duration_ck" CHECK ("ai_tool_calls"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "whatsapp_configs" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"phone_number_id" text NOT NULL,
	"business_account_id" text NOT NULL,
	"display_phone" text NOT NULL,
	"access_token_ciphertext" text NOT NULL,
	"template_namespace" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "whatsapp_configs_phone_ck" CHECK (length("whatsapp_configs"."phone_number_id") > 0)
);
--> statement-breakpoint
CREATE TABLE "whatsapp_messages" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"project_id" uuid,
	"user_id" uuid,
	"direction" "whatsapp_direction" NOT NULL,
	"status" "whatsapp_message_status" DEFAULT 'queued' NOT NULL,
	"wa_message_id" text,
	"from_phone" text NOT NULL,
	"to_phone" text NOT NULL,
	"message_type" text DEFAULT 'text' NOT NULL,
	"template_name" text,
	"body" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_message" text,
	"sent_at" timestamp with time zone,
	"received_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_messages_phone_ck" CHECK (length("whatsapp_messages"."from_phone") > 0 and length("whatsapp_messages"."to_phone") > 0)
);
--> statement-breakpoint
ALTER TABLE "ai_citations" ADD CONSTRAINT "ai_citations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_citations" ADD CONSTRAINT "ai_citations_message_id_ai_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."ai_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_citations" ADD CONSTRAINT "ai_citations_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_document_chunks" ADD CONSTRAINT "ai_document_chunks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_document_chunks" ADD CONSTRAINT "ai_document_chunks_document_fk" FOREIGN KEY ("tenant_id","project_id","document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_document_chunks" ADD CONSTRAINT "ai_document_chunks_version_fk" FOREIGN KEY ("tenant_id","project_id","version_id") REFERENCES "public"."document_versions"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_ingestion_jobs" ADD CONSTRAINT "ai_ingestion_jobs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_ingestion_jobs" ADD CONSTRAINT "ai_ingestion_jobs_document_fk" FOREIGN KEY ("tenant_id","project_id","document_id") REFERENCES "public"."documents"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_ingestion_jobs" ADD CONSTRAINT "ai_ingestion_jobs_version_fk" FOREIGN KEY ("tenant_id","project_id","version_id") REFERENCES "public"."document_versions"("tenant_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_ai_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_recommendations" ADD CONSTRAINT "ai_recommendations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_recommendations" ADD CONSTRAINT "ai_recommendations_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_recommendations" ADD CONSTRAINT "ai_recommendations_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tool_calls" ADD CONSTRAINT "ai_tool_calls_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tool_calls" ADD CONSTRAINT "ai_tool_calls_conversation_id_ai_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tool_calls" ADD CONSTRAINT "ai_tool_calls_message_id_ai_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."ai_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tool_calls" ADD CONSTRAINT "ai_tool_calls_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_configs" ADD CONSTRAINT "whatsapp_configs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_project_fk" FOREIGN KEY ("tenant_id","project_id") REFERENCES "public"."projects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_citations_tenant_message_idx" ON "ai_citations" USING btree ("tenant_id","message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_conversations_tenant_id_uq" ON "ai_conversations" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE INDEX "ai_conversations_tenant_project_user_idx" ON "ai_conversations" USING btree ("tenant_id","project_id","user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_document_chunks_tenant_version_index_uq" ON "ai_document_chunks" USING btree ("tenant_id","version_id","chunk_index") WHERE "ai_document_chunks"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "ai_document_chunks_tenant_project_document_idx" ON "ai_document_chunks" USING btree ("tenant_id","project_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_ingestion_jobs_tenant_version_uq" ON "ai_ingestion_jobs" USING btree ("tenant_id","version_id");--> statement-breakpoint
CREATE INDEX "ai_ingestion_jobs_tenant_project_status_idx" ON "ai_ingestion_jobs" USING btree ("tenant_id","project_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_messages_tenant_id_uq" ON "ai_messages" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE INDEX "ai_messages_tenant_conversation_idx" ON "ai_messages" USING btree ("tenant_id","conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_recommendations_tenant_project_fingerprint_uq" ON "ai_recommendations" USING btree ("tenant_id","project_id","fingerprint") WHERE "ai_recommendations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "ai_recommendations_tenant_project_status_idx" ON "ai_recommendations" USING btree ("tenant_id","project_id","status","severity");--> statement-breakpoint
CREATE INDEX "ai_tool_calls_tenant_conversation_idx" ON "ai_tool_calls" USING btree ("tenant_id","conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_configs_tenant_uq" ON "whatsapp_configs" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_configs_phone_uq" ON "whatsapp_configs" USING btree ("phone_number_id");--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_messages_tenant_wa_id_uq" ON "whatsapp_messages" USING btree ("tenant_id","wa_message_id") WHERE "whatsapp_messages"."wa_message_id" is not null;--> statement-breakpoint
CREATE INDEX "whatsapp_messages_tenant_created_idx" ON "whatsapp_messages" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "whatsapp_messages_tenant_phone_idx" ON "whatsapp_messages" USING btree ("tenant_id","from_phone","to_phone");
CREATE INDEX "ai_document_chunks_content_fts_idx" ON "ai_document_chunks" USING gin (to_tsvector('simple', "content"));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_conversations TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_messages TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_citations TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_tool_calls TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_document_chunks TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_ingestion_jobs TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_recommendations TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON whatsapp_configs TO app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON whatsapp_messages TO app_user;--> statement-breakpoint
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_conversations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_conversations_select ON ai_conversations FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND user_id = app.current_user_id());--> statement-breakpoint
CREATE POLICY ai_conversations_insert ON ai_conversations FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND user_id = app.current_user_id() AND (project_id IS NULL OR app.can_access_project(tenant_id, project_id)));--> statement-breakpoint
CREATE POLICY ai_conversations_update ON ai_conversations FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND user_id = app.current_user_id())
  WITH CHECK (tenant_id = app.current_tenant_id() AND user_id = app.current_user_id() AND (project_id IS NULL OR app.can_access_project(tenant_id, project_id)));--> statement-breakpoint
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_messages FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_messages_select ON ai_messages FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_conversations c WHERE c.id = ai_messages.conversation_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
CREATE POLICY ai_messages_insert ON ai_messages FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_conversations c WHERE c.id = ai_messages.conversation_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
ALTER TABLE ai_citations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_citations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_citations_select ON ai_citations FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id
    WHERE m.id = ai_citations.message_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
CREATE POLICY ai_citations_insert ON ai_citations FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id
    WHERE m.id = ai_citations.message_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
ALTER TABLE ai_tool_calls ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_tool_calls FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_tool_calls_select ON ai_tool_calls FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_conversations c WHERE c.id = ai_tool_calls.conversation_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
CREATE POLICY ai_tool_calls_insert ON ai_tool_calls FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND EXISTS (
    SELECT 1 FROM ai_conversations c WHERE c.id = ai_tool_calls.conversation_id AND c.user_id = app.current_user_id()
  ));--> statement-breakpoint
ALTER TABLE ai_document_chunks ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_document_chunks FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_document_chunks_select ON ai_document_chunks FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_document_chunks_insert ON ai_document_chunks FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_document_chunks_update ON ai_document_chunks FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_document_chunks_delete ON ai_document_chunks FOR DELETE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE ai_ingestion_jobs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_ingestion_jobs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_ingestion_jobs_select ON ai_ingestion_jobs FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_ingestion_jobs_insert ON ai_ingestion_jobs FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_ingestion_jobs_update ON ai_ingestion_jobs FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE ai_recommendations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_recommendations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY ai_recommendations_select ON ai_recommendations FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_recommendations_insert ON ai_recommendations FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
CREATE POLICY ai_recommendations_update ON ai_recommendations FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id))
  WITH CHECK (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
ALTER TABLE whatsapp_configs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE whatsapp_configs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY whatsapp_configs_select ON whatsapp_configs FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY whatsapp_configs_insert ON whatsapp_configs FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY whatsapp_configs_update ON whatsapp_configs FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE whatsapp_messages FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY whatsapp_messages_select ON whatsapp_messages FOR SELECT TO app_user
  USING (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY whatsapp_messages_insert ON whatsapp_messages FOR INSERT TO app_user
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE POLICY whatsapp_messages_update ON whatsapp_messages FOR UPDATE TO app_user
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.tenant_for_whatsapp_phone(p_phone_number_id text) RETURNS uuid
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tenant_id
  FROM whatsapp_configs
  WHERE phone_number_id = p_phone_number_id
    AND is_active
    AND deleted_at IS NULL
  LIMIT 1
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.tenant_for_whatsapp_phone(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.tenant_for_whatsapp_phone(text) TO app_user;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.find_tenant_user_by_phone(p_tenant_id uuid, p_phone text)
RETURNS TABLE (user_id uuid, locale text, full_name text)
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.locale, u.name
  FROM users u
  JOIN memberships m ON m.user_id = u.id
  WHERE m.tenant_id = p_tenant_id
    AND m.status = 'active'
    AND m.deleted_at IS NULL
    AND u.deleted_at IS NULL
    AND u.phone_number IS NOT NULL
    AND regexp_replace(u.phone_number, '[^0-9]', '', 'g') = regexp_replace(p_phone, '[^0-9]', '', 'g')
  LIMIT 1
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.find_tenant_user_by_phone(uuid, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.find_tenant_user_by_phone(uuid, text) TO app_user;--> statement-breakpoint

ALTER TABLE "whatsapp_messages" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD COLUMN "updated_by" uuid;--> statement-breakpoint
