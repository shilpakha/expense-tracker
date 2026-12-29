# Expense Tracker

A small web app for recording daily expenses, built with plain HTML, CSS and JavaScript. It has no dependencies, build step or login.

**Live app:** https://shilpakha.github.io/expense-tracker/

## Features

- Add, edit and delete expenses
- Filter by month and category
- See the total and a category-wise bar chart
- Export the filtered list to CSV
- Import a CSV to restore a backup or copy expenses to another device
- Works on desktop and mobile

## Run it

Use the live app above, or download or clone the repository and open `index.html` in your browser.

## Where your data is stored

Expenses are saved in your browser's `localStorage`. They stay on your device, and clearing your browser data deletes them.

## Back up and restore

1. Click **Show all**, then **Export CSV**. The export only includes the expenses currently shown, and the app starts on the current month.
2. To restore, or to copy expenses to another device, click **Import CSV** and choose that file.

Importing adds to your list and skips expenses that are already saved. The file needs the columns `Date`, `Category`, `Note` and `Amount`, with dates written like `2026-12-31`. Spreadsheet apps can change the date format when they save a CSV, so keep the original file as your backup.

## Customise

At the top of `app.js`, change `CATEGORIES` to use your own categories, or `money` to use another currency. The `₹` in the amount label is in `index.html`.
