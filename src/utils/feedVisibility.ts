/** Only payment-confirmed orders appear in the public Latest Orders feed. */
export function isPublicFeedItem(item: { status?: string }): boolean {
  return ['Paid', 'Processing', 'Completed'].includes(String(item.status));
}
