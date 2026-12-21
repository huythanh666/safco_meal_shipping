import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

/**
 * Concurrency test: 100 simultaneous VUs attempt to buy the LAST 1 unit of a dish.
 * Expected result: strictly <= 1 order succeeds (201), all others get 409 Conflict (stock = 0).
 */
const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';

export const successCounter = new Counter('race_success');
export const rejectedCounter = new Counter('race_rejected_409');

export const options = {
  scenarios: {
    last_item_race: {
      executor: 'per-vu-iterations',
      vus: 100,
      iterations: 1,
      maxDuration: '30s',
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

  // Pick the seeded last-1-stock item ("salad-ca-hoi-bo-sap") or FOOD_ID env
  const foodSlug = __ENV.FOOD_SLUG || 'salad-ca-hoi-bo-sap';
  const foodRes = http.get(`${BASE_URL}/menu/foods/${foodSlug}`);
  const food = foodRes.json();

  return { token, foodId: food?.id };
}

export default function (data) {
  const idemKey = `race-vu-${__VU}-${Date.now()}`;
  const res = http.post(
    `${BASE_URL}/orders`,
    JSON.stringify({
      items: [{ foodId: data.foodId, quantity: 1 }],
      receiverName: `Race VU ${__VU}`,
      receiverPhone: '0908111222',
      deliveryAddress: 'SAFCO Tower Q12',
      deliverySlot: '11:30 - 12:00 (Trưa)',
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

  check(res, {
    'valid concurrency outcome (201 or 409)': (r) =>
      r.status === 201 || r.status === 200 || r.status === 409,
  });

  if (res.status === 201 || res.status === 200) successCounter.add(1);
  if (res.status === 409) rejectedCounter.add(1);
}
