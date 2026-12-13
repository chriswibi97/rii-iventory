# Private inventory deployment

Build the existing app and package it for Apps Script with `npm run build` and `node apps-script/build.mjs`. The generated `dist/apps-script` folder contains `Code.gs`, `Index.html`, and `appsscript.json`. Publish only those three files. The hosted app reads the live **DB LACI YAMAHA** tab.

Create a dedicated Apps Script project under the inventory owner's Google account. Load the three generated files. In Project Settings, add the script property `INVENTORY_SHEET_ID` with the ID of the original spreadsheet. Then deploy a web app that executes as **User accessing the web app**. Select signed-in Google accounts. The app checks the signed-in account's edit access to the original Sheet before serving the interface and on every inventory request. Keep the Sheet's sharing restricted to the intended editors. Verify the deployment with an authorized account and verify access is denied to an account outside the intended audience.

Once the deployment URL is verified, run `./apps-script/New-Shortcut.ps1 -Url <private-exec-url>` from the project root to create `Inventaris Yamaha.url` on the current Windows user's desktop. The same shortcut file can be distributed privately to authorized users.

The Sheet is authoritative in the hosted app. Browser-local edits from the CSV version require a separate reconciliation before importing them.
