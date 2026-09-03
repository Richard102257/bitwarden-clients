// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, viewChild } from "@angular/core";

import { CipherExport, CipherWithIdExport } from "@bitwarden/common/models/export";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import {
  ButtonModule,
  CardComponent,
  DialogService,
  FormFieldModule,
  SectionHeaderComponent,
  ToastService,
  TypographyModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { CipherFormContainer } from "../../cipher-form-container";

type JsonObject = Record<string, unknown>;

const JINVAULT_ITEM_FORMAT = "jinvault-item";

/**
 * A browser-only JSON editor for a single cipher.
 *
 * The editor deliberately uses the same unencrypted item shape as the normal
 * Bitwarden JSON export. That means account-asset fields (gpt, claude, ip,
 * email_asset, and legacy custom fields) are included without a database
 * migration, while the existing CipherService still performs encryption when
 * the parent form is saved.
 */
@Component({
  selector: "vault-cipher-json-editor",
  templateUrl: "./cipher-json-editor.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonModule,
    CardComponent,
    FormFieldModule,
    SectionHeaderComponent,
    TypographyModule,
    I18nPipe,
  ],
})
export class CipherJsonEditorComponent implements OnInit {
  // FIXME(https://bitwarden.atlassian.net/browse/CL-903): Migrate editor text to a signal.
  // eslint-disable-next-line @bitwarden/components/enforce-readonly-angular-properties
  protected jsonText = "";

  private readonly jsonFileInput = viewChild<ElementRef<HTMLInputElement>>("jsonFileInput");

  constructor(
    private readonly cipherFormContainer: CipherFormContainer,
    private readonly dialogService: DialogService,
    private readonly toastService: ToastService,
    private readonly i18nService: I18nService,
  ) {}

  ngOnInit() {
    this.refreshJson();
  }

  /** Replaces the editor contents with the current draft. */
  protected refreshJson() {
    const cipher = this.getCurrentCipher();
    if (cipher) {
      this.jsonText = this.stringifyDocument(this.createExportItem(cipher));
    }
  }

  protected openFilePicker() {
    this.jsonFileInput()?.nativeElement.click();
  }

