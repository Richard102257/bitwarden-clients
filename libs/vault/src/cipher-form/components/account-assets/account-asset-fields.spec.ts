import {
  emptyAccountAssetEmail,
  emptyAccountAssetIp,
  emptyAccountAssetAppleId,
  isAccountAssetField,
  isStructuredAccountAssetValue,
  normalizeAccountAssetEmailStatus,
} from "./account-asset-fields";

describe("account asset fields", () => {
  it("reserves the structured email asset field", () => {
    expect(isAccountAssetField("email_asset", '{"year":"2026"}')).toBe(true);
    expect(isAccountAssetField(" EMAIL_ASSET ", '{"year":"2026"}')).toBe(true);
  });

  it("keeps legacy plain-text account asset names as ordinary custom fields", () => {
    expect(isAccountAssetField("ip", "203.0.113.10")).toBe(false);
    expect(isAccountAssetField("gpt", "旧版 ChatGPT 信息")).toBe(false);
    expect(isAccountAssetField("claude", "旧版 Claude 信息")).toBe(false);
    expect(isAccountAssetField("email_asset", "旧版邮箱信息")).toBe(false);
  });

  it("keeps current plain-text account asset fields reserved", () => {
    expect(isAccountAssetField("info", "备注")).toBe(true);
    expect(isAccountAssetField("secondary_email_info", "备用邮箱")).toBe(true);
  });

  it("defaults new and invalid email statuses to normal", () => {
    expect(emptyAccountAssetEmail()).toEqual({
      year: "",
      country: "",
      purchaseChannel: "",
      status: "normal",
    });
    expect(normalizeAccountAssetEmailStatus(undefined)).toBe("normal");
    expect(normalizeAccountAssetEmailStatus("unsupported")).toBe("normal");
  });

  it("initializes IP asset fields as empty values", () => {
    expect(emptyAccountAssetIp()).toEqual({
      address: "",
      port: "",
      supplier: "",
      username: "",
      password: "",
      country: "",
      status: "normal",
      purchasedAt: "",
      validityDays: "",
      expiresAt: "",
    });
  });

  it("recognizes structured Apple ID fields", () => {
    expect(isAccountAssetField("appleid", JSON.stringify({ appleId: "test@example.com" }))).toBe(
      true,
    );
    expect(emptyAccountAssetAppleId()).toEqual({
      appleId: "",
      securityInfo: "",
      source: "",
      phoneNumber: "",
      phoneSource: "",
    });
  });

  it("normalizes persisted email statuses", () => {
    expect(normalizeAccountAssetEmailStatus(" NORMAL ")).toBe("normal");
    expect(normalizeAccountAssetEmailStatus("BANNED")).toBe("banned");
    expect(normalizeAccountAssetEmailStatus("ABNORMAL")).toBe("abnormal");
  });

  it("identifies only object-shaped structured values", () => {
    expect(isStructuredAccountAssetValue('{"address":"203.0.113.10"}')).toBe(true);
    expect(isStructuredAccountAssetValue("203.0.113.10")).toBe(false);
    expect(isStructuredAccountAssetValue('["203.0.113.10"]')).toBe(false);
  });
});
