// Database values → the words the admin shows (Admin.dc.html spelling).
export const BOOKING_STATUS = {
  held: 'Held',
  pending_payment: 'Pending payment',
  confirmed: 'Confirmed',
  checked_in: 'Checked-in',
  checked_out: 'Checked-out',
  cancelled: 'Cancelled',
  no_show: 'No-show',
  expired: 'Expired',
} as const;
export type BookingStatus = keyof typeof BOOKING_STATUS;

/** The filter chips on Room bookings, in the prototype's order. */
export const BOOKING_FILTERS: BookingStatus[] = ['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'];

export const SOURCE = { web: 'Web', phone: 'Phone', walk_in: 'Walk-in', whatsapp: 'WhatsApp' } as const;
export type Source = keyof typeof SOURCE;

export const METHOD = {
  cash: 'Cash',
  mtn: 'MTN MoMo',
  telecel: 'Telecel Cash',
  airteltigo: 'AirtelTigo Money',
  pos: 'POS',
  momo: 'Mobile Money',
  card: 'Card',
} as const;
export type Method = keyof typeof METHOD;

/**
 * What the desk can take: cash, Mobile Money (any network) and the POS machine (D-84).
 * The per-network names stay for online Paystack payments and older records.
 */
export const DESK_METHODS: Method[] = ['cash', 'momo', 'pos'];

/** The reference field for a desk payment: the MoMo transaction ID or the POS slip number. */
export function txnField(m: string): { label: string; hint: string; placeholder: string } {
  if (m === 'pos') return { label: 'POS slip reference', hint: 'The reference or RRN printed on the POS slip', placeholder: 'e.g. 004512' };
  return { label: 'Transaction ID', hint: 'From the Mobile Money confirmation message', placeholder: 'e.g. 8291034475' };
}

export const RENTAL_STATUS = {
  pending_payment: 'Pending payment',
  reserved: 'Reserved',
  ready_for_pickup: 'Ready for pickup',
  collected: 'Collected',
  returned: 'Returned',
  completed: 'Completed',
  cancelled: 'Cancelled',
} as const;
export type RentalStatus = keyof typeof RENTAL_STATUS;

export const ENQUIRY_STAGE = { new: 'New', quoted: 'Quoted', deposit_paid: 'Deposit paid', done: 'Done', lost: 'Lost' } as const;
export type EnquiryStage = keyof typeof ENQUIRY_STAGE;

export const ROOM_STATUS = {
  available: 'Available',
  occupied: 'Occupied',
  cleaning: 'Cleaning',
  maintenance: 'Maintenance',
  out_of_order: 'Not available',
  retired: 'Removed',
} as const;
export type RoomStatus = keyof typeof ROOM_STATUS;

export const REFUND_STATUS = {
  pending_approval: 'Pending approval',
  processing: 'Processing',
  refunded: 'Refunded',
  manual_refunded: 'Refunded',
  rejected: 'Rejected',
  failed: 'Failed',
} as const;

export const MESSAGE_STATUS = { new: 'New', assigned: 'Assigned', replied: 'Replied', closed: 'Closed' } as const;
