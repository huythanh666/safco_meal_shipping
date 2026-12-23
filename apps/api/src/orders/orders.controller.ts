import {
  Body,
  Controller,
  Get,
  Headers,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Res,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { OrderStatus, RoleCode } from '@prisma/client';
import type { Response } from 'express';
import { Observable } from 'rxjs';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../common/auth-guards';
import { OrderEventsService } from '../common/order-events.module';
import {
  AssignShipperDto,
  CancelOrderDto,
  CompleteDeliveryDto,
  CreateOrderDto,
  UpdateOrderStatusDto,
} from './orders.dto';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly orderEvents: OrderEventsService,
  ) {}

  // --- Public Guest Patient Ordering & Tracking (NO LOGIN REQUIRED) ---
  @Post('orders/guest')
  async createGuestOrder(
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() dto: CreateOrderDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { order, idempotentReplay } = await this.ordersService.createOrder(
      null,
      idempotencyKey,
      dto,
    );
    res.setHeader('X-Idempotent-Replay', idempotentReplay ? 'true' : 'false');
    return order;
  }

  @Get('orders/lookup')
  lookupByPhone(@Query('phone') phone: string) {
    return this.ordersService.lookupOrdersByPhone(phone || '');
  }

  @Get('orders/guest/:id')
  getGuestOrderDetail(
    @Param('id') id: string,
    @Query('token') token?: string,
    @Query('phone') phone?: string,
  ) {
    return this.ordersService.getGuestOrderDetail(id, token, phone);
  }

  @Sse('orders/guest/:id/stream')
  async streamGuestOrder(
    @Param('id') id: string,
    @Query('token') token?: string,
    @Query('phone') phone?: string,
  ): Promise<Observable<MessageEvent>> {
    await this.ordersService.getGuestOrderDetail(id, token, phone);
    return this.orderEvents.streamForOrder(id);
  }

  @Post('orders/guest/:id/cancel')
  cancelGuestOrder(@Param('id') id: string, @Body() dto: CancelOrderDto) {
    return this.ordersService.cancelGuestOrder(
      id,
      { token: dto.token, phone: dto.phone },
      dto.reason,
    );
  }

  // --- Authenticated Customer Orders ---
  @UseGuards(JwtAuthGuard, RolesGuard)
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

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Sse('orders/stream')
  @Roles(
    RoleCode.SUPER_ADMIN,
    RoleCode.ADMIN,
    RoleCode.ACCOUNTANT,
    RoleCode.KITCHEN_STAFF,
    RoleCode.SHIPPER,
  )
  streamStaffOrders(@CurrentUser() user: AuthUser): Observable<MessageEvent> {
    return this.orderEvents.streamForUser(user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('orders/my')
  @Roles(RoleCode.CUSTOMER, RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
  getMyOrders(@CurrentUser() user: AuthUser, @Query('status') status?: OrderStatus) {
    return this.ordersService.getMyOrders(user.id, status);
  }

  @UseGuards(JwtAuthGuard)
  @Sse('orders/:id/stream')
  async streamOrderDetail(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<Observable<MessageEvent>> {
    await this.ordersService.getOrderDetail(id, user);
    return this.orderEvents.streamForOrder(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('orders/:id')
  getOrderDetail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.getOrderDetail(id, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('orders/:id/cancel')
  @Roles(RoleCode.CUSTOMER, RoleCode.ADMIN, RoleCode.SUPER_ADMIN)
  cancelOrder(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CancelOrderDto,
  ) {
    return this.ordersService.cancelOrder(id, user, dto.reason);
  }

  // --- Admin & Super Admin Orders ---
  @UseGuards(JwtAuthGuard, RolesGuard)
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

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch('admin/orders/:id/status')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  adminUpdateStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.adminUpdateStatus(id, user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch('admin/orders/:id/assign-shipper')
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  adminAssignShipper(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AssignShipperDto,
  ) {
    return this.ordersService.adminAssignShipper(id, user, dto);
  }

  // --- Shipper Orders ---
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('shipper/orders')
  @Roles(RoleCode.SHIPPER)
  shipperListAssignedOrders(@CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperListAssignedOrders(shipper.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('shipper/orders/history')
  @Roles(RoleCode.SHIPPER)
  shipperHistory(@CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperHistory(shipper.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch('shipper/orders/:id/pickup')
  @Roles(RoleCode.SHIPPER)
  shipperPickupOrder(@Param('id') id: string, @CurrentUser() shipper: AuthUser) {
    return this.ordersService.shipperPickupOrder(id, shipper.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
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
