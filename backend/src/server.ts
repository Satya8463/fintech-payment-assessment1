import "dotenv/config";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import express, { type Request } from "express";
import type { PaymentProvider, PaymentStatus, Transaction } from "./types/payment.types";
import { PaymentFactory } from "./gateways/PaymentFactory";
import { summarizeSettlement } from "./services/settlement.service";

interface PaymentOrder extends Transaction {
  feePaise: number;
}

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPaymentProvider(value: unknown): value is PaymentProvider {
  return value === "razorpay" || value === "stripe";
}

function isPaymentStatus(value: unknown): value is PaymentStatus {
  return value === "PENDING" || value === "SUCCESS" || value === "FAILED";
}

export function createApp(webhookSecret: string) {
  if (!webhookSecret) {
    throw new Error("WEBHOOK_SECRET must be configured");
  }

  const app = express();
  const orders = new Map<string, PaymentOrder>();
  const idempotencyKeys = new Map<string, string>();

  app.use(
    express.json({
      verify: (req, _res, body) => {
        (req as RequestWithRawBody).rawBody = Buffer.from(body);
      }
    })
  );

  app.post("/api/payments/create", (req, res) => {
    const body: unknown = req.body;

    if (!isRecord(body)) {
      res.status(400).json({ error: "Request body must be an object" });
      return;
    }

    const { amountInPaise, provider, idempotencyKey } = body;
    if (
      typeof amountInPaise !== "number" ||
      !Number.isSafeInteger(amountInPaise) ||
      amountInPaise <= 0 ||
      !isPaymentProvider(provider) ||
      typeof idempotencyKey !== "string" ||
      idempotencyKey.trim().length === 0 ||
      idempotencyKey.length > 200
    ) {
      res.status(400).json({ error: "Invalid amountInPaise, provider, or idempotencyKey" });
      return;
    }

    const existingOrderId = idempotencyKeys.get(idempotencyKey);
    if (existingOrderId) {
      const existingOrder = orders.get(existingOrderId);
      if (!existingOrder) {
        res.status(500).json({ error: "Stored idempotency mapping is invalid" });
        return;
      }

      res.status(200).json(existingOrder);
      return;
    }

    const gateway = PaymentFactory.create(provider);
    const order: PaymentOrder = {
      id: randomUUID(),
      amountInPaise,
      provider,
      status: "PENDING",
      feePaise: gateway.calculateFee(amountInPaise)
    };

    orders.set(order.id, order);
    idempotencyKeys.set(idempotencyKey, order.id);
    res.status(201).json(order);
  });

  app.post("/api/payments/webhook", (req, res) => {
    const signature = req.get("x-webhook-signature");
    const rawBody = (req as RequestWithRawBody).rawBody;

    if (!signature || !/^[a-f\d]{64}$/i.test(signature) || !rawBody) {
      res.status(401).json({ error: "Invalid webhook signature" });
      return;
    }

    const expectedSignature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest();
    const receivedSignature = Buffer.from(signature, "hex");
    if (
      receivedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(receivedSignature, expectedSignature)
    ) {
      res.status(401).json({ error: "Invalid webhook signature" });
      return;
    }

    const body: unknown = req.body;
    if (
      !isRecord(body) ||
      typeof body.orderId !== "string" ||
      (body.status !== "SUCCESS" && body.status !== "FAILED")
    ) {
      res.status(400).json({ error: "Invalid webhook payload" });
      return;
    }

    const order = orders.get(body.orderId);
    if (!order) {
      res.status(404).json({ error: "Payment order not found" });
      return;
    }

    if (order.status !== "PENDING") {
      res.status(409).json({ error: "Payment order is already finalized" });
      return;
    }

    order.status = body.status;
    res.status(200).json(order);
  });

  app.get("/api/payments", (req, res) => {
    const requestedStatus = req.query.status;
    if (requestedStatus !== undefined && !isPaymentStatus(requestedStatus)) {
      res.status(400).json({ error: "Invalid status filter" });
      return;
    }

    const transactions = [...orders.values()].filter(
      (order) => requestedStatus === undefined || order.status === requestedStatus
    );
    const settlementTransactions: Transaction[] = transactions;

    res.json({
      transactions,
      settlementSummary: summarizeSettlement(settlementTransactions)
    });
  });

  return app;
}

if (require.main === module) {
  const webhookSecret = process.env.WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw new Error("Set WEBHOOK_SECRET before starting the payment API");
  }

  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid port number");
  }

  createApp(webhookSecret).listen(port, () => {
    console.log(`Payment API listening on http://localhost:${port}`);
  });
}
