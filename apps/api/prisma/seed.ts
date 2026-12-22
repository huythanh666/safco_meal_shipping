import {
  DeliveryStatus,
  DiscountType,
  ExpenseCategory,
  InventoryTxType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  RefundStatus,
  RoleCode,
  ShipperStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SAFCO Meal Shipping RBAC + Multi-Branch database...');

  // 1. Branches
  const branchesData = [
    {
      code: 'SAFCO-Q12',
      name: 'Bếp Trung Tâm SAFCO Q12',
      address: '123 Lê Văn Khương, Hiệp Thành, Quận 12, TP.HCM',
      phone: '02837170001',
    },
    {
      code: 'SAFCO-BD',
      name: 'Bếp Vệ Tinh Bà Điểm',
      address: '88 Phan Văn Hớn, Bà Điểm, Hóc Môn, TP.HCM',
      phone: '02837170002',
    },
    {
      code: 'SAFCO-CG',
      name: 'Chi Nhánh Cần Giờ',
      address: '15 Duyên Hải, Cần Thạnh, Cần Giờ, TP.HCM',
      phone: '02837170003',
    },
  ];

  const branches: Record<string, string> = {};
  for (const b of branchesData) {
    const saved = await prisma.branch.upsert({
      where: { code: b.code },
      update: { name: b.name, address: b.address, phone: b.phone },
      create: b,
    });
    branches[b.code] = saved.id;
  }

  // 2. Roles & Permissions (matching Image 1 RBAC matrix)
  const rolesData: Array<{ code: RoleCode; name: string; description: string }> = [
    { code: RoleCode.SUPER_ADMIN, name: 'Giám đốc (Super Admin)', description: 'Toàn quyền hệ thống và tất cả chi nhánh' },
    { code: RoleCode.ADMIN, name: 'Quản lý chi nhánh (Admin)', description: 'Quản lý vận hành, thực đơn, nhân sự trong chi nhánh' },
    { code: RoleCode.ACCOUNTANT, name: 'Kế toán (Accountant)', description: 'Doanh thu, giá vốn, chi phí, đối soát và hoàn tiền' },
    { code: RoleCode.KITCHEN_STAFF, name: 'Nhân viên bếp (Kitchen)', description: 'Chế biến đơn hàng, xem định lượng BOM (không xem giá vốn/lợi nhuận)' },
    { code: RoleCode.SHIPPER, name: 'Nhân viên giao hàng (Shipper)', description: 'Nhận và giao đơn được phân công' },
    { code: RoleCode.CUSTOMER, name: 'Khách hàng', description: 'Đặt món và theo dõi giao hàng' },
  ];

  const roles: Record<RoleCode, string> = {} as any;
  for (const r of rolesData) {
    const saved = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roles[r.code] = saved.id;
  }

  const permissionsData = [
    { code: 'revenue.view_all', name: 'Xem doanh thu toàn hệ thống', module: 'finance' },
    { code: 'revenue.view_branch', name: 'Xem doanh thu chi nhánh', module: 'finance' },
    { code: 'revenue.view_today_only', name: 'Xem tổng doanh thu trong ngày (Bếp)', module: 'kitchen' },
    { code: 'profit.view', name: 'Xem lợi nhuận & giá vốn (COGS)', module: 'finance' },
    { code: 'finance.reports', name: 'Xem & xuất báo cáo tài chính', module: 'finance' },
    { code: 'expenses.manage', name: 'Ghi nhận chi phí vận hành', module: 'finance' },
    { code: 'refunds.manage', name: 'Quản lý hoàn tiền & đối soát', module: 'finance' },
    { code: 'orders.manage', name: 'Quản lý đơn hàng chi nhánh', module: 'orders' },
    { code: 'orders.view', name: 'Xem danh sách đơn hàng', module: 'orders' },
    { code: 'orders.prepare', name: 'Cập nhật trạng thái chế biến bếp', module: 'kitchen' },
    { code: 'orders.deliver', name: 'Giao nhận đơn hàng', module: 'delivery' },
    { code: 'foods.manage', name: 'Quản lý thực đơn & giá bán', module: 'menu' },
    { code: 'foods.view', name: 'Xem danh sách món ăn', module: 'menu' },
    { code: 'promotions.manage', name: 'Quản lý khuyến mãi', module: 'menu' },
    { code: 'ingredients.manage', name: 'Quản lý nguyên liệu & nhập kho', module: 'kitchen' },
    { code: 'ingredients.view_bom', name: 'Xem định lượng nguyên liệu cần chế biến', module: 'kitchen' },
    { code: 'staff.manage_all', name: 'Quản lý nhân viên toàn hệ thống', module: 'users' },
    { code: 'staff.manage_branch', name: 'Quản lý nhân viên chi nhánh', module: 'users' },
    { code: 'users.manage_roles', name: 'Phân quyền & quản lý tài khoản', module: 'users' },
    { code: 'branches.manage', name: 'Quản lý chi nhánh', module: 'branches' },
    { code: 'audit.view', name: 'Xem nhật ký hoạt động', module: 'audit' },
  ];

  const perms: Record<string, string> = {};
  for (const p of permissionsData) {
    const saved = await prisma.permission.upsert({
      where: { code: p.code },
      update: { name: p.name, module: p.module },
      create: p,
    });
    perms[p.code] = saved.id;
  }

  const rolePermMatrix: Record<RoleCode, string[]> = {
    SUPER_ADMIN: Object.keys(perms),
    ADMIN: [
      'revenue.view_branch',
      'profit.view',
      'finance.reports',
      'orders.manage',
      'orders.view',
      'foods.manage',
      'foods.view',
      'promotions.manage',
      'ingredients.manage',
      'ingredients.view_bom',
      'staff.manage_branch',
      'audit.view',
    ],
    ACCOUNTANT: [
      'revenue.view_branch',
      'revenue.view_all',
      'profit.view',
      'finance.reports',
      'expenses.manage',
      'refunds.manage',
      'orders.view',
      'ingredients.view_bom',
      'audit.view',
    ],
    KITCHEN_STAFF: [
      'orders.prepare',
      'foods.view',
      'ingredients.view_bom',
      'revenue.view_today_only', // Toggleable by Super Admin!
    ],
    SHIPPER: ['orders.deliver'],
    CUSTOMER: [],
  };

  for (const [roleCode, permCodes] of Object.entries(rolePermMatrix) as [RoleCode, string[]][]) {
    const roleId = roles[roleCode];
    await prisma.rolePermission.deleteMany({ where: { roleId } });
    if (permCodes.length > 0) {
      await prisma.rolePermission.createMany({
        data: permCodes.map((code) => ({ roleId, permissionId: perms[code] })),
        skipDuplicates: true,
      });
    }
  }

  // 3. Users across all 6 roles
  const passwordHash = await bcrypt.hash('Safco@2026', 10);

  async function upsertStaff(input: {
    email: string;
    fullName: string;
    phone: string;
    role: RoleCode;
    branchCode: string | null;
    shipperStatus?: ShipperStatus;
    vehiclePlate?: string;
    vehicleBrand?: string;
    vehicleColor?: string;
  }) {
    const user = await prisma.user.upsert({
      where: { email: input.email },
      update: {
        fullName: input.fullName,
        phone: input.phone,
        vehiclePlate: input.vehiclePlate ?? null,
        vehicleBrand: input.vehicleBrand ?? null,
        vehicleColor: input.vehicleColor ?? null,
      },
      create: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        phone: input.phone,
        shipperStatus: input.shipperStatus ?? ShipperStatus.AVAILABLE,
        vehiclePlate: input.vehiclePlate ?? null,
        vehicleBrand: input.vehicleBrand ?? null,
        vehicleColor: input.vehicleColor ?? null,
      },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: roles[input.role] } },
      update: { branchId: input.branchCode ? branches[input.branchCode] : null },
      create: {
        userId: user.id,
        roleId: roles[input.role],
        branchId: input.branchCode ? branches[input.branchCode] : null,
      },
    });
    return user;
  }

  const superAdmin = await upsertStaff({
    email: 'giamdoc@safco.vn',
    fullName: 'Trần Quốc Bảo (Giám Đốc)',
    phone: '0901000000',
    role: RoleCode.SUPER_ADMIN,
    branchCode: null,
  });

  const adminQ12 = await upsertStaff({
    email: 'admin@safco.vn',
    fullName: 'Quản Lý Chi Nhánh Q12',
    phone: '0901000001',
    role: RoleCode.ADMIN,
    branchCode: 'SAFCO-Q12',
  });

  await upsertStaff({
    email: 'admin.badiem@safco.vn',
    fullName: 'Quản Lý Bếp Bà Điểm',
    phone: '0901000002',
    role: RoleCode.ADMIN,
    branchCode: 'SAFCO-BD',
  });

  const accountant = await upsertStaff({
    email: 'ketoan@safco.vn',
    fullName: 'Phạm Ngọc Hân (Kế Toán)',
    phone: '0901000003',
    role: RoleCode.ACCOUNTANT,
    branchCode: 'SAFCO-Q12',
  });

  const kitchenQ12 = await upsertStaff({
    email: 'bep@safco.vn',
    fullName: 'Nguyễn Thanh Hải (Bếp Trưởng Q12)',
    phone: '0901000004',
    role: RoleCode.KITCHEN_STAFF,
    branchCode: 'SAFCO-Q12',
  });

  const shipper1 = await upsertStaff({
    email: 'shipper1@safco.vn',
    fullName: 'Lê Hoàng Nam',
    phone: '0912555666',
    role: RoleCode.SHIPPER,
    branchCode: 'SAFCO-Q12',
    shipperStatus: ShipperStatus.AVAILABLE,
    vehiclePlate: '59C1-889.21',
    vehicleBrand: 'Honda Wave Alpha 110cc',
    vehicleColor: 'Xanh Đen',
  });

  const shipper2 = await upsertStaff({
    email: 'shipper2@safco.vn',
    fullName: 'Phạm Văn Hùng',
    phone: '0912777888',
    role: RoleCode.SHIPPER,
    branchCode: 'SAFCO-BD',
    shipperStatus: ShipperStatus.BUSY,
    vehiclePlate: '59Y2-456.10',
    vehicleBrand: 'Yamaha Sirius FI',
    vehicleColor: 'Trắng Đỏ',
  });

  const customer1 = await upsertStaff({
    email: 'khachhang@safco.vn',
    fullName: 'Nguyễn Minh Tuấn',
    phone: '0908111222',
    role: RoleCode.CUSTOMER,
    branchCode: null,
  });

  const custProfile1 = await prisma.customer.upsert({
    where: { userId: customer1.id },
    update: { companyBranch: 'Khối Văn Phòng SAFCO' },
    create: { userId: customer1.id, companyBranch: 'Khối Văn Phòng SAFCO', loyaltyPoints: 120 },
  });

  const addrCount1 = await prisma.address.count({ where: { customerId: custProfile1.id } });
  if (addrCount1 === 0) {
    await prisma.address.createMany({
      data: [
        {
          customerId: custProfile1.id,
          label: 'Văn phòng công ty',
          receiverName: customer1.fullName,
          phone: customer1.phone,
          fullAddress: 'Tòa nhà SAFCO Tower, 123 Lê Văn Khương, Quận 12, TP.HCM',
          isDefault: true,
        },
        {
          customerId: custProfile1.id,
          label: 'Nhà riêng',
          receiverName: customer1.fullName,
          phone: customer1.phone,
          fullAddress: '72 Nguyễn Thị Búp, Hiệp Thành, Quận 12, TP.HCM',
          isDefault: false,
        },
      ],
    });
  }

  const customer2 = await upsertStaff({
    email: 'linh.tran@safco.vn',
    fullName: 'Trần Thị Mỹ Linh',
    phone: '0909333444',
    role: RoleCode.CUSTOMER,
    branchCode: null,
  });

  const custProfile2 = await prisma.customer.upsert({
    where: { userId: customer2.id },
    update: { companyBranch: 'Trường THCS Nguyễn Huệ' },
    create: { userId: customer2.id, companyBranch: 'Trường THCS Nguyễn Huệ', loyaltyPoints: 60 },
  });

  if ((await prisma.address.count({ where: { customerId: custProfile2.id } })) === 0) {
    await prisma.address.create({
      data: {
        customerId: custProfile2.id,
        label: 'Trường học',
        receiverName: customer2.fullName,
        phone: customer2.phone,
        fullAddress: '45 Nguyễn Ảnh Thủ, Hiệp Thành, Quận 12, TP.HCM',
        isDefault: true,
      },
    });
  }

  // 4. Categories & Products
  const categoryData = [
    { name: 'Cơm Trưa Văn Phòng', slug: 'com-trua-van-phong', description: 'Suất cơm đầy đủ món mặn, món xào, canh nóng chuẩn bếp SAFCO', icon: '🍱', sortOrder: 1 },
    { name: 'Cơm Gà & Thịt Nướng', slug: 'com-ga-thit-nuong', description: 'Thịt tươi VietGAP tẩm ướp gia vị tự nhiên nướng mỗi sáng', icon: '🍗', sortOrder: 2 },
    { name: 'Món Nước & Bún Phở', slug: 'mon-nuoc-bun-pho', description: 'Nước dùng hầm xương 8 tiếng không bột ngọt công nghiệp', icon: '🍜', sortOrder: 3 },
    { name: 'Thực Đơn Healthy / Eat Clean', slug: 'healthy-eat-clean', description: 'Gạo lứt, ức gà áp chảo, rau củ hấp kiểm soát calories', icon: '🥗', sortOrder: 4 },
    { name: 'Đồ Uống & Tráng Miệng', slug: 'do-uong-trang-mieng', description: 'Nước ép trái cây tươi, sữa hạt và chè thanh mát', icon: '🥤', sortOrder: 5 },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoryData) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, icon: cat.icon, sortOrder: cat.sortOrder },
      create: cat,
    });
    categories[cat.slug] = saved.id;
  }

  const productsData = [
    {
      categorySlug: 'com-trua-van-phong',
      name: 'Cơm Sườn Non Rim Mặn Ngọt SAFCO',
      slug: 'com-suon-non-rim-man-ngot',
      description: 'Sườn non heo tươi VietGAP rim nước dừa xiêm, ăn kèm dưa cải chua, trứng ốp la và canh bí đỏ thịt bằm.',
      ingredients: 'Gạo ST25 (220g), Sườn non heo (160g), Trứng gà, Bí đỏ, Hành lá',
      calories: 680,
      price: 45000,
      originalPrice: 52000,
      costPrice: 21500,
      stock: 85,
      soldCount: 342,
      imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80',
      tags: ['Bán chạy', 'Suất trưa chuẩn'],
      isFeatured: true,
    },
    {
      categorySlug: 'com-trua-van-phong',
      name: 'Cơm Cá Thu Kho Thơm Tiêu Xanh',
      slug: 'com-ca-thu-kho-thom-tieu-xanh',
      description: 'Cá thu tươi cắt khúc kho thơm và tiêu xanh đậm đà, đi kèm đậu que xào tỏi và canh chua rau muống.',
      ingredients: 'Gạo ST25, Cá thu biển tươi (150g), Thơm, Tiêu xanh, Đậu que, Rau muống',
      calories: 610,
      price: 48000,
      originalPrice: 55000,
      costPrice: 24000,
      stock: 42,
      soldCount: 215,
      imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80',
      tags: ['Hải sản tươi', 'Giàu Omega-3'],
      isFeatured: true,
    },
    {
      categorySlug: 'com-trua-van-phong',
      name: 'Cơm Thịt Kho Trứng Cút Nước Dừa',
      slug: 'com-thit-kho-trung-cut',
      description: 'Thịt ba rọi rút sườn kho mềm cùng trứng cút, thơm béo vị nước dừa tươi, kèm rau luộc chấm kho quẹt.',
      ingredients: 'Gạo thơm, Thịt ba rọi (150g), Trứng cút (4 quả), Nước dừa tươi, Cải ngọt',
      calories: 720,
      price: 42000,
      originalPrice: null,
      costPrice: 19500,
      stock: 110,
      soldCount: 410,
      imageUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80',
      tags: ['Món truyền thống', 'Bán chạy'],
      isFeatured: true,
    },
    {
      categorySlug: 'com-ga-thit-nuong',
      name: 'Cơm Đùi Gà Nướng Mật Ong Lá Chanh',
      slug: 'com-dui-ga-nuong-mat-ong',
      description: 'Đùi gà góc tư nướng vàng giòn lớp da với mật ong rừng và lá chanh, dùng kèm cơm nghệ dẻo thơm.',
      ingredients: 'Cơm gạo dẻo nấu nghệ, Đùi gà góc tư (220g), Mật ong nguyên chất, Xà lách',
      calories: 740,
      price: 52000,
      originalPrice: 59000,
      costPrice: 25000,
      stock: 56,
      soldCount: 289,
      imageUrl: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=900&q=80',
      tags: ['Nướng mỗi sáng', 'Đặc biệt'],
      isFeatured: true,
    },
    {
      categorySlug: 'com-ga-thit-nuong',
      name: 'Cơm Tấm Sườn Cốt Lết Nướng Than Hoa',
      slug: 'com-tam-suon-cot-let-nuong',
      description: 'Miếng sườn cốt lết dày mềm ướp sả mật ong nướng than hoa thơm lừng, kèm chả trứng hấp và đồ chua.',
      ingredients: 'Tấm thơm, Sườn cốt lết (180g), Chả trứng, Mỡ hành, Nước mắm chua ngọt',
      calories: 760,
      price: 49000,
      originalPrice: null,
      costPrice: 23000,
      stock: 64,
      soldCount: 318,
      imageUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80',
      tags: ['Bán chạy', 'Truyền thống'],
      isFeatured: false,
    },
    {
      categorySlug: 'mon-nuoc-bun-pho',
      name: 'Bún Thịt Nướng Chả Giò SAFCO',
      slug: 'bun-thit-nuong-cha-gio',
      description: 'Bún tươi sợi nhỏ ăn kèm thịt nạc vai nướng thơm, chả giò rế giòn rụm, rau sống sạch và đậu phộng rang.',
      ingredients: 'Bún tươi (200g), Thịt nạc vai (130g), Chả giò (2 cuốn), Xà lách, Dưa leo',
      calories: 590,
      price: 44000,
      originalPrice: 48000,
      costPrice: 20000,
      stock: 48,
      soldCount: 190,
      imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80',
      tags: ['Thanh mát', 'Rau sạch VietGAP'],
      isFeatured: false,
    },
    {
      categorySlug: 'mon-nuoc-bun-pho',
      name: 'Phở Bò Tái Nạm Nước Dùng Hầm 8 Giờ',
      slug: 'pho-bo-tai-nam',
      description: 'Nước dùng phở thanh ngọt tự nhiên từ xương ống bò hầm 8 giờ cùng thảo mộc quế hồi, thịt bò tươi mềm.',
      ingredients: 'Bánh phở tươi, Thịt bò tái nạm (140g), Xương bò hầm, Hành tây, Ngò gai',
      calories: 540,
      price: 55000,
      originalPrice: null,
      costPrice: 27000,
      stock: 35,
      soldCount: 175,
      imageUrl: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=900&q=80',
      tags: ['Nóng hổi', 'Không bột ngọt'],
      isFeatured: true,
    },
    {
      categorySlug: 'healthy-eat-clean',
      name: 'Cơm Gạo Lứt Ức Gà Áp Chảo Sốt Mè Rang',
      slug: 'com-gao-lut-uc-ga-ap-chao',
      description: 'Ức gà phi lê mềm mọng áp chảo dầu ô-liu, ăn cùng cơm gạo lứt dẻo, bông cải xanh, cà rốt và sốt mè rang.',
      ingredients: 'Gạo lứt đỏ (150g), Ức gà phi lê (170g), Bông cải xanh, Bắp ngọt, Sốt mè rang',
      calories: 430,
      price: 54000,
      originalPrice: 60000,
      costPrice: 24500,
      stock: 30,
      soldCount: 240,
      imageUrl: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80',
      tags: ['Eat Clean', '430 kcal', 'Giàu Protein'],
      isFeatured: true,
    },
    {
      categorySlug: 'healthy-eat-clean',
      name: 'Salad Cá Hồi Na Uy & Bơ Sáp Đắk Lắk',
      slug: 'salad-ca-hoi-bo-sap',
      description: 'Cá hồi Na Uy áp chảo vừa chín tới kết hợp cùng bơ sáp, xà lách Romaine thủy canh và sốt chanh dây.',
      ingredients: 'Cá hồi phi lê (130g), Bơ sáp, Xà lách thủy canh, Cà chua bi, Sốt chanh dây',
      calories: 390,
      price: 79000,
      originalPrice: 89000,
      costPrice: 41000,
      stock: 1, // Last 1 item for concurrency testing!
      soldCount: 98,
      imageUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80',
      tags: ['Giới hạn 1 suất cuối', 'High Protein'],
      isFeatured: true,
    },
    {
      categorySlug: 'do-uong-trang-mieng',
      name: 'Nước Ép Cần Tây Táo Xanh Detox',
      slug: 'nuoc-ep-can-tay-tao-xanh',
      description: 'Ép lạnh 100% từ cần tây thủy canh và táo xanh nhập khẩu, không đường tinh luyện, giữ trọn vitamin.',
      ingredients: 'Cần tây tươi, Táo xanh, Chanh tươi',
      calories: 85,
      price: 28000,
      originalPrice: null,
      costPrice: 11000,
      stock: 90,
      soldCount: 156,
      imageUrl: 'https://images.unsplash.com/photo-1610970881699-44a5587cabec?auto=format&fit=crop&w=900&q=80',
      tags: ['Ép lạnh', 'Không đường'],
      isFeatured: false,
    },
    {
      categorySlug: 'do-uong-trang-mieng',
      name: 'Sữa Hạt Óc Chó Hạnh Nhân Ít Đường',
      slug: 'sua-hat-oc-cho-hanh-nhan',
      description: 'Nấu mới mỗi sáng từ hạt óc chó, hạnh nhân rang thơm và đường phèn thanh ngọt.',
      ingredients: 'Hạt óc chó, Hạnh nhân, Đường phèn hữu cơ, Nước tinh khiết',
      calories: 140,
      price: 25000,
      originalPrice: null,
      costPrice: 10500,
      stock: 75,
      soldCount: 204,
      imageUrl: 'https://images.unsplash.com/photo-1556881286-fc6915169721?auto=format&fit=crop&w=900&q=80',
      tags: ['Nấu mỗi sáng', 'Thuần chay'],
      isFeatured: false,
    },
    {
      categorySlug: 'com-trua-van-phong',
      name: 'Cơm Bò Lúc Lắc Khoai Tây Đút Lò',
      slug: 'com-bo-luc-lac-khoai-tay',
      description: 'Thăn bò Úc cắt vuông xào lửa lớn cùng ớt chuông Đà Lạt, hành tây và khoai tây đút lò thơm bơ.',
      ingredients: 'Gạo ST25, Thăn bò (150g), Ớt chuông, Khoai tây, Xà lách xoong',
      calories: 690,
      price: 62000,
      originalPrice: 68000,
      costPrice: 32000,
      stock: 28,
      soldCount: 162,
      imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80',
      tags: ['Bò Úc', 'Đặc biệt'],
      isFeatured: false,
    },
  ];

  const createdProducts: Record<string, { id: string; name: string; price: number; costPrice: number }> = {};
  for (const p of productsData) {
    const { categorySlug, ...rest } = p;
    const saved = await prisma.product.upsert({
      where: { slug: p.slug },
      update: { costPrice: p.costPrice },
      create: { ...rest, categoryId: categories[categorySlug] },
    });
    createdProducts[p.slug] = { id: saved.id, name: saved.name, price: saved.price, costPrice: saved.costPrice };
  }

  // 5. Ingredients, Recipes (BOM), Inventory, Suppliers, Purchase Orders
  const ingData = [
    { sku: 'NVL-GAO-ST25', name: 'Gạo ST25 dẻo thơm', unit: 'gram', unitCost: 30 },
    { sku: 'NVL-SUON-NON', name: 'Sườn non heo VietGAP', unit: 'gram', unitCost: 145 },
    { sku: 'NVL-DUI-GA', name: 'Đùi gà góc tư tươi', unit: 'gram', unitCost: 75 },
    { sku: 'NVL-CA-THU', name: 'Cá thu biển cắt khúc', unit: 'gram', unitCost: 160 },
    { sku: 'NVL-UC-GA', name: 'Ức gà phi lê sạch', unit: 'gram', unitCost: 82 },
    { sku: 'NVL-RAU-XANH', name: 'Rau củ VietGAP tổng hợp', unit: 'gram', unitCost: 28 },
    { sku: 'NVL-TRUNG-GA', name: 'Trứng gà tươi', unit: 'quả', unitCost: 2800 },
  ];

  const ingredients: Record<string, string> = {};
  for (const ing of ingData) {
    const saved = await prisma.ingredient.upsert({
      where: { sku: ing.sku },
      update: { name: ing.name, unit: ing.unit, unitCost: ing.unitCost },
      create: ing,
    });
    ingredients[ing.sku] = saved.id;

    // Seed branch ingredient inventory
    await prisma.inventory.upsert({
      where: { branchId_ingredientId: { branchId: branches['SAFCO-Q12'], ingredientId: saved.id } },
      update: {},
      create: {
        branchId: branches['SAFCO-Q12'],
        ingredientId: saved.id,
        quantity: ing.unit === 'quả' ? 500 : 25000,
        minThreshold: ing.unit === 'quả' ? 100 : 5000,
      },
    });
  }

  // Recipes (BOM) for kitchen preparation
  const recipeMappings: Array<{
    productSlug: string;
    prepNotes: string;
    items: Array<{ sku: string; qty: number }>;
  }> = [
    {
      productSlug: 'com-suon-non-rim-man-ngot',
      prepNotes: 'Ướp sườn 45p trước khi rim nước dừa, chiên trứng ốp la vừa chín tới.',
      items: [
        { sku: 'NVL-GAO-ST25', qty: 220 },
        { sku: 'NVL-SUON-NON', qty: 160 },
        { sku: 'NVL-TRUNG-GA', qty: 1 },
        { sku: 'NVL-RAU-XANH', qty: 100 },
      ],
    },
    {
      productSlug: 'com-dui-ga-nuong-mat-ong',
      prepNotes: 'Nướng lò đối lưu 195°C trong 22 phút, phết mật ong 5 phút cuối.',
      items: [
        { sku: 'NVL-GAO-ST25', qty: 220 },
        { sku: 'NVL-DUI-GA', qty: 220 },
        { sku: 'NVL-RAU-XANH', qty: 80 },
      ],
    },
    {
      productSlug: 'com-ca-thu-kho-thom-tieu-xanh',
      prepNotes: 'Áp chảo sơ cá thu trước khi kho thơm và tiêu xanh để giữ thớ thịt.',
      items: [
        { sku: 'NVL-GAO-ST25', qty: 220 },
        { sku: 'NVL-CA-THU', qty: 150 },
        { sku: 'NVL-RAU-XANH', qty: 120 },
      ],
    },
    {
      productSlug: 'com-gao-lut-uc-ga-ap-chao',
      prepNotes: 'Áp chảo ức gà lửa vừa giữ ẩm, hấp rau củ 4 phút giữ màu xanh.',
      items: [
        { sku: 'NVL-UC-GA', qty: 170 },
        { sku: 'NVL-RAU-XANH', qty: 150 },
      ],
    },
  ];

  for (const r of recipeMappings) {
    const product = createdProducts[r.productSlug];
    if (!product) continue;
    const recipe = await prisma.recipe.upsert({
      where: { productId: product.id },
      update: { prepNotes: r.prepNotes },
      create: { productId: product.id, prepNotes: r.prepNotes },
    });
    for (const item of r.items) {
      await prisma.recipeItem.upsert({
        where: { recipeId_ingredientId: { recipeId: recipe.id, ingredientId: ingredients[item.sku] } },
        update: { quantity: item.qty },
        create: { recipeId: recipe.id, ingredientId: ingredients[item.sku], quantity: item.qty },
      });
    }
  }

  // Supplier + Purchase Order sample
  const supplier = await prisma.supplier.upsert({
    where: { code: 'NCC-VIETGAP-01' },
    update: {},
    create: {
      code: 'NCC-VIETGAP-01',
      name: 'HTX Nông Sản Sạch VietGAP Củ Chi',
      phone: '02838920111',
      address: 'Củ Chi, TP.HCM',
    },
  });

  if ((await prisma.purchaseOrder.count()) === 0) {
    await prisma.purchaseOrder.create({
      data: {
        poCode: 'PO-20261221-001',
        branchId: branches['SAFCO-Q12'],
        supplierId: supplier.id,
        totalAmount: 14500000,
        paidAmount: 10000000, // 4.5M công nợ NCC
        status: 'RECEIVED',
        items: {
          create: [
            {
              ingredientId: ingredients['NVL-SUON-NON'],
              quantity: 50000,
              unitPrice: 145,
              lineTotal: 7250000,
            },
            {
              ingredientId: ingredients['NVL-DUI-GA'],
              quantity: 60000,
              unitPrice: 75,
              lineTotal: 4500000,
            },
            {
              ingredientId: ingredients['NVL-RAU-XANH'],
              quantity: 98214,
              unitPrice: 28,
              lineTotal: 2750000,
            },
          ],
        },
      },
    });
  }

  // 6. Promotions
  await prisma.promotion.upsert({
    where: { code: 'SAFCO10K' },
    update: {},
    create: {
      code: 'SAFCO10K',
      name: 'Giảm 10.000đ đơn từ 80.000đ',
      discountType: DiscountType.FIXED_AMOUNT,
      discountValue: 10000,
      minOrderAmount: 80000,
      branchId: null,
      isActive: true,
    },
  });

  await prisma.promotion.upsert({
    where: { code: 'GIAM10' },
    update: {},
    create: {
      code: 'GIAM10',
      name: 'Ưu đãi 10% Bếp Trung Tâm Q12',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      minOrderAmount: 50000,
      branchId: branches['SAFCO-Q12'],
      isActive: true,
    },
  });

  // 7. Sample Orders + Deliveries + RevenueRecords + Expenses + Refunds + AuditLogs
  if ((await prisma.order.count()) === 0) {
    const f1 = createdProducts['com-suon-non-rim-man-ngot'];
    const f2 = createdProducts['nuoc-ep-can-tay-tao-xanh'];
    const f3 = createdProducts['com-dui-ga-nuong-mat-ong'];
    const f4 = createdProducts['com-ca-thu-kho-thom-tieu-xanh'];

    const now = Date.now();
    const yesterday = new Date(now - 24 * 3600 * 1000);

    // Order 1: COMPLETED today at Q12 (delivered by shipper1)
    const o1Sub = f1.price * 2 + f2.price;
    const o1Cogs = f1.costPrice * 2 + f2.costPrice;
    const o1Total = o1Sub + 15000;
    const o1 = await prisma.order.create({
      data: {
        orderCode: 'SAF-20261221-0001',
        branchId: branches['SAFCO-Q12'],
        userId: customer1.id,
        requesterKey: `user:${customer1.id}`,
        shipperId: shipper1.id,
        idempotencyKey: 'seed-order-0001',
        status: OrderStatus.COMPLETED,
        subtotal: o1Sub,
        shippingFee: 15000,
        discountAmount: 0,
        totalAmount: o1Total,
        cogsTotal: o1Cogs,
        receiverName: customer1.fullName,
        receiverPhone: customer1.phone,
        deliveryAddress: 'Tòa nhà SAFCO Tower, 123 Lê Văn Khương, Quận 12, TP.HCM',
        deliverySlot: '11:30 - 12:00 (Giờ trưa cao điểm)',
        note: 'Ít cơm, thêm đồ chua',
        deliveryNote: 'Đã giao tận tay anh Tuấn tại sảnh A',
        assignedAt: new Date(now - 3 * 3600 * 1000),
        pickedUpAt: new Date(now - 2.5 * 3600 * 1000),
        deliveredAt: new Date(now - 2 * 3600 * 1000),
        items: {
          create: [
            { productId: f1.id, foodName: f1.name, unitPrice: f1.price, unitCost: f1.costPrice, quantity: 2, lineTotal: f1.price * 2 },
            { productId: f2.id, foodName: f2.name, unitPrice: f2.price, unitCost: f2.costPrice, quantity: 1, lineTotal: f2.price },
          ],
        },
        payment: {
          create: {
            method: PaymentMethod.COD,
            status: PaymentStatus.PAID,
            amount: o1Total,
            paidAt: new Date(now - 2 * 3600 * 1000),
            reconciled: true,
            reconciledAt: new Date(now - 1 * 3600 * 1000),
          },
        },
        delivery: {
          create: {
            branchId: branches['SAFCO-Q12'],
            shipperId: shipper1.id,
            status: DeliveryStatus.DELIVERED,
            vehiclePlate: shipper1.vehiclePlate,
            vehicleBrand: shipper1.vehicleBrand,
            vehicleColor: shipper1.vehicleColor,
            deliveryNote: 'Đã giao tận tay anh Tuấn tại sảnh A',
            assignedAt: new Date(now - 3 * 3600 * 1000),
            pickedUpAt: new Date(now - 2.5 * 3600 * 1000),
            deliveredAt: new Date(now - 2 * 3600 * 1000),
          },
        },
        statusHistory: {
          create: [
            { toStatus: OrderStatus.PENDING, changedById: customer1.id, note: 'Khách hàng đặt đơn' },
            { fromStatus: OrderStatus.PENDING, toStatus: OrderStatus.CONFIRMED, changedById: adminQ12.id, note: 'Xác nhận đơn' },
            { fromStatus: OrderStatus.CONFIRMED, toStatus: OrderStatus.PREPARING, changedById: kitchenQ12.id, note: 'Bếp bắt đầu chế biến' },
            { fromStatus: OrderStatus.PREPARING, toStatus: OrderStatus.READY_FOR_PICKUP, changedById: kitchenQ12.id, note: 'Hoàn tất chế biến, chờ Shipper lấy' },
            { fromStatus: OrderStatus.READY_FOR_PICKUP, toStatus: OrderStatus.DELIVERING, changedById: shipper1.id, note: 'Shipper đang giao' },
            { fromStatus: OrderStatus.DELIVERING, toStatus: OrderStatus.COMPLETED, changedById: shipper1.id, note: 'Giao thành công' },
          ],
        },
      },
    });
    await prisma.revenueRecord.create({
      data: {
        branchId: branches['SAFCO-Q12'],
        orderId: o1.id,
        grossRevenue: o1Total,
        cogs: o1Cogs,
        grossProfit: o1Total - o1Cogs,
      },
    });

    // Order 2: DELIVERING today at Q12 (assigned to shipper1 with vehicle info!)
    const o2Sub = f3.price;
    const o2Cogs = f3.costPrice;
    const o2Total = o2Sub + 15000;
    const o2 = await prisma.order.create({
      data: {
        orderCode: 'SAF-20261221-0002',
        branchId: branches['SAFCO-Q12'],
        userId: customer1.id,
        requesterKey: `user:${customer1.id}`,
        shipperId: shipper1.id,
        idempotencyKey: 'seed-order-0002',
        status: OrderStatus.DELIVERING,
        subtotal: o2Sub,
        shippingFee: 15000,
        discountAmount: 0,
        totalAmount: o2Total,
        cogsTotal: o2Cogs,
        receiverName: customer1.fullName,
        receiverPhone: customer1.phone,
        deliveryAddress: 'Tòa nhà SAFCO Tower, 123 Lê Văn Khương, Quận 12, TP.HCM',
        deliverySlot: '11:30 - 12:00 (Giờ trưa cao điểm)',
        note: 'Gọi trước khi tới 5 phút',
        assignedAt: new Date(now - 25 * 60 * 1000),
        pickedUpAt: new Date(now - 10 * 60 * 1000),
        items: {
          create: [
            { productId: f3.id, foodName: f3.name, unitPrice: f3.price, unitCost: f3.costPrice, quantity: 1, lineTotal: f3.price },
          ],
        },
        payment: {
          create: {
            method: PaymentMethod.BANK_TRANSFER,
            status: PaymentStatus.PAID,
            amount: o2Total,
            transactionRef: 'VIETQR-SAFCO-20261221',
            paidAt: new Date(now - 30 * 60 * 1000),
          },
        },
        delivery: {
          create: {
            branchId: branches['SAFCO-Q12'],
            shipperId: shipper1.id,
            status: DeliveryStatus.DELIVERING,
            vehiclePlate: shipper1.vehiclePlate,
            vehicleBrand: shipper1.vehicleBrand,
            vehicleColor: shipper1.vehicleColor,
            assignedAt: new Date(now - 25 * 60 * 1000),
            pickedUpAt: new Date(now - 10 * 60 * 1000),
          },
        },
        statusHistory: {
          create: [
            { toStatus: OrderStatus.PENDING, changedById: customer1.id, note: 'Khách hàng đặt đơn' },
            { fromStatus: OrderStatus.PENDING, toStatus: OrderStatus.CONFIRMED, changedById: adminQ12.id, note: 'Đã xác nhận' },
            { fromStatus: OrderStatus.CONFIRMED, toStatus: OrderStatus.READY_FOR_PICKUP, changedById: adminQ12.id, note: 'Điều phối Shipper Lê Hoàng Nam' },
            { fromStatus: OrderStatus.READY_FOR_PICKUP, toStatus: OrderStatus.DELIVERING, changedById: shipper1.id, note: 'Shipper đang trên đường giao' },
          ],
        },
      },
    });
    await prisma.revenueRecord.create({
      data: {
        branchId: branches['SAFCO-Q12'],
        orderId: o2.id,
        grossRevenue: o2Total,
        cogs: o2Cogs,
        grossProfit: o2Total - o2Cogs,
      },
    });

    // Order 3: CONFIRMED waiting for Kitchen at Q12
    const o3Sub = f1.price + f3.price;
    const o3Cogs = f1.costPrice + f3.costPrice;
    const o3Total = o3Sub + 15000;
    const o3 = await prisma.order.create({
      data: {
        orderCode: 'SAF-20261221-0003',
        branchId: branches['SAFCO-Q12'],
        userId: customer2.id,
        requesterKey: `user:${customer2.id}`,
        idempotencyKey: 'seed-order-0003',
        status: OrderStatus.CONFIRMED,
        subtotal: o3Sub,
        shippingFee: 15000,
        discountAmount: 0,
        totalAmount: o3Total,
        cogsTotal: o3Cogs,
        receiverName: customer2.fullName,
        receiverPhone: customer2.phone,
        deliveryAddress: '45 Nguyễn Ảnh Thủ, Hiệp Thành, Quận 12, TP.HCM',
        deliverySlot: '11:30 - 12:00 (Giờ trưa cao điểm)',
        note: 'Giao tại cổng bảo vệ trường',
        items: {
          create: [
            { productId: f1.id, foodName: f1.name, unitPrice: f1.price, unitCost: f1.costPrice, quantity: 1, lineTotal: f1.price },
            { productId: f3.id, foodName: f3.name, unitPrice: f3.price, unitCost: f3.costPrice, quantity: 1, lineTotal: f3.price },
          ],
        },
        payment: {
          create: {
            method: PaymentMethod.COD,
            status: PaymentStatus.UNPAID,
            amount: o3Total,
          },
        },
        statusHistory: {
          create: [
            { toStatus: OrderStatus.PENDING, changedById: customer2.id, note: 'Đơn mới' },
            { fromStatus: OrderStatus.PENDING, toStatus: OrderStatus.CONFIRMED, changedById: adminQ12.id, note: 'Chuyển xuống Bếp Q12 chế biến' },
          ],
        },
      },
    });
    await prisma.revenueRecord.create({
      data: {
        branchId: branches['SAFCO-Q12'],
        orderId: o3.id,
        grossRevenue: o3Total,
        cogs: o3Cogs,
        grossProfit: o3Total - o3Cogs,
      },
    });

    // Order 4: Yesterday COMPLETED at Bà Điểm branch for branch comparison & time filters
    const o4Sub = f4.price * 4;
    const o4Cogs = f4.costPrice * 4;
    const o4 = await prisma.order.create({
      data: {
        orderCode: 'SAF-20261220-0004',
        branchId: branches['SAFCO-BD'],
        userId: customer2.id,
        requesterKey: `user:${customer2.id}`,
        shipperId: shipper2.id,
        idempotencyKey: 'seed-order-0004',
        status: OrderStatus.COMPLETED,
        subtotal: o4Sub,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: o4Sub,
        cogsTotal: o4Cogs,
        receiverName: customer2.fullName,
        receiverPhone: customer2.phone,
        deliveryAddress: '88 Phan Văn Hớn, Bà Điểm, Hóc Môn, TP.HCM',
        deliverySlot: '11:30 - 12:00 (Giờ trưa cao điểm)',
        assignedAt: yesterday,
        pickedUpAt: yesterday,
        deliveredAt: yesterday,
        createdAt: yesterday,
        items: {
          create: [
            { productId: f4.id, foodName: f4.name, unitPrice: f4.price, unitCost: f4.costPrice, quantity: 4, lineTotal: o4Sub },
          ],
        },
        payment: {
          create: {
            method: PaymentMethod.SAFCO_WALLET,
            status: PaymentStatus.PAID,
            amount: o4Sub,
            paidAt: yesterday,
            reconciled: true,
            reconciledAt: yesterday,
          },
        },
      },
    });
    await prisma.revenueRecord.create({
      data: {
        branchId: branches['SAFCO-BD'],
        orderId: o4.id,
        grossRevenue: o4Sub,
        cogs: o4Cogs,
        grossProfit: o4Sub - o4Cogs,
        recordedAt: yesterday,
      },
    });

    // Order 5: Cancelled order with pending refund for Accountant portal
    const o5 = await prisma.order.create({
      data: {
        orderCode: 'SAF-20261221-0005',
        branchId: branches['SAFCO-Q12'],
        userId: customer1.id,
        requesterKey: `user:${customer1.id}`,
        idempotencyKey: 'seed-order-0005',
        status: OrderStatus.CANCELLED,
        subtotal: f4.price,
        shippingFee: 15000,
        discountAmount: 0,
        totalAmount: f4.price + 15000,
        cogsTotal: f4.costPrice,
        receiverName: customer1.fullName,
        receiverPhone: customer1.phone,
        deliveryAddress: 'Tòa nhà SAFCO Tower Q12',
        deliverySlot: '17:30 - 18:00 (Tối)',
        cancelReason: 'Khách đổi lịch họp đột xuất',
        cancelledAt: new Date(now - 45 * 60 * 1000),
        items: {
          create: [
            { productId: f4.id, foodName: f4.name, unitPrice: f4.price, unitCost: f4.costPrice, quantity: 1, lineTotal: f4.price },
          ],
        },
        payment: {
          create: {
            method: PaymentMethod.BANK_TRANSFER,
            status: PaymentStatus.PAID,
            amount: f4.price + 15000,
            transactionRef: 'VIETQR-REFUND-005',
            paidAt: new Date(now - 60 * 60 * 1000),
          },
        },
      },
    });

    await prisma.refund.create({
      data: {
        orderId: o5.id,
        branchId: branches['SAFCO-Q12'],
        amount: f4.price + 15000,
        reason: 'Khách đã chuyển khoản nhưng hủy đơn trước khi bếp nấu',
        status: RefundStatus.PENDING,
        requestedById: customer1.id,
      },
    });

    // Operating expenses
    await prisma.expense.createMany({
      data: [
        {
          branchId: branches['SAFCO-Q12'],
          category: ExpenseCategory.UTILITIES,
          amount: 45000,
          description: 'Tiền điện, gas bếp trung tâm ngày hôm nay',
          createdById: accountant.id,
        },
        {
          branchId: branches['SAFCO-Q12'],
          category: ExpenseCategory.PACKAGING,
          amount: 25000,
          description: 'Hộp bã mía & đũa muỗng sinh học',
          createdById: accountant.id,
        },
        {
          branchId: branches['SAFCO-BD'],
          category: ExpenseCategory.DELIVERY_FUEL,
          amount: 30000,
          description: 'Phụ cấp xăng xe đội Shipper Bà Điểm',
          expenseDate: yesterday,
          createdById: accountant.id,
        },
      ],
    });

    // Audit Logs
    await prisma.auditLog.createMany({
      data: [
        {
          userId: superAdmin.id,
          action: 'SYSTEM_SEED_INIT',
          entityType: 'System',
          metadata: { note: 'Khởi tạo phân quyền 6 vai trò và 3 chi nhánh SAFCO' },
        },
        {
          userId: adminQ12.id,
          branchId: branches['SAFCO-Q12'],
          action: 'ASSIGN_SHIPPER',
          entityType: 'Order',
          entityId: o2.id,
          metadata: { orderCode: o2.orderCode, shipper: shipper1.fullName, vehiclePlate: shipper1.vehiclePlate },
        },
        {
          userId: kitchenQ12.id,
          branchId: branches['SAFCO-Q12'],
          action: 'KITCHEN_COMPLETE',
          entityType: 'Order',
          entityId: o1.id,
          metadata: { orderCode: o1.orderCode },
        },
      ],
    });

    // Inventory transactions sample
    await prisma.inventoryTransaction.create({
      data: {
        branchId: branches['SAFCO-Q12'],
        productId: f1.id,
        orderId: o1.id,
        changeAmount: -2,
        stockBefore: 87,
        stockAfter: 85,
        reason: InventoryTxType.ORDER_DEDUCT,
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
