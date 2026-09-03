import { inject, NgModule } from "@angular/core";
import { CanActivateFn, Router, RouterModule, Routes } from "@angular/router";

import { canAccessFeature } from "@bitwarden/angular/platform/guard/feature-flag.guard";
import { featureFlaggedRoute } from "@bitwarden/angular/platform/utils/feature-flagged-route";
import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";
import { vaultFilterLegacyRedirectGuard, vaultScopeGuard } from "@bitwarden/vault";

import { VaultNextComponent } from "./vault-next.component";
import { VaultComponent } from "./vault.component";

const isSelfHosted = process.env.ENV === "selfhosted";

/**
 * The legacy vault renders the multi-row filter panel, while the VFO1 route uses the compact
 * table toolbar.  Self-hosted JinVault keeps the legacy panel, including when a user follows a
 * side-nav link to `/vault/:vaultId`; turn that scoped URL into the legacy query-param form first.
 *
 * This is deliberately a redirect rather than a second filter implementation.  It keeps the
 * existing folder/type/vault/status actions and the old list's search behaviour in one place.
 */
const selfHostedVaultScopeRedirectGuard: CanActivateFn = (route) => {
  if (!isSelfHosted) {
    return true;
  }

  const router = inject(Router);
  const vaultId = route.paramMap.get("vaultId");
  const queryParams: Record<string, string | string[]> = {};

  // Preserve item deep-link parameters and any regular legacy filters already present in the URL.
  for (const key of route.queryParamMap.keys) {
    const values = route.queryParamMap.getAll(key);
    queryParams[key] = values.length > 1 ? values : (values[0] ?? "");
  }

  switch (vaultId) {
    case "my-vault":
      queryParams.organizationId = "MyVault";
      break;
    case "trash":
      queryParams.type = "trash";
      break;
    case "archive":
      queryParams.type = "archive";
      break;
    default:
      if (vaultId) {
        // The legacy filter service accepts `vaultId` as the organization filter alias.
        queryParams.vaultId = vaultId;
      }
      break;
  }

  return router.createUrlTree(["/vault"], { queryParams });
};

const routes: Routes = [
  ...featureFlaggedRoute({
    // Keep the original table-based vault as the default view. The newer VFO1
    // table remains available to non-self-hosted builds behind its feature flag.
    defaultComponent: VaultComponent,
    // The self-hosted JinVault build intentionally keeps the legacy list even
    // if the upstream VFO1 flag is enabled by a server configuration.
    flaggedComponent: process.env.ENV === "selfhosted" ? VaultComponent : VaultNextComponent,
    featureFlag: FeatureFlag.VFO1Foundation,
    routeOptions: {
      path: "",
      // Keep legacy query parameters on self-hosted builds so the restored filter panel remains
      // active. Cloud builds continue to use the VFO1 redirect during the migration.
      canActivate: isSelfHosted ? [] : [vaultFilterLegacyRedirectGuard],
      data: { titleId: "vaults" },
    },
  }),
  {
    path: ":vaultId",
    component: isSelfHosted ? VaultComponent : VaultNextComponent,
    canActivate: isSelfHosted
      ? [vaultScopeGuard, selfHostedVaultScopeRedirectGuard]
      : [canAccessFeature(FeatureFlag.VFO1Foundation, true, "/vault", false), vaultScopeGuard],
    data: { titleId: "vaults" },
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class VaultRoutingModule {}
