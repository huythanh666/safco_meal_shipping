import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';

export const cacheHitRate = new Rate('menu_cache_hit_rate');
export const orderSuccessCount = new Counter('orders_created_count');
export const orderConflictCount = new Counter('orders_stock_conflict_count');

export const options = {
  scenarios: {
    browse_and_order_500_users: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: 100 },
        { duration: '30s', target: 500 }, // Peak: 500 concurrent users
        { duration: '40s', target: 500 },
        { duration: '20s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.05'],
    menu_cache_hit_rate: ['rate>0.80'],
  },
};

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({
      email: __ENV.TEST_EMAIL || 'khachhang@safco.vn',
      password: __ENV.TEST_PASSWORD || 'Safco@2026',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(loginRes, { 'setup login ok': (r) => r.status === 201 || r.status === 200 });
  const authData = loginRes.json();

  const foodsRes = http.get(`${BASE_URL}/menu/foods?limit=20`);
  const foods = foodsRes.json()?.items || [];

  return {
    token: authData?.accessToken,
    foods,
  };
}

export default function (data) {
  // 1. Browse cached categories
  const catRes = http.get(`${BASE_URL}/menu/categories`);
  check(catRes, { 'categories 200': (r) => r.status === 200 });
  cacheHitRate.add(catRes.headers['X-Cache'] === 'HIT');

  // 2. Browse cached food listing
  const menuRes = http.get(`${BASE_URL}/menu/foods?limit=24`);
  check(menuRes, { 'menu foods 200': (r) => r.status === 200 });
  cacheHitRate.add(menuRes.headers['X-Cache'] === 'HIT');

  // 3. View food detail (cached)
  if (data.foods && data.foods.length > 0) {
    const picked = data.foods[Math.floor(Math.random() * data.foods.length)];
    const detailRes = http.get(`${BASE_URL}/menu/foods/${picked.slug}`);
    check(detailRes, { 'food detail 200': (r) => r.status === 200 });
    cacheHitRate.add(detailRes.headers['X-Cache'] === 'HIT');

    // 4. 10% of browsing sessions place an order
    if (Math.random() < 0.1 && data.token) {
      const idemKey = `k6-${__VU}-${__ITER}-${Date.now()}`;
      const orderRes = http.post(
        `${BASE_URL}/orders`,
        JSON.stringify({
          items: [{ foodId: picked.id, quantity: 1 }],
          receiverName: 'Khách LoadTest 500VU',
          receiverPhone: '0908111222',
          deliveryAddress: 'SAFCO Tower Q12, TP.HCM',
          deliverySlot: '11:30 - 12:00 (Giờ trưa cao điểm)',
          paymentMethod: 'COD',
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${data.token}`,
            'Idempotency-Key': idemKey,
          },
        },
      );

      if (orderRes.status === 201 || orderRes.status === 200) {
        orderSuccessCount.add(1);
      } else if (orderRes.status === 409) {
        orderConflictCount.add(1);
      }
    }
  }

  sleep(0.5);
}
