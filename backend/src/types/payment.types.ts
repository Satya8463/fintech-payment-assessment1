
export type PaymentProvider = "razorpay" | "stripe";

export type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface Transaction {
  id: string;
  amountInPaise: number;
  provider: PaymentProvider;
  status: PaymentStatus;
}
