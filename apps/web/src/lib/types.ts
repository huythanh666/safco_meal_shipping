export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'ACCOUNTANT'
  | 'KITCHEN_STAFF'
  | 'SHIPPER'
  | 'CUSTOMER';

export type ShipperStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';
export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentMethod = 'COD' | 'BANK_TRANSFER' | 'SAFCO_WALLET';
export type PaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED' | 'FAILED';

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  isActive?: boolean;
  _count?: { orders: number; userRoles: number };
}

export interface Address {
  id: string;
  label: string;
  receiverName: string;
  phone: string;
  fullAddress: string;
  isDefault: boolean;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  address?: string | null;
  companyBranch?: string | null;
  addresses?: Address[];
  role: UserRole;
  roleName?: string;
  branchId?: string | null;
  branchName?: string | null;
  permissions: string[];
  isActive: boolean;
  shipperStatus?: ShipperStatus;
  vehiclePlate?: string | null;
  vehicleBrand?: string | null;
  vehicleColor?: string | null;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  sortOrder: number;
  _count?: { foods: number };
}

export interface Food {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  ingredients?: string | null;
  calories?: number | null;
  price: number;
  originalPrice?: number | null;
  costPrice?: number;
  stock: number;
  soldCount: number;
  imageUrl: string;
  tags: string[];
  isFeatured: boolean;
  isAvailable: boolean;
  category?: {
    id: string;
    name: string;
    slug: string;
    icon?: string | null;
  };
}

export interface OrderItem {
  id: string;
  foodId: string;
  foodName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  note?: string | null;
  food?: { id: string; slug: string; imageUrl: string };
}

export interface Order {
  id: string;
  orderCode: string;
  branchId: string;
  branch?: { id: string; code: string; name: string; address?: string; phone?: string };
  userId?: string | null;
  guestAccessToken?: string | null;
  shipperId?: string | null;
  idempotencyKey: string;
  status: OrderStatus;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliverySlot: string;
  note?: string | null;
  cancelReason?: string | null;
  deliveryNote?: string | null;
  assignedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  items: OrderItem[];
  payment?: {
    id: string;
    method: PaymentMethod;
    status: PaymentStatus;
    amount: number;
    transactionRef?: string | null;
    paidAt?: string | null;
    reconciled?: boolean;
  } | null;
  delivery?: {
    id: string;
    status: string;
    vehiclePlate?: string | null;
    vehicleBrand?: string | null;
    vehicleColor?: string | null;
    deliveryNote?: string | null;
  } | null;
  customer?: {
    id: string;
    fullName: string;
    email?: string;
    phone: string;
    companyBranch?: string | null;
  };
  shipper?: {
    id: string;
    fullName: string;
    phone: string;
    vehiclePlate?: string | null;
    vehicleBrand?: string | null;
    vehicleColor?: string | null;
    shipperStatus?: ShipperStatus;
  } | null;
  statusHistory?: Array<{
    id: string;
    fromStatus?: OrderStatus | null;
    toStatus: OrderStatus;
    note?: string | null;
    createdAt: string;
    changedBy?: { id: string; fullName: string; role: UserRole } | null;
  }>;
}