  protected async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    try {
      this.jsonText = await file.text();
    } catch {
      this.showError("jinvaultJsonReadError");
    } finally {
      // Allow selecting the same file again after correcting it.
      input.value = "";
    }
  }

  /**
   * Downloads the current draft as a single-item JSON document.
   * The normal export warning is shown because this file contains plaintext
   * passwords, OTPs, card numbers, CVVs, and custom fields.
   */
  protected async downloadJson() {
    const cipher = this.getCurrentCipher();
    if (!cipher) {
      return;
    }

    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "confirmVaultExport" },
      content: { key: "exportUnencryptedWarningDesc" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }

    const blob = new Blob([this.stringifyDocument(this.createExportItem(cipher))], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${this.safeFileName(cipher.name)}.jinvault.json`;
    anchor.click();
    URL.revokeObjectURL(url);

    this.showSuccess("jinvaultJsonExported");
  }

  protected async copyJson() {
    if (!this.jsonText.trim()) {
      return;
    }

    try {
      await navigator.clipboard.writeText(this.jsonText);
      this.showSuccess("jinvaultJsonCopied");
    } catch {
      this.showError("jinvaultJsonCopyError");
    }
  }

  /**
   * Applies a JSON document to the current draft. This intentionally does not
   * save immediately: the regular Save button remains the only operation that
   * persists changes to the server.
   *
   * Both this feature's { item: ... } document and the normal Bitwarden
   * { encrypted: false, items: [...] } export are accepted. A document may be
   * partial; omitted object properties retain their current values. Arrays are
   * replaced as a whole when supplied (for example, `fields` or `uris`).
   */
  protected async applyJson() {
    const current = this.getCurrentCipher();
    if (!current || !this.jsonText.trim()) {
      return;
    }

    try {
      const document = JSON.parse(this.jsonText) as unknown;
      const candidate = this.extractItem(document);
      this.validateCandidate(candidate, current);

      const merged = this.mergeJson(this.createExportItem(current), candidate) as JsonObject;
      const imported = CipherExport.toView(merged as unknown as CipherWithIdExport, current);
      if (!imported) {
        throw new Error("The JSON item could not be converted.");
      }

      // CipherExport intentionally omits server/client-only values. Keep those
      // values from the current draft so applying JSON cannot weaken access
      // checks or accidentally remove attachment metadata.
      imported.id = current.id;
      imported.key = current.key;
      imported.permissions = current.permissions;
      imported.edit = current.edit;
      imported.viewPassword = current.viewPassword;
      imported.organizationUseTotp = current.organizationUseTotp;
      imported.localData = current.localData;
      imported.attachments = current.attachments;

      this.cipherFormContainer.patchCipher(() => imported);
      await this.cipherFormContainer.refreshFromUpdatedCipherView();
      this.showSuccess("jinvaultJsonApplied");
    } catch (error) {
      this.showError(this.errorKeyFor(error));
    }
  }

  protected onJsonTextChanged(event: Event) {
    this.jsonText = (event.target as HTMLTextAreaElement).value;
  }

  private getCurrentCipher(): CipherView | null {
    return this.cipherFormContainer.getUpdatedCipherView();
  }

  private createExportItem(cipher: CipherView): JsonObject {
    const exportItem = new CipherWithIdExport();
    exportItem.build(cipher);

    // The encrypted key is not a user-editable field and is not part of a
    // normal unencrypted vault export. The current key is retained internally
    // when applying JSON above.
    delete exportItem.key;

    return JSON.parse(JSON.stringify(exportItem)) as JsonObject;
  }

  private stringifyDocument(item: JsonObject): string {
    return JSON.stringify(
      {
        format: JINVAULT_ITEM_FORMAT,
        version: 1,
        exportedAt: new Date().toISOString(),
        encrypted: false,
        item,
      },
      null,
      2,
    );
  }

  private extractItem(document: unknown): JsonObject {
    if (!this.isObject(document)) {
      throw new Error("notObject");
    }

    if (document.encrypted === true) {
      throw new Error("encrypted");
    }

    if (this.isObject(document.item)) {
      return document.item;
    }

    if (Array.isArray(document.items)) {
      const currentId = this.getCurrentCipher()?.id;
      const matching = document.items.filter(
        (item): item is JsonObject => this.isObject(item) && item.id === currentId,
      );
      if (matching.length === 1) {
        return matching[0];
      }

      const items = document.items.filter((item): item is JsonObject => this.isObject(item));
      if (items.length === 1) {
        return items[0];
      }

      throw new Error("multipleItems");
    }

    return document;
  }

  private validateCandidate(candidate: JsonObject, current: CipherView) {
    if (candidate.id != null && candidate.id !== "" && candidate.id !== current.id) {
      throw new Error("idMismatch");
    }

    if (candidate.type != null) {
      const type = Number(candidate.type);
      if (!Number.isInteger(type) || type < CipherType.Login || type > CipherType.Passport) {
        throw new Error("invalidType");
      }
      if (type !== current.type) {
        throw new Error("typeMismatch");
      }
    }
  }

  private mergeJson(base: unknown, patch: unknown): unknown {
    if (Array.isArray(patch)) {
      return patch;
    }

    if (this.isObject(base) && this.isObject(patch)) {
      const merged: JsonObject = { ...base };
      for (const [key, value] of Object.entries(patch)) {
        merged[key] =
          this.isObject(value) && this.isObject(merged[key])
            ? this.mergeJson(merged[key], value)
            : value;
      }
      return merged;
    }

    return patch;
  }

  private isObject(value: unknown): value is JsonObject {
    return value != null && typeof value === "object" && !Array.isArray(value);
  }

  private safeFileName(name: string): string {
    const normalized = (name || "jinvault-item").trim().replace(/[\\/:*?"<>|]/g, "_");
    return normalized || "jinvault-item";
  }

  private errorKeyFor(error: unknown): string {
    switch (error instanceof Error ? error.message : "") {
      case "encrypted":
        return "jinvaultJsonEncryptedError";
      case "multipleItems":
        return "jinvaultJsonMultipleItemsError";
      case "idMismatch":
        return "jinvaultJsonIdMismatchError";
      case "invalidType":
        return "jinvaultJsonInvalidTypeError";
      case "typeMismatch":
        return "jinvaultJsonTypeMismatchError";
      case "notObject":
        return "jinvaultJsonObjectError";
      default:
        return "jinvaultJsonInvalidError";
    }
  }

  private showSuccess(messageKey: string) {
    this.toastService.showToast({
      variant: "success",
      title: null,
      message: this.i18nService.t(messageKey),
    });
  }

  private showError(messageKey: string) {
    this.toastService.showToast({
      variant: "error",
      title: null,
      message: this.i18nService.t(messageKey),
    });
  }
}
