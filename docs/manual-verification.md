# Manual verification checklist

## Theme

- On every app page, cycle Light → Dark → System from the header/sidebar control; confirm the icon and colors change immediately.
- Reload after choosing Light and Dark; confirm the saved choice returns without a theme mismatch warning.
- Choose System, change the operating system appearance, and confirm the app follows it.
- Check cards, forms, sheets, charts, tooltips, navigation, and native select controls in both appearances.

## Mobile layout

Check login/register, dashboard, transactions, categories/budgets and its editor sheet, income, accounts, and settings at each viewport:

| Device profile | CSS viewport |
| --- | --- |
| iPhone SE | 375 × 667 |
| iPhone 14/15 | 390 × 844 |
| iPhone Pro Max | 430 × 932 |
| Narrow screen | 320 × 667 |
| Small Android | 360 × 800 |
| iPad | 768 × 1024 |

- Confirm Add, Save, Cancel, bottom navigation, and theme controls are visible and tappable above browser chrome and safe areas.
- Focus each sheet input with the keyboard open; scroll to the final field and confirm Save remains reachable.
- Check there is no page-level horizontal scrolling; verify wide charts/tables scroll only inside their own region.
- Confirm long category/account names truncate without pushing primary actions offscreen.
