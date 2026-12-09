import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "WEBHOOK_SECRET is not configured for the simulator" },
      { status: 500 }
    );
  }

  const payload: unknown = await request.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("orderId" in payload) ||
    typeof payload.orderId !== "string" ||
    payload.orderId.length === 0
  ) {
    return NextResponse.json({ error: "A valid orderId is required" }, { status: 400 });
  }

  const body = JSON.stringify({ orderId: payload.orderId, status: "SUCCESS" });
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  const backendUrl = process.env.PAYMENTS_API_URL ?? "http://localhost:3000";

  let response: Response;
  try {
    response = await fetch(`${backendUrl}/api/payments/webhook`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": signature
      },
      body,
      cache: "no-store"
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the payment API" }, { status: 502 });
  }

  const responseBody: unknown = await response.json();
  return NextResponse.json(responseBody, { status: response.status });
}
