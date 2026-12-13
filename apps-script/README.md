# Private inventory deployment

Build the existing app and package it for Apps Script with `npm run build` and `node apps-script/build.mjs`. The generated `dist/apps-script` folder contains `Code.gs`, `Index.html`, and `appsscript.json`. Publish only those three files. The hosted app reads the live **DB LACI YAMAHA** tab.

Create a dedicated Apps Script project under the inventory owner's Google account. Load the three generated files. In Project Settings, add the script property `INVENTORY_SHEET_ID` with the ID of the original spreadsheet. Then deploy a web app that executes as **User accessing the web app**. Select signed-in Google accounts. The app checks the signed-in account's edit access to the original Sheet before serving the interface and on every inventory request. Keep the Sheet's sharing restricted to the intended editors. Verify the deployment with an authorized account and verify access is denied to an account outside the intended audience.

Once the deployment URL is verified, run `./apps-script/New-Shortcut.ps1 -Url <private-exec-url>` from the project root to create `Inventaris Yamaha.url` on the current Windows user's desktop. The same shortcut file can be distributed privately to authorized users.

The Sheet is authoritative in the hosted app. Browser-local edits from the CSV version require a separate reconciliation before importing them.

## Deploy automatically from GitHub

The [production workflow](../.github/workflows/deploy-apps-script.yml) builds every push to `main`, uploads the compiled app to the existing Apps Script project, creates a version, then updates the existing deployment. The desktop shortcut continues to use the same URL. Workflow runs serialize production updates.

Before enabling deployment, set the production project's `INVENTORY_SHEET_ID` script property. Enable the Apps Script API for the deploying Google account and its OAuth client. Authorize the deployment owner's Google account for the `script.projects` and `script.deployments` scopes, then configure these repository Actions secrets:

| Secret | Value |
| --- | --- |
| `APPS_SCRIPT_ID` | Existing Apps Script project ID |
| `APPS_SCRIPT_DEPLOYMENT_ID` | Existing production web app deployment ID |
| `GOOGLE_OAUTH_CLIENT_ID` | Deployment OAuth client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Deployment OAuth client secret |
| `GOOGLE_OAUTH_REFRESH_TOKEN` | Deployment owner's OAuth refresh token |

Run **Deploy inventory app** from the GitHub Actions tab after setting the secrets. The workflow verifies that the deployment ID, new version, and web app URL match. Open the app with an existing Sheet editor to verify inventory loads. The app's runtime authorization continues to use each user's Google account.

## Save performance

Version 6 loaded the full inventory before and after each successful write. The observed production execution totals were approximately 13.7 to 17.0 seconds for the sample saves. That version recorded only total runtime, so it has no measured per-step baseline.

The current implementation reads only the target row for edits and uses the same atomic Sheets batch to return the saved row. A browser reload fetches the latest full inventory when needed.

Compare successful add/edit runs in Apps Script Executions. The server logs an `inventory-save-timing` event without item or account details. For successful saves, the browser console also shows the available phase timings in milliseconds. Use `permissionMs`, `lockMs`, `rowReadMs` (edits/deletes), `locateAddMs` (adds), `auditPrepareMs`, `writeMs`, and `totalMs`. Measure several saves of each type under similar conditions.
