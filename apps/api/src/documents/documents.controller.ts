import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  archiveDocument,
  createDocument,
  createDocumentVersion,
  createDocumentVisa,
  getDocument,
  listDocumentVersions,
  listDocumentVisas,
  listDocuments,
  updateDocument,
} from '@p01/db';
import {
  archiveDocumentSchema,
  createDocumentSchema,
  createDocumentVersionSchema,
  createDocumentVisaSchema,
  documentIdParamSchema,
  listDocumentsQuerySchema,
  updateDocumentSchema,
  type ArchiveDocumentInput,
  type CreateDocumentInput,
  type CreateDocumentVersionInput,
  type CreateDocumentVisaInput,
  type DocumentIdParam,
  type ListDocumentsQuery,
  type UpdateDocumentInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = documentIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('documents')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/documents')
@UseGuards(SessionGuard, TenantAccessGuard)
export class DocumentsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'List project documents with GED filters' })
  @ApiQuery({
    name: 'missingVersion',
    required: false,
    enum: ['true', 'false'],
    description: 'Filter documents that have no current version when true',
  })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listDocumentsQuerySchema)) query: ListDocumentsQuery,
  ) {
    return listDocuments(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('document:upload')
  @ApiOperation({ summary: 'Create a document record' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createDocumentSchema)) body: CreateDocumentInput,
  ) {
    return {
      document: await createDocument(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':documentId')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'Get a document with its versions and visas' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
  ) {
    return {
      document: await getDocument(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
      ),
    };
  }

  @Patch(':documentId')
  @RequirePermission('document:upload')
  @ApiOperation({ summary: 'Update document metadata' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
    @Body(new ZodValidationPipe(updateDocumentSchema)) body: UpdateDocumentInput,
  ) {
    return {
      document: await updateDocument(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
        body,
      ),
    };
  }

  @Delete(':documentId')
  @RequirePermission('document:upload')
  @ApiOperation({ summary: 'Archive a document' })
  async archive(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
    @Body(new ZodValidationPipe(archiveDocumentSchema)) body: ArchiveDocumentInput,
  ) {
    return {
      document: await archiveDocument(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
        body.reason,
      ),
    };
  }

  @Get(':documentId/versions')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'List document versions' })
  async versions(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
  ) {
    return {
      items: await listDocumentVersions(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
      ),
    };
  }

  @Post(':documentId/versions')
  @RequirePermission('document:upload')
  @ApiOperation({ summary: 'Attach a scanned file as a new document version' })
  async createVersion(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
    @Body(new ZodValidationPipe(createDocumentVersionSchema)) body: CreateDocumentVersionInput,
  ) {
    return {
      version: await createDocumentVersion(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
        body,
      ),
    };
  }

  @Get(':documentId/visas')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'List document visas' })
  async visas(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
  ) {
    return {
      items: await listDocumentVisas(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
      ),
    };
  }

  @Post(':documentId/visas')
  @RequirePermission('document:visa')
  @ApiOperation({ summary: 'Record an approval or rejection visa for a document version' })
  async createVisa(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(documentIdParamSchema)) params: DocumentIdParam,
    @Body(new ZodValidationPipe(createDocumentVisaSchema)) body: CreateDocumentVisaInput,
  ) {
    return {
      visa: await createDocumentVisa(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.documentId,
        body,
      ),
    };
  }
}
