
export abstract class BasePaymentGateway {
  abstract calculateFee(amountInPaise: number): number;

  protected calculatePercentageFee(
    amountInPaise: number,
    rateInBasisPoints: number
  ): number {
    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 0) {
      throw new RangeError("amountInPaise must be a non-negative safe integer");
    }

    const feePaise =
      (BigInt(amountInPaise) * BigInt(rateInBasisPoints) + 5000n) / 10000n;

    return Number(feePaise);
  }
}
