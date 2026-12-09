
import { BasePaymentGateway } from "./BasePaymentGateway";

export class StripeGateway extends BasePaymentGateway {
  calculateFee(amountInPaise: number): number {
    return this.calculatePercentageFee(amountInPaise, 290) + 300;
  }
}
