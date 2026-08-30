import { VendorMetadata } from "../type";

import { Vendor } from "./data";

export const Bitwarden: VendorMetadata = Object.freeze({
  id: Vendor.bitwarden,
  // Keep the reserved vendor id for compatibility; this label is shown in the UI.
  name: "金手指",
});
