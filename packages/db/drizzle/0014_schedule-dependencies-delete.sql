-- Custom SQL migration file, put your code below! --
-- deleteScheduleDependency hard-deletes schedule_dependencies rows, but the
-- table was created (0005) with no DELETE grant or policy for app_user, so
-- PostgreSQL rejected every delete with 42501. Grant the same tenant/project
-- scoped DELETE used by the other link tables (acceptance_snags, 0009).
GRANT DELETE ON schedule_dependencies TO app_user;--> statement-breakpoint
CREATE POLICY schedule_dependencies_delete ON schedule_dependencies FOR DELETE TO app_user
  USING (tenant_id = app.current_tenant_id() AND app.can_access_project(tenant_id, project_id));--> statement-breakpoint
