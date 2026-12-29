# Expense Tracker

A small web app for recording daily expenses, built with plain HTML, CSS and JavaScript. It has no dependencies, build step or login.

**Live app:** https://shilpakha.github.io/expense-tracker/

## Features

- Add, edit and delete expenses
- Filter by month and category
- See the total and a category-wise bar chart
- Export the filtered list to CSV
- Works on desktop and mobile

## Run it

Use the live app above, or download or clone the repository and open `index.html` in your browser.

## Where your data is stored

Expenses are saved in your browser's `localStorage`. They stay on your device, and clearing your browser data deletes them. Export a CSV if you want a copy.

## Customise

At the top of `app.js`, change `CATEGORIES` to use your own categories, or `money` to use another currency. The `₹` in the amount label is in `index.html`.
