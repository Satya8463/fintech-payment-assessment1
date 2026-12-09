const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const { after, before, test } = require("node:test");
const { createApp } = require("../dist/src/server");
const { PaymentFactory } = require("../dist/src/gateways/PaymentFactory");
const { summarizeSettlement } = require("../dist/src/services/settlement.service");

const secret = "test-webhook-secret";
let server;
let baseUrl;

before(async () => {
  server = createApp(secret).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

async function createOrder({ amountInPaise = 100000, provider = "razorpay", idempotencyKey = "order-1" } = {}) {
  return fetch(`${baseUrl}/api/payments/create`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ amountInPaise, provider, idempotencyKey })
  });
}

test("gateway fees use integer paise and settlement caps each successful transaction", () => {
  assert.equal(PaymentFactory.create("razorpay").calculateFee(100000), 2000);
  assert.equal(PaymentFactory.create("stripe").calculateFee(100000), 3200);
  assert.equal(PaymentFactory.create("razorpay").calculateFee(2500000), 50000);

  const summary = summarizeSettlement([
    { id: "ok", amountInPaise: 2500000, provider: "razorpay", status: "SUCCESS" },
    { id: "failed", amountInPaise: 90000, provider: "stripe", status: "FAILED" },
    { id: "pending", amountInPaise: 90000, provider: "stripe", status: "PENDING" }
  ]);
  assert.deepEqual(summary, {
    totalGrossPaise: 2500000,
    totalFeePaise: 50000,
    netSettlementPaise: 2450000,
    failedTransactionIds: ["failed"]
  });
});

test("create validates input and reuses an existing idempotent order", async () => {
  const invalid = await createOrder({ amountInPaise: 1.5 });
  assert.equal(invalid.status, 400);

  const first = await createOrder({ idempotencyKey: "same-key" });
  assert.equal(first.status, 201);
  const firstOrder = await first.json();
  assert.equal(firstOrder.status, "PENDING");
  assert.equal(firstOrder.feePaise, 2000);

  const duplicate = await createOrder({ idempotencyKey: "same-key" });
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).id, firstOrder.id);
});

test("webhook validates HMAC and rejects overwriting a finalized order", async () => {
  const created = await createOrder({ idempotencyKey: "webhook-key" });
  const order = await created.json();
  const body = JSON.stringify({ orderId: order.id, status: "SUCCESS" });
  const signature = createHmac("sha256", secret).update(body).digest("hex");

  const unauthorized = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": "0".repeat(64) },
    body
  });
  assert.equal(unauthorized.status, 401);

  const accepted = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": signature },
    body
  });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).status, "SUCCESS");

  const replay = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-signature": signature },
    body
  });
  assert.equal(replay.status, 409);

  const listed = await fetch(`${baseUrl}/api/payments?status=SUCCESS`);
  const result = await listed.json();
  assert.equal(result.transactions.length, 1);
  assert.equal(result.transactions[0].id, order.id);
  assert.equal(result.settlementSummary.totalFeePaise, 2000);
});
