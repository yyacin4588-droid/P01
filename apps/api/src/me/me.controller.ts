import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listTenantsForUser } from '@p01/db';
import { AllowUnverifiedEmail, CurrentUser, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('me')
@ApiBearerAuth()
@Controller('api/v1/me')
@UseGuards(SessionGuard)
@AllowUnverifiedEmail()
export class MeController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Return the authenticated user and their tenant memberships' })
  async me(@CurrentUser() user: AuthUser) {
    const memberships = await listTenantsForUser(this.db, user.id);
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image ?? null,
        locale: user.locale ?? null,
        emailVerified: user.emailVerified ?? false,
        twoFactorEnabled: user.twoFactorEnabled ?? false,
      },
      memberships,
    };
  }
}
