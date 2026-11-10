import { Body, Controller, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
  createZone,
  updateBuilding,
  updateFloor,
  updateLot,
  updateRoom,
  updateZone,
} from '@p01/db';
import {
  buildingIdParamSchema,
  createBuildingSchema,
  createFloorSchema,
  createLotSchema,
  createRoomSchema,
  createZoneSchema,
  floorIdParamSchema,
  lotIdParamSchema,
  projectIdParamSchema,
  roomIdParamSchema,
  updateBuildingSchema,
  updateFloorSchema,
  updateLotSchema,
  updateRoomSchema,
  updateZoneSchema,
  zoneIdParamSchema,
  type BuildingIdParam,
  type CreateBuildingInput as CreateBuildingPayload,
  type CreateFloorInput as CreateFloorPayload,
  type CreateLotInput as CreateLotPayload,
  type CreateRoomInput as CreateRoomPayload,
  type CreateZoneInput as CreateZonePayload,
  type FloorIdParam,
  type LotIdParam,
  type ProjectIdParam,
  type RoomIdParam,
  type UpdateBuildingInput as UpdateBuildingPayload,
  type UpdateFloorInput as UpdateFloorPayload,
  type UpdateLotInput as UpdateLotPayload,
  type UpdateRoomInput as UpdateRoomPayload,
  type UpdateZoneInput as UpdateZonePayload,
  type ZoneIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('project-structure')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ProjectStructureController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Post('buildings')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a building in the project' })
  async createBuilding(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(createBuildingSchema)) body: CreateBuildingPayload,
  ) {
    return {
      building: await createBuilding(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch('buildings/:buildingId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a building' })
  async updateBuilding(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(buildingIdParamSchema)) params: BuildingIdParam,
    @Body(new ZodValidationPipe(updateBuildingSchema)) body: UpdateBuildingPayload,
  ) {
    return {
      building: await updateBuilding(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.buildingId,
        body,
      ),
    };
  }

  @Post('floors')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a floor inside a building' })
  async createFloor(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(createFloorSchema)) body: CreateFloorPayload,
  ) {
    return {
      floor: await createFloor(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch('floors/:floorId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a floor' })
  async updateFloor(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(floorIdParamSchema)) params: FloorIdParam,
    @Body(new ZodValidationPipe(updateFloorSchema)) body: UpdateFloorPayload,
  ) {
    return {
      floor: await updateFloor(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.floorId,
        body,
      ),
    };
  }

  @Post('zones')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a zone inside a floor' })
  async createZone(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(createZoneSchema)) body: CreateZonePayload,
  ) {
    return {
      zone: await createZone(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch('zones/:zoneId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a zone' })
  async updateZone(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(zoneIdParamSchema)) params: ZoneIdParam,
    @Body(new ZodValidationPipe(updateZoneSchema)) body: UpdateZonePayload,
  ) {
    return {
      zone: await updateZone(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.zoneId,
        body,
      ),
    };
  }

  @Post('rooms')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a room inside a floor, optionally linked to a zone' })
  async createRoom(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(createRoomSchema)) body: CreateRoomPayload,
  ) {
    return {
      room: await createRoom(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch('rooms/:roomId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a room' })
  async updateRoom(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(roomIdParamSchema)) params: RoomIdParam,
    @Body(new ZodValidationPipe(updateRoomSchema)) body: UpdateRoomPayload,
  ) {
    return {
      room: await updateRoom(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.roomId,
        body,
      ),
    };
  }

  @Post('lots')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a work lot in the project' })
  async createLot(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(createLotSchema)) body: CreateLotPayload,
  ) {
    return {
      lot: await createLot(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch('lots/:lotId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a work lot' })
  async updateLot(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(lotIdParamSchema)) params: LotIdParam,
    @Body(new ZodValidationPipe(updateLotSchema)) body: UpdateLotPayload,
  ) {
    return {
      lot: await updateLot(this.db, params.tenantId, user.id, params.projectId, params.lotId, body),
    };
  }
}
