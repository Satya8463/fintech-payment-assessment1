
import type { Transaction } from "../types/payment.types";
import { PaymentFactory } from "../gateways/PaymentFactory";

export interface SettlementSummary {
  totalGrossPaise: number;
  totalFeePaise: number;
  netSettlementPaise: number;
  failedTransactionIds: string[];
}

export function summarizeSettlement(
  transactions: readonly Transaction[]
): SettlementSummary {
  let totalGrossPaise = 0;
  let totalFeePaise = 0;

  const failedTransactionIds: string[] = [];

  for (const transaction of transactions) {
    if (transaction.status === "FAILED") {
      failedTransactionIds.push(transaction.id);
    }

    if (transaction.status === "SUCCESS") {
      const gateway = PaymentFactory.create(transaction.provider);
      const calculatedFee = gateway.calculateFee(
        transaction.amountInPaise
      );

      const cappedFee = Math.min(calculatedFee, 50000);

      totalGrossPaise += transaction.amountInPaise;
      totalFeePaise += cappedFee;
    }
  }

  return {
    totalGrossPaise,
    totalFeePaise,
    netSettlementPaise: totalGrossPaise - totalFeePaise,
    failedTransactionIds
  };
}
