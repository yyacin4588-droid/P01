import { Module } from '@nestjs/common';
import { AdminController } from './admin/admin.controller.js';
import { ArchiveController } from './archive/archive.controller.js';
import { ArchiveService } from './archive/archive.service.js';
import { AiController } from './ai/ai.controller.js';
import { AiService } from './ai/ai.service.js';
import { AuditController } from './audit/audit.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { PdfRenderer } from './common/pdf-renderer.service.js';
import { DecisionsController } from './collaboration/decisions.controller.js';
import { MeetingsController } from './collaboration/meetings.controller.js';
import { TasksController } from './collaboration/tasks.controller.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { GeneralDashboardController } from './dashboard/general-dashboard.controller.js';
import { DepartmentsController } from './departments/departments.controller.js';
import { DocumentsController } from './documents/documents.controller.js';
import { CertificationsController } from './finance/certifications.controller.js';
import { InvoicesController } from './finance/invoices.controller.js';
import { PaymentsController } from './finance/payments.controller.js';
import { PenaltiesController } from './finance/penalties.controller.js';
import { QuantitiesController } from './finance/quantities.controller.js';
import { RetentionsController } from './finance/retentions.controller.js';
import { StatementsController } from './finance/statements.controller.js';
import { ExportsController } from './exports/exports.controller.js';
import { ExportsService } from './exports/exports.service.js';
import { FilesController } from './documents/files.controller.js';
import { FilesService } from './documents/files.service.js';
import { ObservationsController } from './field/observations.controller.js';
import { PhotosController } from './field/photos.controller.js';
import { QualityChecksController } from './field/quality-checks.controller.js';
import { LabTestsController } from './field/lab-tests.controller.js';
import { SnagsController } from './field/snags.controller.js';
import { SiteVisitsController } from './field/visits.controller.js';
import { DailyReportsController } from './field/daily-reports.controller.js';
import { SyncController } from './sync/sync.controller.js';
import { HealthController } from './health/health.controller.js';
import { MeController } from './me/me.controller.js';
import { MembersController } from './members/members.controller.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { BimController } from './bim/bim.controller.js';
import { BimService } from './bim/bim.service.js';
import { ContractsController } from './parties/contracts.controller.js';
import { StakeholdersController } from './parties/stakeholders.controller.js';
import { PermissionsController } from './permissions/permissions.controller.js';
import { ScheduleController } from './planning/schedule.controller.js';
import { ProjectStructureController } from './projects/project-structure.controller.js';
import { ProjectsController } from './projects/projects.controller.js';
import { EquipmentController } from './resources/equipment.controller.js';
import { MaterialsController } from './resources/materials.controller.js';
import { StockController } from './resources/stock.controller.js';
import { WorkforceController } from './resources/workforce.controller.js';
import { RolesController } from './roles/roles.controller.js';
import { TenantController } from './tenants/tenant.controller.js';
import { TenantsController } from './tenants/tenants.controller.js';
import { WhatsAppController } from './whatsapp/whatsapp.controller.js';
import { SearchController } from './search/search.controller.js';
import { WhatsAppWebhookController } from './whatsapp/whatsapp-webhook.controller.js';
import { WhatsAppService } from './whatsapp/whatsapp.service.js';
import { AcceptancesController } from './operations/acceptances.controller.js';
import { ApiKeysController } from './operations/api-keys.controller.js';
import { BuildingPassportController } from './operations/building-passport.controller.js';
import { LibraryController } from './operations/library.controller.js';
import { MaintenanceController } from './operations/maintenance.controller.js';
import { WarrantiesController } from './operations/warranties.controller.js';

@Module({
  controllers: [
    HealthController,
    SearchController,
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
    DocumentsController,
    FilesController,
    SiteVisitsController,
    DailyReportsController,
    ObservationsController,
    SyncController,
    SnagsController,
    QualityChecksController,
    LabTestsController,
    PhotosController,
    MeetingsController,
    DecisionsController,
    TasksController,
    DashboardController,
    GeneralDashboardController,
    ExportsController,
    StakeholdersController,
    ContractsController,
    ScheduleController,
    QuantitiesController,
    CertificationsController,
    StatementsController,
    InvoicesController,
    PaymentsController,
    RetentionsController,
    PenaltiesController,
    MaterialsController,
    StockController,
    EquipmentController,
    WorkforceController,
    BimController,
    AiController,
    WhatsAppController,
    WhatsAppWebhookController,
    AcceptancesController,
    WarrantiesController,
    MaintenanceController,
    LibraryController,
    ApiKeysController,
    BuildingPassportController,
    ArchiveController,
    AdminController,
  ],
  providers: [
    FilesService,
    ExportsService,
    BimService,
    AiService,
    WhatsAppService,
    PdfRenderer,
    ArchiveService,
  ],
})
export class ApiModule {}
