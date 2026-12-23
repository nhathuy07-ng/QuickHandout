
# Iteration 2

## Added feature

- Quick lookup:
    - If current course is null: typing any non-modifier key or Ctrl+F should open up the course search dropdown
    - Otherwise, typing any non-modifier key should engage the search bar.

- Combine both sorting rules and courses into the course dropdown. Relabel the dropdown placeholder text. Ensure that courses and sorting rules are separated, with courses at the top. Sorting rules and courses list should be passed in separate parameters into the dropdown's set function (rename it to match the new meaning) to avoid brittle compononent-checking logic.

- refactor the list box in downloads tab accordingly, perhaps by passing in and retaining both course ID and sorting rule ID (or null if not applicable).

- if current sorting rule ID is not null -> add a batch download function. Download function provides options to Re-download all or Download course materials not on disk only. 

- Lookup of both course and sorting rules (note: search box should shall not show anything no Canvas tab is running).