
import type { Transaction } from "./src/types/payment.types";
import { summarizeSettlement } from "./src/services/settlement.service";

const transactions: Transaction[] = [
  {
    id: "TXN001",
    amountInPaise: 100000,
    provider: "razorpay",
    status: "SUCCESS"
  },
  {
    id: "TXN002",
    amountInPaise: 100000,
    provider: "stripe",
    status: "SUCCESS"
  },
  {
    id: "TXN003",
    amountInPaise: 50000,
    provider: "razorpay",
    status: "FAILED"
  },
  {
    id: "TXN004",
    amountInPaise: 200000,
    provider: "stripe",
    status: "PENDING"
  }
];

const result = summarizeSettlement(transactions);

console.log(result);
