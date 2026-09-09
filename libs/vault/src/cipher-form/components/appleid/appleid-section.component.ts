import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule } from "@angular/forms";

import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import {
  CardComponent,
  FormFieldModule,
  SectionHeaderComponent,
  TypographyModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { CipherFormContainer } from "../../cipher-form-container";
import {
  AccountAssetAppleIdData,
  emptyAccountAssetAppleId,
  isAccountAssetField,
  parseAccountAssetValue,
} from "../account-assets/account-asset-fields";

@Component({
  selector: "vault-appleid-section",
  templateUrl: "./appleid-section.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    FormFieldModule,
    I18nPipe,
    ReactiveFormsModule,
    SectionHeaderComponent,
    TypographyModule,
  ],
})
export class AppleIdSectionComponent implements OnInit {
  readonly appleIdForm = this.formBuilder.group({
    appleId: [""],
    securityInfo: [""],
    source: [""],
    phoneNumber: [""],
    phoneSource: [""],
  });

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly cipherFormContainer: CipherFormContainer,
    private readonly formBuilder: FormBuilder,
  ) {
    this.cipherFormContainer.registerChildForm("appleId", this.appleIdForm);
    this.appleIdForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateCipher();
    });
  }

  ngOnInit(): void {
    const prefillCipher = this.cipherFormContainer.getInitialCipherView();
    if (prefillCipher && prefillCipher.type !== CipherType.Login) {
      return;
    }

    const field = (prefillCipher?.fields ?? []).find(
      (item) =>
        item.name?.trim().toLowerCase() === "appleid" && isAccountAssetField(item.name, item.value),
    );
    const data = parseAccountAssetValue<AccountAssetAppleIdData>(
      field?.value,
      emptyAccountAssetAppleId(),
    );
    this.appleIdForm.patchValue(
      {
        appleId: data.appleId ?? "",
        securityInfo: data.securityInfo ?? "",
        source: data.source ?? "",
        phoneNumber: data.phoneNumber ?? "",
        phoneSource: data.phoneSource ?? "",
      },
      { emitEvent: false },
    );
    this.updateCipher();

    if (this.cipherFormContainer.config.mode === "partial-edit") {
      this.appleIdForm.disable();
    }

    this.cipherFormContainer.formStatusChange$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => {
        if (status === "disabled" || this.cipherFormContainer.config.mode === "partial-edit") {
          this.appleIdForm.disable();
        } else {
          this.appleIdForm.enable();
        }
      });
  }

  private updateCipher(): void {
    const raw = this.appleIdForm.getRawValue();
    const data: AccountAssetAppleIdData = {
      appleId: raw.appleId?.trim() ?? "",
      securityInfo: raw.securityInfo?.trim() ?? "",
      source: raw.source?.trim() ?? "",
      phoneNumber: raw.phoneNumber?.trim() ?? "",
      phoneSource: raw.phoneSource?.trim() ?? "",
    };

    this.cipherFormContainer.patchCipher((cipher) => {
      const fields = (cipher.fields ?? []).filter(
        (field) =>
          !(
            field.name?.trim().toLowerCase() === "appleid" &&
            isAccountAssetField(field.name, field.value)
          ),
      );
      if (Object.values(data).some((value) => value)) {
        const field = new FieldView();
        field.type = FieldType.Text;
        field.name = "appleid";
        field.value = JSON.stringify(data);
        fields.push(field);
      }
      cipher.fields = fields;
      return cipher;
    });
  }
}
