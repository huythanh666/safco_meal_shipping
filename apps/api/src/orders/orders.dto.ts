import { OrderStatus, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class OrderItemInputDto {
  @IsUUID('all', { message: 'foodId phải là UUID hợp lệ' })
  foodId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  quantity!: number;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CreateOrderDto {
  @IsOptional()
  @IsUUID('all', { message: 'branchId phải là UUID hợp lệ' })
  branchId?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Giỏ hàng không được trống' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items!: OrderItemInputDto[];

  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập tên người nhận' })
  receiverName!: string;

  @IsString()
  @MinLength(9, { message: 'Số điện thoại nhận hàng không hợp lệ' })
  receiverPhone!: string;

  @IsString()
  @MinLength(5, { message: 'Vui lòng nhập địa chỉ giao hàng chi tiết' })
  deliveryAddress!: string;

  @IsString()
  @MinLength(2)
  deliverySlot!: string;

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsString()
  promoCode?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @IsOptional()
  @IsString()
  note?: string;
}

export class AssignShipperDto {
  @IsUUID()
  shipperId!: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CompleteDeliveryDto {
  @IsOptional()
  @IsString()
  deliveryNote?: string;
}
