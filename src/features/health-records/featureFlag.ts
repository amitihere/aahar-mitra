/**
 * Feature flag for Health Records. Defaults to true unless explicitly set to "false".
 */
export function isHealthRecordsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_FEATURE_HEALTH_RECORDS !== "false";
}
