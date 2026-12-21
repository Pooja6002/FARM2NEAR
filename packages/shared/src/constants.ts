import { OrderStatus, Role } from './enums.js';

export const APP_NAME = 'FARM2NEAR' as const;
export const APP_TAGLINE = 'Fresh From Nearby Farms. Directly To You.' as const;

export const DEFAULT_CURRENCY = 'INR' as const;

export const RADIUS_PRESETS = [5, 10, 20, 50] as const;
export type RadiusPresetKm = (typeof RADIUS_PRESETS)[number];

export const CHENNAI_DEFAULT_CENTER = {
  lat: 13.0827,
  lng: 80.2707,
  city: 'Chennai',
  state: 'Tamil Nadu',
} as const;

export const SUPPORTED_LANGUAGES = ['en', 'ta', 'hi'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export interface CategorySeedMeta {
  slug: string;
  name: string;
  nameTa: string;
  nameHi: string;
  iconName: string;
  sortOrder: number;
}

export const PRODUCT_CATEGORIES: readonly CategorySeedMeta[] = [
  {
    slug: 'vegetables',
    name: 'Vegetables',
    nameTa: 'காய்கறிகள்',
    nameHi: 'सब्जियां',
    iconName: 'carrot',
    sortOrder: 1,
  },
  {
    slug: 'fruits',
    name: 'Fruits',
    nameTa: 'பழங்கள்',
    nameHi: 'फल',
    iconName: 'apple',
    sortOrder: 2,
  },
  {
    slug: 'leafy-vegetables',
    name: 'Leafy vegetables',
    nameTa: 'கீரைகள்',
    nameHi: 'पत्तेदार सब्जियां',
    iconName: 'leaf',
    sortOrder: 3,
  },
  {
    slug: 'grains',
    name: 'Grains',
    nameTa: 'தானியங்கள்',
    nameHi: 'अनाज',
    iconName: 'wheat',
    sortOrder: 4,
  },
  {
    slug: 'pulses',
    name: 'Pulses',
    nameTa: 'பருப்பு வகைகள்',
    nameHi: 'दालें',
    iconName: 'bean',
    sortOrder: 5,
  },
  {
    slug: 'spices',
    name: 'Spices',
    nameTa: 'மசாலாப் பொருட்கள்',
    nameHi: 'मसाले',
    iconName: 'flame',
    sortOrder: 6,
  },
  {
    slug: 'organic-produce',
    name: 'Organic produce',
    nameTa: 'இயற்கை விளைபொருட்கள்',
    nameHi: 'जैविक उपज',
    iconName: 'sprout',
    sortOrder: 7,
  },
  {
    slug: 'other',
    name: 'Other',
    nameTa: 'மற்றவை',
    nameHi: 'अन्य',
    iconName: 'package',
    sortOrder: 8,
  },
] as const;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.ORDER_PLACED]: 'Order Placed',
  [OrderStatus.FARMER_CONFIRMATION_PENDING]: 'Farmer Confirmation Pending',
  [OrderStatus.ACCEPTED]: 'Accepted',
  [OrderStatus.PREPARING_ORDER]: 'Preparing Order',
  [OrderStatus.READY_FOR_PICKUP]: 'Ready for Pickup',
  [OrderStatus.OUT_FOR_DELIVERY]: 'Out for Delivery',
  [OrderStatus.DELIVERED]: 'Delivered',
  [OrderStatus.COMPLETED]: 'Completed',
  [OrderStatus.CANCELLED]: 'Cancelled',
  [OrderStatus.DISPUTED]: 'Disputed',
};

type TransitionRule = {
  to: OrderStatus;
  allowedRoles: readonly Role[];
};

/**
 * Valid order status transitions keyed by current status.
 * ADMIN overrides are audited separately with mandatory reason.
 */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly TransitionRule[]> = {
  [OrderStatus.ORDER_PLACED]: [
    { to: OrderStatus.FARMER_CONFIRMATION_PENDING, allowedRoles: [Role.ADMIN] },
    { to: OrderStatus.ACCEPTED, allowedRoles: [Role.FARMER, Role.ADMIN] },
    {
      to: OrderStatus.CANCELLED,
      allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.FARMER, Role.ADMIN],
    },
  ],
  [OrderStatus.FARMER_CONFIRMATION_PENDING]: [
    { to: OrderStatus.ACCEPTED, allowedRoles: [Role.FARMER, Role.ADMIN] },
    {
      to: OrderStatus.CANCELLED,
      allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.FARMER, Role.ADMIN],
    },
  ],
  [OrderStatus.ACCEPTED]: [
    { to: OrderStatus.PREPARING_ORDER, allowedRoles: [Role.FARMER, Role.ADMIN] },
    {
      to: OrderStatus.CANCELLED,
      allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.FARMER, Role.ADMIN],
    },
  ],
  [OrderStatus.PREPARING_ORDER]: [
    { to: OrderStatus.READY_FOR_PICKUP, allowedRoles: [Role.FARMER, Role.ADMIN] },
    { to: OrderStatus.OUT_FOR_DELIVERY, allowedRoles: [Role.FARMER, Role.ADMIN] },
    { to: OrderStatus.CANCELLED, allowedRoles: [Role.FARMER, Role.ADMIN] },
  ],
  [OrderStatus.READY_FOR_PICKUP]: [
    { to: OrderStatus.OUT_FOR_DELIVERY, allowedRoles: [Role.FARMER, Role.ADMIN] },
    { to: OrderStatus.DELIVERED, allowedRoles: [Role.FARMER, Role.ADMIN] },
    { to: OrderStatus.DISPUTED, allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.ADMIN] },
    { to: OrderStatus.CANCELLED, allowedRoles: [Role.ADMIN] },
  ],
  [OrderStatus.OUT_FOR_DELIVERY]: [
    { to: OrderStatus.DELIVERED, allowedRoles: [Role.FARMER, Role.ADMIN] },
    { to: OrderStatus.DISPUTED, allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.ADMIN] },
  ],
  [OrderStatus.DELIVERED]: [
    { to: OrderStatus.COMPLETED, allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.ADMIN] },
    { to: OrderStatus.DISPUTED, allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.ADMIN] },
  ],
  [OrderStatus.COMPLETED]: [
    { to: OrderStatus.DISPUTED, allowedRoles: [Role.CONSUMER, Role.WHOLESALER, Role.ADMIN] },
  ],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.DISPUTED]: [
    { to: OrderStatus.COMPLETED, allowedRoles: [Role.ADMIN] },
    { to: OrderStatus.CANCELLED, allowedRoles: [Role.ADMIN] },
  ],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
  role: Role,
): boolean {
  const rules = ORDER_STATUS_TRANSITIONS[from];
  return rules.some((rule) => rule.to === to && rule.allowedRoles.includes(role));
}
