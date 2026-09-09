import { CommonModule } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { CardComponent, SectionHeaderComponent, TypographyModule } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import {
  AccountAssetAppleIdData,
  emptyAccountAssetAppleId,
  isAccountAssetField,
  parseAccountAssetValue,
} from "../../cipher-form/components/account-assets/account-asset-fields";

@Component({
  selector: "app-appleid-view",
  templateUrl: "./appleid-view.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, CommonModule, I18nPipe, SectionHeaderComponent, TypographyModule],
})
export class AppleIdViewComponent {
  readonly cipher = input.required<CipherView>();

  readonly appleId = computed<AccountAssetAppleIdData>(() => {
    const field = (this.cipher().fields ?? []).find(
      (item) =>
        item.name?.trim().toLowerCase() === "appleid" && isAccountAssetField(item.name, item.value),
    );
    return parseAccountAssetValue(field?.value, emptyAccountAssetAppleId());
  });

  displayValue(value: string): string {
    return value?.trim() || "—";
  }
}
