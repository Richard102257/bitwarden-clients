/**
 * Replaces the upstream product name in user-facing copy while preserving
 * links and file names that still need to point to the upstream services.
 */
export function replaceBrandName(value: string): string {
  // Keep protocol schemes, host names, and compatibility identifiers intact.
  // Only replace the standalone product name that is shown in user-facing copy.
  return value.replace(
    /\bBitwarden\b(?!:\/\/)(?!-[A-Za-z0-9_])(?!\.(?:[A-Za-z0-9-]+\.)*[A-Za-z]{2,}\b)/gi,
    "锦匣",
  );
}
