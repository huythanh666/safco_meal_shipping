import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { OrderStatus, RoleCode } from '@prisma/client';
import type { Response } from 'express';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../common/auth-guards';
import {
  AssignShipperDto,
  CancelOrderDto,
  CompleteDeliveryDto,
  CreateOrderDto,
  UpdateOrderStatusDto,
} from './orders.dto';
import { OrdersService } from './orders.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('orders')
  @Roles(RoleCode.CUSTOMER, RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
  async createOrder(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() dto: CreateOrderDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { order, idempotentReplay } = await this.ordersService.createOrder(
      user.id,
      idempotencyKey,
      dto,
    );
    res.setHeader('X-Idempotent-Replay', idempotentReplay ? 'true' : 'false');
    return order;
  }

  @Get('orders/my')
  @Roles(RoleCode.CUSTOMER, RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
  getMyOrders(@CurrentUser() user: AuthUser, @Query('status') status?: OrderStatus) {
    return this.ordersService.getMyOrders(user.id, status);
  }

  @Get('orders/:id')
  getOrderDetail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.getOrderDetail(id, user);
  }

  @Post('orders/:id/cancel')
  @Roles(RoleCode.CUSTOMER, RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
  cancelOrder(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CancelOrderDto,
  ) {
    return this.ordersService.cancelOrder(id, user, dto.reason);
  }

  @Get('admin/orders')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  adminListOrders(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: OrderStatus,
    @Query('search') search?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.ordersService.adminListOrders(user, status, search, branchId);
  }

  @Patch('admin/orders/:id/status')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  adminUpdateStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.adminUpdateStatus(id, user, dto);
  }

  @Patch('admin/orders/:id/assign-shipper')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  adminAssignShipper(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AssignShipperDto,
  ) {
    return this.ordersService.adminAssignShipper(id, user, dto);
  }

  @Get('shipper/orders')
  @Roles(RoleCode.SHIPPER)
  shipperListAssignedOrders(@CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperListAssignedOrders(shipper.id);
  }

  @Get('shipper/orders/history')
  @Roles(RoleCode.SHIPPER)
  shipperHistory(@CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperHistory(shipper.id);
  }

  @Patch('shipper/orders/:id/pickup')
  @Roles(RoleCode.SHIPPER)
  shipperPickupOrder(@Param('id') id: string, @CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperPickupOrder(id, shipper.id);
  }

  @Patch('shipper/orders/:id/complete')
  @Roles(RoleCode.SHIPPER)
  shipperCompleteOrder(
    @Param('id') id: string,
    @CurrentUser() shipper: AuthUser,
    @Body() dto: CompleteDeliveryDto,
  ) {
    return this.ordersService.shipperCompleteOrder(id, shipper.id, dto);
  }
}
