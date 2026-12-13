# Yamaha inventory search app

## Goal

Build a browser app that searches the Yamaha inventory as you type. Every input change, including deletion, paste, and clearing the field, immediately checks every inventory row. Show every row whose item name, part number, or drawer location contains the search text anywhere, regardless of capitalization.

## Inventory data

Use `LACI YMH - DB LACI YAMAHA.csv` as the source of truth for v1. Update the app by replacing the bundled CSV and redeploying. It has six columns in this order.

| Column | Display |
| --- | --- |
| `No Tas` | Bag number |
| `No Barang` | Part number |
| `Jenis Barang` | Item type |
| `Ket` | Item name or description |
| `No Laci` | Drawer location |
| `Harga` | Price |

Search `No Barang` for part numbers and use `Ket` as the searchable item name because it contains descriptions such as `Seal gir depan rxking`, while `Jenis Barang` contains the category `Seal`. Some rows have blank bag numbers or item types. Keep those rows and display all six columns for each result using the original CSV headers and values.

## Search and interface

- Put a labeled search field above the results and add a clear button with an accessible label.
- Trim leading and trailing spaces from the query and compare it with the `Ket`, `No Barang`, and `No Laci` values case-insensitively using a literal substring match.
- Refresh results on the input event without a submit button, debounce, or network request per keystroke.
- Show all inventory rows when the query is empty. Keep CSV order and retain repeated descriptions so users can see every matching part and drawer location.
- Show the match count and a clear no-results message. Keep the search field focused while results change.
- Display results in a table with all six columns. On narrow screens, keep the search field visible and allow the table to scroll horizontally.

## Implementation

1. Set up a small static browser app with Vite and TypeScript. Load the CSV once at startup and search the parsed rows in memory. The supplied CSV is about 44 KB, so start with a full scan on each edit.
2. Use a CSV parser that handles quoted commas, escaped quotes, and multiline cells. Locate the six-column header after the leading blank record, skip fully blank records, and preserve partially populated rows. Keep identifiers and rupiah prices as text, including values like `Rp35.000`.
3. Keep the original row values for display. On each input change, compare the query with the lowercase `Ket`, `No Barang`, and `No Laci` values, then update the count and table.
4. Show a loading message while the file loads and a readable error if fetching or parsing fails. Confirm who should have access before making the app and its CSV publicly reachable.

## Future Google Sheets integration

Make the original Google Sheet the source of truth when live access is ready. Verify read access to the inventory tab before switching. Use a server-side read endpoint for a private sheet and keep Google credentials on the server. Map the sheet columns to the same inventory fields used by the CSV so the search and results table work the same way.

Read from Google Sheets when the app opens and offer a refresh action to pick up changes during a session. Keep filtering the loaded rows locally on each input change. Show a clear error if the sheet cannot be read. Before cutover, verify that changing a row in Google Sheets updates the app after refresh.

## No Tas search

Use the existing search box to find every item in a bag by its `No Tas` value. When the query is a complete bag number such as `tas 22`, compare the full bag number so the results show only items in that bag. Use `Ket`, `No Barang`, and `No Laci` for regular queries.

- Match bag queries regardless of capitalization and spacing. Treat `Tas 22`, `TAS 22`, and `Tas22` as the same bag. The inventory export already contains more than one spelling.
- Update results on every keystroke or deletion. An incomplete bag query such as `tas` can show matching bags as the user types. A complete bag query such as `tas 22` excludes other bags and rows that mention it only in their description.
- Preserve the Sheet order and show every matching row, all six columns, and the result count. Update the search field label and placeholder to mention bag numbers.
- Verify against the hosted Google Sheets inventory and the local CSV version. Check that equivalent spellings return the same rows, nearby bag numbers stay out of the results, and clearing the query restores the full inventory.

## Acceptance checks

- Typing `rxking` or `RXKING` includes the row for `Seal gir depan rxking` and displays all six fields, including drawer `A10` and price `Rp35.000`.
- Deleting characters broadens the results immediately. Clearing the input restores the full inventory.
- Searching `PAKING MANIPUL` includes both sample rows in drawers `MOG/3` and `MOG/4`, even with blank bag and item type fields.
- A part number or partial part number such as `93102-268` matches the correct item. A drawer query such as `MOG/3` matches its inventory rows. A query with no matching description, part number, or drawer location shows zero matches.
- Confirm keyboard input, paste, clearing, and the table on desktop and a narrow screen using the supplied CSV.

## Inventory audit log

Add an **Audit Log** tab to the original Google Sheet so editors can see which Google account made each successful change through the hosted app. Start with adds and edits. Keep **Hapus barang** hidden. Any deletion supported by the backend must follow the same logging rules.

### What to record

| Field | What it stores |
| --- | --- |
| Timestamp | Server-generated date and time, displayed in Jakarta time |
| Account | Email of the signed-in Google account |
| Action | Add, edit, or delete |
| Item | Part number and description, where available |
| Changes | Field names and their before/after values. For an add, record the new values. For a delete, record the previous values. |
| Event ID | Unique ID for tracing the write and spotting duplicate events |

### Implementation

1. Add the Google email permission and resolve the email on the Apps Script server. Ask users to authorize the new permission when Google prompts them. If the email is unavailable, explain that the user must sign in and authorize before saving. People who share an account will appear under the same email.
2. Read the original item on the server and compute what changed from the submitted values. Use the existing inventory version check to reject stale edits. Skip logging a save that changes nothing.
3. Write the inventory change and append its audit entry in one Sheets API batch. If validation or the batch fails, show an error and keep the inventory and audit log consistent.
4. Let existing Sheet editors review the log in Google Sheets. Editors can also modify that tab under the current permissions, so this is an operational history. If only the owner should be able to read or alter the log, use a separate owner-controlled log and design its write permissions before implementation.
5. Deploy through the existing GitHub Actions workflow and keep the same shortcut. The log starts when the feature goes live and covers app writes. Direct changes in Google Sheets remain in Sheets history.

### Verification

- Use two different editor accounts to add and edit a test item. Check the recorded email, timestamp, part number, and changed fields against what each person did.
- Verify that rejected or unchanged saves create no audit entries, and that a failed audit write leaves the inventory unchanged.
- Verify that the deployed app still opens from the current shortcut and that **Hapus barang** remains hidden.
