export const FREE_DELIVERY_THRESHOLD = 99;
export const STANDARD_DELIVERY_FEE = 10;

export const getDeliveryFee = (subtotal) =>
  subtotal === 0 || subtotal >= FREE_DELIVERY_THRESHOLD
    ? 0
    : STANDARD_DELIVERY_FEE;
