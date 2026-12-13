# Inventaris Yamaha

Search Yamaha inventory by item name, description, part number, bag number, or drawer location. Results update as you type or delete and show all six inventory columns. Clear the search to show the full inventory.

## Use the hosted app

The original **LACI YMH** Google Sheet is the source of truth for the hosted app. Adding, editing, or deleting an item updates its **DB LACI YAMAHA** tab. Google Apps Script runs as the signed-in user, and the app checks that the account already has edit access to the Sheet.

1. Get a copy of **Inventaris Yamaha.url** from the app owner. On Windows, save it to your desktop and double-click it. You can also open the private app link directly in your browser.
2. Sign in with the Google account that has **Editor** access to the original Sheet.
3. On your first visit, Google may ask you to review and authorize the app. Once authorized, you can search and manage items in your browser.

Hosted users only need a browser and the authorized Google account. For deployment and shortcut setup, see the [Apps Script guide](apps-script/README.md).

## Run the CSV development version locally

1. Install Node.js 22.12 or newer on a supported release line. The Node.js installer includes npm.
2. Save your Yamaha inventory export as `public/inventory.csv`. Create the `public` folder if needed.

3. Open a terminal in the project folder and run:

   ```sh
   npm ci
   npm run dev
   ```

4. Open [http://localhost:5173](http://localhost:5173) or use the address printed by Vite if the port is already in use.
5. Try typing `rxking` or `93102-268` in the search field. Press Ctrl+C in the terminal to stop the local server.

On Windows, if PowerShell blocks `npm.ps1`, use `npm.cmd ci` and `npm.cmd run dev`.

## Search the inventory

- Search by name or description in **Ket**, such as `rxking`.
- Search by part number in **No Barang**, such as `93102-26861` or the partial number `93102-268`.
- Find all items in one bag with its **No Tas**, for example `tas 22`. `Tas22` and `TAS 22` match the same bag. Type `tas` to see items with a numbered bag.
- Search by drawer location in **No Laci**, such as `MOG/3` or `A10`.

Name, part-number, and drawer searches ignore capitalization and match text anywhere in those columns. A complete bag query matches only that bag. Typing, deleting, or clearing updates the results immediately. Every match shows all six columns.

## Love theme

The rose-and-cream home page opens with floating hearts and two heart-firework bursts. Saving a new or edited item triggers a heart celebration. The app follows your device's reduced-motion setting.

## Update the local development CSV

The local development version loads its starting inventory from a CSV export. Replace `public/inventory.csv` with a fresh CSV export, then reload the app. The export must include the columns `No Tas`, `No Barang`, `Jenis Barang`, `Ket`, `No Laci`, and `Harga` in that order. The same search works with the local CSV and the hosted Google Sheet.

## Manage inventory items

- **Add** an item by selecting **Tambah barang** on the inventory page. Fill in **Ket** (item name or description) and any other details, then select **Simpan**. After a successful save, the form clears so you can enter the next item.
- **Edit** an item by clicking its row in the inventory list. Change any of the six fields and select **Simpan**. The app shows a success message and returns to the full inventory list.

The app currently offers adding and editing. Use the original Google Sheet if you need to remove an item.

In the local CSV development version, the browser stores additions, edits, and deletions. Use the same browser profile and app address to see them after a reload. The CSV supplies the base inventory and retains its original contents. If a replacement CSV changes an original row, saved edits or deletions for the old row no longer apply.

## Inventory audit log

The hosted app records each successful inventory change in the original spreadsheet's **Audit Log** tab. Entries include the signed-in Google account, Jakarta time, the item, and before/after values. Google may ask editors to grant email access on their next visit. Existing spreadsheet editors can view and edit the log in Google Sheets.

## Deployment flow

GitHub stores the source code. GitHub Actions builds pushes to `main` and updates the existing Apps Script deployment once deployment credentials are configured. The hosted app uses the original Google Sheet for inventory. See the [deployment setup](apps-script/README.md).

![Deployment and inventory flow](docs/deployment-flow.png)

## Build

Run `npm run build` to type-check the app and create a static build in `dist/`. Run `npm run preview` to try that build locally.
