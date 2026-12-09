
import { BasePaymentGateway } from "./BasePaymentGateway";

export class RazorpayGateway extends BasePaymentGateway {
  calculateFee(amountInPaise: number): number {
    return this.calculatePercentageFee(amountInPaise, 200);
  }
}
