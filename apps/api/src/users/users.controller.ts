import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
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
  CreateBranchDto,
  CreateShipperDto,
  CreateStaffDto,
  UpdateBranchDto,
  UpdateCustomerDto,
  UpdateRolePermissionsDto,
  UpdateShipperStatusDto,
  UpdateShipperVehicleDto,
  UpdateStaffDto,
  UpdateStaffRoleDto,
  UsersService,
} from './users.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('admin/dashboard')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  getDashboard(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string) {
    return this.usersService.getAdminDashboard(user, branchId);
  }

  @Get('admin/customers')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  listCustomers(@CurrentUser() user: AuthUser) {
    return this.usersService.listCustomers(user);
  }

  @Patch('admin/customers/:id/toggle-active')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  toggleCustomerActive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.toggleCustomerActive(user, id);
  }

  @Patch('admin/customers/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  updateCustomer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.usersService.updateCustomer(user, id, dto);
  }

  @Delete('admin/customers/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  deleteCustomer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.deleteCustomer(user, id);
  }

  @Get('admin/shippers')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  listShippers(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string) {
    return this.usersService.listShippers(user, branchId);
  }

  @Post('admin/shippers')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  createShipper(@CurrentUser() user: AuthUser, @Body() dto: CreateShipperDto) {
    return this.usersService.createShipper(user, dto);
  }

  @Patch('admin/shippers/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  updateShipper(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateShipperVehicleDto,
  ) {
    return this.usersService.updateShipper(user, id, dto);
  }

  @Delete('admin/shippers/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  deleteShipper(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.deleteShipper(user, id);
  }

  @Patch('admin/shippers/:id/status')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  adminUpdateShipperStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateShipperStatusDto,
  ) {
    return this.usersService.updateShipper(user, id, { shipperStatus: dto.shipperStatus });
  }

  @Patch('shipper/status')
  @Roles(RoleCode.SHIPPER)
  shipperUpdateOwnStatus(@CurrentUser() shipper: AuthUser, @Body() dto: UpdateShipperStatusDto) {
    return this.usersService.updateShipperStatus(shipper.id, dto.shipperStatus);
  }

  // Staff & RBAC
  @Get('admin/staff')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  listStaff(@CurrentUser() user: AuthUser) {
    return this.usersService.listStaff(user);
  }

  @Post('admin/staff')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  createStaff(@CurrentUser() user: AuthUser, @Body() dto: CreateStaffDto) {
    return this.usersService.createStaff(user, dto);
  }

  @Patch('admin/staff/:id/role')
  @Roles(RoleCode.SUPER_ADMIN)
  updateStaffRole(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffRoleDto,
  ) {
    return this.usersService.updateStaffRole(user, id, dto);
  }

  @Patch('admin/staff/:id/toggle-active')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  toggleStaffActive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.toggleStaffActive(user, id);
  }

  @Patch('admin/staff/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  updateStaff(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.usersService.updateStaff(user, id, dto);
  }

  @Delete('admin/staff/:id')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  deleteStaff(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.deleteStaff(user, id);
  }

  @Get('admin/roles-permissions')
  @Roles(RoleCode.SUPER_ADMIN)
  listRolesAndPermissions() {
    return this.usersService.listRolesAndPermissions();
  }

  @Patch('admin/roles/:roleCode/permissions')
  @Roles(RoleCode.SUPER_ADMIN)
  updateRolePermissions(
    @CurrentUser() user: AuthUser,
    @Param('roleCode') roleCode: RoleCode,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.usersService.updateRolePermissions(user, roleCode, dto);
  }

  // Branches (SUPER_ADMIN)
  @Get('admin/branches')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  listBranchesAdmin() {
    return this.usersService.listBranchesAdmin();
  }

  @Post('admin/branches')
  @Roles(RoleCode.SUPER_ADMIN)
  createBranch(@CurrentUser() user: AuthUser, @Body() dto: CreateBranchDto) {
    return this.usersService.createBranch(user, dto);
  }

  @Patch('admin/branches/:id/toggle')
  @Roles(RoleCode.SUPER_ADMIN)
  toggleBranch(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.toggleBranch(user, id);
  }

  @Patch('admin/branches/:id')
  @Roles(RoleCode.SUPER_ADMIN)
  updateBranch(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.usersService.updateBranch(user, id, dto);
  }

  @Delete('admin/branches/:id')
  @Roles(RoleCode.SUPER_ADMIN)
  deleteBranch(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.deleteBranch(user, id);
  }

  // Audit Logs
  @Get('admin/audit-logs')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @RequirePermissions('audit.view')
  listAuditLogs(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string) {
    return this.usersService.listAuditLogs(user, branchId);
  }
}
