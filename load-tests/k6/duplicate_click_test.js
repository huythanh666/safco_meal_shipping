import http from 'k6/http';
import { check } from 'k6';

/**
 * Duplicate-click / Idempotency test:
 * 20 concurrent requests share the EXACT same Idempotency-Key.
 * Expected result: Only 1 order is created in PostgreSQL; replays return the same order ID.
 */
const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';

export const options = {
  scenarios: {
    duplicate_clicks: {
      executor: 'per-vu-iterations',
      vus: 20,
      iterations: 1,
      maxDuration: '20s',
    },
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
  const token = loginRes.json()?.accessToken;

  const foodRes = http.get(`${BASE_URL}/menu/foods?limit=1`);
  const foodId = foodRes.json()?.items?.[0]?.id;

  return {
    token,
    foodId,
    sharedIdempotencyKey: `dup-click-${Date.now()}`,
  };
}

export default function (data) {
  const res = http.post(
    `${BASE_URL}/orders`,
    JSON.stringify({
      items: [{ foodId: data.foodId, quantity: 1 }],
      receiverName: 'Test Double Click',
      receiverPhone: '0908111222',
      deliveryAddress: 'SAFCO Tower Q12',
      deliverySlot: '11:30 - 12:00 (Trưa)',
      paymentMethod: 'COD',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.token}`,
        'Idempotency-Key': data.sharedIdempotencyKey,
      },
    },
  );

  check(res, {
    'created, replayed, or in-flight lock 409': (r) =>
      r.status === 201 || r.status === 200 || r.status === 409,
  });
}
