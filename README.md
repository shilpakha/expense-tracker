# Cash Flow Tracker

A small web app for recording income, expenses and assets, built with plain HTML, CSS and JavaScript. It has no dependencies, build step or login.

**Live app:** https://shilpakha.github.io/expense-tracker/

## Features

- Add, edit and delete income and expense entries
- See income, expenses, net cash flow and your overall balance
- See each financial year (April to March) month by month, with the balance carried forward
- Compare financial years side by side
- See income and expenses by category
- Add your own income and expense categories
- Record gold, silver, home, car, plot, FD, insurance and other assets with their details
- Filter by financial year, month, type and category
- Export the filtered list to CSV
- Import a CSV to restore a backup or copy entries to another device
- Works on desktop and mobile

## Run it

Use the live app above, or download or clone the repository and open `index.html` in your browser.

## How the balance works

The balance is all income minus all expenses, starting from zero. To start from money you already have, add it as an income entry in the **Other** category. It will count as income in that month.

## Financial years

A financial year runs from April to March, so 2025-26 means April 2025 to March 2026. The app opens on the current financial year. Each year starts with the balance carried forward from earlier years. Choose **All years** to compare years.

A year appears in the list once it has an entry. To start an earlier year, add an entry with a date in that year.

## Assets

Open the **Assets** page to record what you own. Each type has its own details, such as weight and purity for gold, or bank, interest rate and maturity date for an FD.

- You enter the current value yourself. The app does not look up prices, so update it when it changes.
- Gain or loss counts only assets with an amount invested.
- Insurance cover is shown separately and is not part of the total value.
- Assets do not change your cash flow or balance.

### Your own asset types

Open **Add or remove asset types** under the asset form. Enter a name, such as "Mutual fund", and the details to record, such as "Folio number, Units". To add more details later, enter the same name with the new details. You can remove a type you added once no assets use it.

Importing an assets file also adds any types it contains that you don't have yet.

## Your own categories

Open **Add or remove categories** under the entry form, choose a type and enter a name. You can remove a category you added once no entries use it.

## Where your data is stored

Entries and assets are saved in your browser's `localStorage`, without encryption. They stay on your device, and clearing your browser data deletes them.

## Back up and restore

1. Click **Show all**, then **Export CSV**. The export only includes the entries currently shown, and the app starts on the current financial year.
2. To restore, or to copy entries to another device, click **Import CSV** and choose that file.

Assets have their own file: use **Export assets** and **Import assets** on the Assets page.

Importing adds to your list and skips entries that are already saved. The file needs the columns `Date`, `Type`, `Category`, `Note` and `Amount`, with dates written like `2026-12-31` and a type of `Income` or `Expense`. Files without a `Type` column, such as exports from the earlier expense-only version, are imported as expenses.

Categories in the file that you don't have yet are added automatically. Categories you added but haven't used in any entry are not part of the export.

Spreadsheet apps can change the date format when they save a CSV, so keep the original file as your backup.

## Customise

At the top of `app.js`, change `CATEGORIES` to edit the built-in categories, or `money` to use another currency. The `₹` in the field labels is in `index.html` and `assets.js`. Asset types and their details are at the top of `assets.js`.
