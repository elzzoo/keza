import "server-only";

export type {
  PriceAlert,
  CreatePriceAlertParams,
} from "./alerts/priceAlertStorage";
export {
  createAlert,
  createAlertWithinQuota,
  getAlertsByEmail,
  getAlertById,
  getAlertsByRoute,
  getAllActiveRoutes,
  updateAlertFrequency,
  getAllActiveAlertsByEmail,
  deactivateAlert,
  updateAlertAfterCheck,
} from "./alerts/priceAlertStorage";
export {
  sendDigestEmail,
  sendPriceDropEmail,
  sendMilesAlertEmail,
  sendAlertPreDeactivationEmail,
  sendPriceAlertVerificationEmail,
  sendAlertConfirmationEmail,
  sendOnboardingJ3Email,
  sendOnboardingJ7Email,
  sendManageAlertsEmail,
} from "./alerts/priceAlertEmails";
