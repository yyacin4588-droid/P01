import { Module } from '@nestjs/common';
import { AuditController } from './audit/audit.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { DepartmentsController } from './departments/departments.controller.js';
import { HealthController } from './health/health.controller.js';
import { MeController } from './me/me.controller.js';
import { MembersController } from './members/members.controller.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { PermissionsController } from './permissions/permissions.controller.js';
import { ProjectStructureController } from './projects/project-structure.controller.js';
import { ProjectsController } from './projects/projects.controller.js';
import { RolesController } from './roles/roles.controller.js';
import { TenantController } from './tenants/tenant.controller.js';
import { TenantsController } from './tenants/tenants.controller.js';

@Module({
  controllers: [
    HealthController,
    AuthController,
    MeController,
    TenantsController,
    TenantController,
    MembersController,
    NotificationsController,
    RolesController,
    DepartmentsController,
    AuditController,
    PermissionsController,
    ProjectsController,
    ProjectStructureController,
  ],
})
export class ApiModule {}
