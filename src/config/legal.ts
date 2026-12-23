/**
 * What the privacy policy and the terms need from whoever runs POCKET. Anything missing shows as a marked gap,
 * and the pages say they are drafts until `isReviewed` is true.
 */
export const legal = {
  operator: process.env.NEXT_PUBLIC_OPERATOR_NAME || null,
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
  /** Where the database is, for example "Singapore". */
  dataRegion: process.env.NEXT_PUBLIC_DATA_REGION || null,
  /** Set this once a lawyer has read both pages. */
  isReviewed: false,
  /** Change it with every change to either page. New accounts record which version they agreed to. */
  version: "2026-12-23",
};
