import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  RequirePermissions,
  Roles,
  RolesGuard,
} from '../common/auth-guards';
import {
  CreateExpenseDto,
  DatePreset,
  KitchenUpdateOrderDto,
  ProcessRefundDto,
  ReportsService,
} from './reports.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // Executive & Branch Financial Reports (Blocked for KITCHEN_STAFF & SHIPPER)
  @Get('reports/executive')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @RequirePermissions('profit.view')
  getExecutiveAnalytics(
    @CurrentUser() user: AuthUser,
    @Query('preset') preset?: DatePreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.reportsService.getExecutiveAnalytics(
      user,
      preset || 'today',
      from,
      to,
      branchId,
    );
  }

  // Accountant Endpoints
  @Get('accountant/overview')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ACCOUNTANT)
  getAccountantOverview(
    @CurrentUser() user: AuthUser,
    @Query('preset') preset?: DatePreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.reportsService.getAccountantOverview(
      user,
      preset || 'this_month',
      from,
      to,
      branchId,
    );
  }

  @Post('accountant/expenses')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ACCOUNTANT)
  createExpense(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto) {
    return this.reportsService.createExpense(user, dto);
  }

  @Patch('accountant/payments/:id/reconcile')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ACCOUNTANT)
  reconcilePayment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.reportsService.reconcilePayment(user, id);
  }

  @Patch('accountant/refunds/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ACCOUNTANT)
  processRefund(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ProcessRefundDto,
  ) {
    return this.reportsService.processRefund(user, id, dto);
  }

  @Get('accountant/export')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ACCOUNTANT)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="safco-bao-cao-tai-chinh.csv"')
  exportCsv(
    @CurrentUser() user: AuthUser,
    @Query('preset') preset?: DatePreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.reportsService.exportFinancialCsv(
      user,
      preset || 'this_month',
      from,
      to,
      branchId,
    );
  }

  // Kitchen Staff Endpoints (Zero COGS/Profit access!)
  @Get('kitchen/dashboard')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.KITCHEN_STAFF)
  getKitchenDashboard(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string) {
    return this.reportsService.getKitchenDashboard(user, branchId);
  }

  @Patch('kitchen/orders/:id/status')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.KITCHEN_STAFF)
  kitchenUpdateOrderStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: KitchenUpdateOrderDto,
  ) {
    return this.reportsService.kitchenUpdateOrderStatus(user, id, dto);
  }
}
