
import { BasePaymentGateway } from "./BasePaymentGateway";
import { RazorpayGateway } from "./RazorpayGateway";
import { StripeGateway } from "./StripeGateway";
import { PaymentProvider } from "../types/payment.types";

export class PaymentFactory {
  static create(provider: PaymentProvider): BasePaymentGateway {
    switch (provider) {
      case "razorpay":
        return new RazorpayGateway();

      case "stripe":
        return new StripeGateway();

      default:
        throw new Error("Unsupported payment provider");
    }
  }
}
