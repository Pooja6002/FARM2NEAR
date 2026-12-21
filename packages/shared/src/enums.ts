export const Role = {
  FARMER: 'FARMER',
  WHOLESALER: 'WHOLESALER',
  CONSUMER: 'CONSUMER',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const AccountStatus = {
  ACTIVE: 'ACTIVE',
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  SUSPENDED: 'SUSPENDED',
  DEACTIVATED: 'DEACTIVATED',
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export const VerificationStatus = {
  UNVERIFIED: 'UNVERIFIED',
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const BusinessType = {
  WHOLESALER: 'WHOLESALER',
  RETAIL_SHOP: 'RETAIL_SHOP',
  RESTAURANT: 'RESTAURANT',
  CATERER: 'CATERER',
  HOUSEHOLD: 'HOUSEHOLD',
} as const;
export type BusinessType = (typeof BusinessType)[keyof typeof BusinessType];

export const VerificationDocType = {
  AADHAAR_MASKED: 'AADHAAR_MASKED',
  LAND_PATTA: 'LAND_PATTA',
  FSSAI: 'FSSAI',
  ORGANIC_CERT: 'ORGANIC_CERT',
  FARM_PHOTO: 'FARM_PHOTO',
  BANK_PROOF: 'BANK_PROOF',
} as const;
export type VerificationDocType = (typeof VerificationDocType)[keyof typeof VerificationDocType];

export const Language = {
  EN: 'EN',
  TA: 'TA',
  HI: 'HI',
} as const;
export type Language = (typeof Language)[keyof typeof Language];

export const Unit = {
  KG: 'KG',
  GRAM: 'GRAM',
  PIECE: 'PIECE',
  BUNCH: 'BUNCH',
  DOZEN: 'DOZEN',
  QUINTAL: 'QUINTAL',
  TON: 'TON',
  CRATE: 'CRATE',
  SACK: 'SACK',
  LITER: 'LITER',
} as const;
export type Unit = (typeof Unit)[keyof typeof Unit];

export const QualityGrade = {
  PREMIUM: 'PREMIUM',
  GRADE_A: 'GRADE_A',
  GRADE_B: 'GRADE_B',
  STANDARD: 'STANDARD',
  ORGANIC_CERTIFIED: 'ORGANIC_CERTIFIED',
} as const;
export type QualityGrade = (typeof QualityGrade)[keyof typeof QualityGrade];

export const ListingMode = {
  B2C_ONLY: 'B2C_ONLY',
  B2B_ONLY: 'B2B_ONLY',
  BOTH: 'BOTH',
} as const;
export type ListingMode = (typeof ListingMode)[keyof typeof ListingMode];

export const ProductStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  SOLD_OUT: 'SOLD_OUT',
  EXPIRED: 'EXPIRED',
  REMOVED_BY_ADMIN: 'REMOVED_BY_ADMIN',
} as const;
export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const OrderType = {
  B2C_RETAIL: 'B2C_RETAIL',
  B2B_BULK: 'B2B_BULK',
} as const;
export type OrderType = (typeof OrderType)[keyof typeof OrderType];

/**
 * All 10 required order lifecycle statuses.
 */
export const OrderStatus = {
  ORDER_PLACED: 'ORDER_PLACED',
  FARMER_CONFIRMATION_PENDING: 'FARMER_CONFIRMATION_PENDING',
  ACCEPTED: 'ACCEPTED',
  PREPARING_ORDER: 'PREPARING_ORDER',
  READY_FOR_PICKUP: 'READY_FOR_PICKUP',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  DISPUTED: 'DISPUTED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const OrderItemStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PARTIALLY_FULFILLED: 'PARTIALLY_FULFILLED',
  FULFILLED: 'FULFILLED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
} as const;
export type OrderItemStatus = (typeof OrderItemStatus)[keyof typeof OrderItemStatus];

export const NegotiationStatus = {
  OPEN: 'OPEN',
  COUNTER_BY_FARMER: 'COUNTER_BY_FARMER',
  COUNTER_BY_BUYER: 'COUNTER_BY_BUYER',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
  WITHDRAWN: 'WITHDRAWN',
  CONVERTED_TO_ORDER: 'CONVERTED_TO_ORDER',
} as const;
export type NegotiationStatus = (typeof NegotiationStatus)[keyof typeof NegotiationStatus];

export const PaymentMethod = {
  RAZORPAY: 'RAZORPAY',
  COD: 'COD',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  PENDING: 'PENDING',
  AUTHORIZED: 'AUTHORIZED',
  CAPTURED: 'CAPTURED',
  FAILED: 'FAILED',
  PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
  REFUNDED: 'REFUNDED',
  COD_PENDING: 'COD_PENDING',
  COD_COLLECTED: 'COD_COLLECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const RefundStatus = {
  INITIATED: 'INITIATED',
  PROCESSING: 'PROCESSING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
} as const;
export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];

export const DeliveryMethod = {
  FARM_PICKUP: 'FARM_PICKUP',
  LOCAL_DELIVERY: 'LOCAL_DELIVERY',
  SELLER_TRANSPORT: 'SELLER_TRANSPORT',
  BUYER_PICKUP_BULK: 'BUYER_PICKUP_BULK',
} as const;
export type DeliveryMethod = (typeof DeliveryMethod)[keyof typeof DeliveryMethod];

export const DeliveryStatus = {
  PENDING: 'PENDING',
  SCHEDULED: 'SCHEDULED',
  PACKED: 'PACKED',
  READY_FOR_PICKUP: 'READY_FOR_PICKUP',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  FAILED_ATTEMPT: 'FAILED_ATTEMPT',
  RETURNED: 'RETURNED',
} as const;
export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export const DisputeStatus = {
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  AWAITING_RESPONSE: 'AWAITING_RESPONSE',
  RESOLVED_REFUND: 'RESOLVED_REFUND',
  RESOLVED_PARTIAL_REFUND: 'RESOLVED_PARTIAL_REFUND',
  RESOLVED_NO_ACTION: 'RESOLVED_NO_ACTION',
  CLOSED: 'CLOSED',
} as const;
export type DisputeStatus = (typeof DisputeStatus)[keyof typeof DisputeStatus];

export const DisputeReason = {
  QUALITY_ISSUE: 'QUALITY_ISSUE',
  SHORT_QUANTITY: 'SHORT_QUANTITY',
  DAMAGED_GOODS: 'DAMAGED_GOODS',
  LATE_DELIVERY: 'LATE_DELIVERY',
  NON_DELIVERY: 'NON_DELIVERY',
  PRICE_MISMATCH: 'PRICE_MISMATCH',
  OTHER: 'OTHER',
} as const;
export type DisputeReason = (typeof DisputeReason)[keyof typeof DisputeReason];

export const NotificationType = {
  NEW_ORDER: 'NEW_ORDER',
  ORDER_STATUS: 'ORDER_STATUS',
  PRICE_NEGOTIATION: 'PRICE_NEGOTIATION',
  STOCK_UPDATE: 'STOCK_UPDATE',
  LOW_STOCK: 'LOW_STOCK',
  DELIVERY_UPDATE: 'DELIVERY_UPDATE',
  NEW_NEARBY_PRODUCT: 'NEW_NEARBY_PRODUCT',
  EXCESS_PRODUCE: 'EXCESS_PRODUCE',
  VERIFICATION_UPDATE: 'VERIFICATION_UPDATE',
  DISPUTE_UPDATE: 'DISPUTE_UPDATE',
  PAYMENT_UPDATE: 'PAYMENT_UPDATE',
  SYSTEM: 'SYSTEM',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const PriceSourceType = {
  INDICATIVE_MARKET: 'INDICATIVE_MARKET',
  CONFIRMED_ORDER: 'CONFIRMED_ORDER',
  FARMER_LISTED: 'FARMER_LISTED',
} as const;
export type PriceSourceType = (typeof PriceSourceType)[keyof typeof PriceSourceType];

export const ReportTargetType = {
  USER: 'USER',
  PRODUCT: 'PRODUCT',
  REVIEW: 'REVIEW',
} as const;
export type ReportTargetType = (typeof ReportTargetType)[keyof typeof ReportTargetType];

export const ReportStatus = {
  OPEN: 'OPEN',
  INVESTIGATING: 'INVESTIGATING',
  ACTION_TAKEN: 'ACTION_TAKEN',
  DISMISSED: 'DISMISSED',
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const ContactStatus = {
  NEW: 'NEW',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  SPAM: 'SPAM',
} as const;
export type ContactStatus = (typeof ContactStatus)[keyof typeof ContactStatus];

export const InventoryTxnType = {
  INITIAL: 'INITIAL',
  RESTOCK: 'RESTOCK',
  ORDER_RESERVE: 'ORDER_RESERVE',
  ORDER_RELEASE: 'ORDER_RELEASE',
  ORDER_DEDUCT: 'ORDER_DEDUCT',
  MANUAL_ADJUST: 'MANUAL_ADJUST',
  SPOILAGE: 'SPOILAGE',
  RETURN: 'RETURN',
} as const;
export type InventoryTxnType = (typeof InventoryTxnType)[keyof typeof InventoryTxnType];
