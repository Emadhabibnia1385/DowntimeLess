# Changelog

Versions follow the contract of the system: a breaking change to a prop, a token name or a
default is a new minor version while we are below 1.0.

## 0.15.0 - 2026-12-08

### Added

- `ListPage`: a whole list screen in one tag, bound to one list state. It draws the toolbar (search, tabs
  with counts, filters with ranges, a sort menu built from the columns, refresh, the primary action), a
  summary line, `DataTable` with every state and its pager, and the bulk bar with a selection cap. It takes
  a TanStack Query result spread as it is.
- `DataTable` columns take `dir` (`'ltr'` for ids, usernames, addresses and links, which then read left to
  right with Latin digits in the table, in its phone cards and in `StaticTable`), `width`, `minWidth` and
  `priority`; `fit="drop"` leaves out the least important columns when the frame is narrow, never the first
  one. `textValue` names a column whose header is not words (in the sort menu).
- `DataTable groups` (type `DataGroup`): heading rows with cells of their own that open and close and are
  never selected; on a phone each group is a heading over its cards, under one select-all. Select-all takes
  the rows of the open groups. `rows` is optional beside it.
- `EditableCell` (`EditableCellProps`, `EditableFieldProps`): a table cell that becomes the screen's own
  field on a press. Enter, or leaving with a change, saves and Escape cancels; saving and a failure are shown
  on the cell, and the focus returns to it.
- `DataTable cardsBy="frame"` turns the rows into cards by the table's own width, for a table in a pane;
  the window's width stays the default.
- `DataTable density="compact"`: shorter rows.
- `ListToolbar.Filters` takes `dateRange` and `amountRange` groups, kept in the list state and the address
  like the others, with a readable chip; `resultCount` labels the phone sheet's button «نمایش N نتیجه».
- `ListToolbar.Sort` takes the table's `columns` and offers the sortable ones: one list of columns, one
  sort.
- `RowActions` items take `section`: the menu has headings, keeps dangerous items last and scrolls past a
  height limit.
- `ActionBar showLabels` keeps the actions' names on a phone.
- `StaticTable` takes column objects with `dir` and `align`.
- `rangeValue`, `readRange` and `inRange` (type `FilterRange`) in `@nyxon/nasim/list`; `TickIcon`. `inRange`
  counts a timestamp on the device's own day, and a range the address spells wrong shows on its chip as typed.
- `SplitView`: a list beside the chosen item and an optional narrow pane about it, filling the window
  below where it starts so the page never scrolls and each pane does; one pane at a time under 42rem of its
  own width, with the way back taken by the header, the browser's Back and the host's; the aside opens in a
  `SidePanel` where it has no room; the detail pane scrolls on its own, so a sticky footer (`DecisionBar`)
  keeps to it; `useSplitView` for a detail of your own.
- `useRegisterOverlay` takes `isStep`: a step of the page (`SplitView`'s detail over its list on a phone), which
  Back closes like a layer. `useOverlayStack()` returns `covering`, the count without steps; a list's
  auto-refresh rests on `covering`, so it goes on while a conversation is open.
- `Conversation`: a chat with its header, messages by direction (own at the inline end), runs of one
  author, day lines, photos and files, system events, sending and failed with a retry, a `role="log"` that
  opens at the latest, follows new messages at the end, holds still and counts them while older ones are
  read, and keeps the view when older messages load above. Day lines stay in view as a band the messages
  pass under; the server draws the loading state, so times and days are the device's own.
  `ConversationMessage`, `ConversationAttachment`.
- `ConversationList`: an inbox's rows (who, subject, excerpt, time, unread, status), a single-selection
  list box with loading, error, empty and no-match states that take the list state's `onClearFilters`;
  `ConversationListItem`.
- `SettingsSection` with `SettingSwitch`, `SettingSelect`, `SettingLink` and `SettingRow`: a settings page
  as one column of sections, each heading above its card of rows (a page of several reads as one page),
  every control in one end column of the same width. One rule for saving, written once: a switch or a
  select saves the moment it changes and its row says saving, saved, or failed with the old value back and
  a retry (no toast); fields bound by `name` in a section with `onSave` are saved together from a bar at
  the section's foot that appears after a change. `confirmOn`, `confirmOff` and an option's `confirm` ask
  first (a turn-off and a confirming option in the danger tone); a section of only switches and selects has
  no bar; every row takes `isDisabled` with `disabledReason`.
- `FormPage` and `FormPage.Section`: a long form as sections, the heading beside the fields when the page
  is wide enough of its own (a container query) and above them otherwise, with one save bar at the bottom
  of the screen that appears when something changed («۲ تغییر ذخیره‌نشده», discard, save, the server's
  error). It works inside `FormRoot` (pass its `form`) and `ActionForm` (it compares the FormData); a save
  that went through makes the values it sent the new start (an edit typed while it ran stays a change);
  leaving with changes asks first, by a link or a menu item's link; a link to a place in the same page
  does not ask.
- `DecisionBar` and `DecisionBar.Action`: a footer for the decision on one item, sticky at the bottom of
  the screen or of the box that scrolls it, the main action last; one decision at a time, a
  `ConfirmDialog` with a reason first, and key shortcuts matched by the key's place (a Persian layout
  works). The box keeps room for it, so a focused field is not hidden (WCAG 2.4.11).
- `ResultState`, how an action ended as a whole view: `status` `success`, `failure`, `pending` or
  `cancelled` draws its mark in its tone (a tick that draws itself, rings that breathe while pending, still
  under reduced motion), a title and a line, an optional receipt (`details`, KeyValueList's rows) and a
  tracking `code` that copies, a main and a secondary action. One family with `EmptyState` and
  `ErrorState`; a polite live region, an alert for a failure. Fits a page, a `Modal` and a `BottomSheet`.
- `LinkList` (and `LinkListItem`), rows a person presses to go somewhere (`href`, through the router) or
  do something (`onPress`): an icon or a person's photo or initial, a label and its line, a value, a count
  on an accent pill (quiet at zero, gone with `hideZero`) and a chevron that turns with the direction;
  `title`, `isLoading`, `emptyText`, `layout="grid"`.
- `Wizard` (and `WizardStep`), a flow of a few steps: the `Stepper`, the step, Back and the way on where a
  thumb is; a step's `validate` (sync or async) before moving on, `onFinish` busy until it settles, the
  step held by the part or by the screen (`step`, `onStepChange`), `onCancel` on the first step. The focus
  goes to each new step, or to the first invalid field of a refused one, and the host's Back goes one step
  back through the overlay stack; a busy step holds that Back, for ten seconds at most.
- `Summary` (and `SummaryLine`), what is about to be paid or was: lines through `formatAmount` in toman or
  rial, discounts with their minus at the reading start on a soft success pill, a Latin `code` through
  `LtrText`, the server's `total` set apart, «رایگان» at zero, a long label wrapping beside its amount, a
  `note`.
- `SearchPicker` (and `SearchPickerRow`), a search box whose matches drop below as a listbox on React
  Aria's combo box: an async `search` called 250 ms after typing stops with a signal that aborts the stale
  request, or `items` searched in place; Arabic ي/ك, Persian digits and half-spaces evened out; photo or
  initial, name and a second line; searching, nothing found and failed said in the list; `exclude`; the
  Enter that confirms an input method's word does not pick.
- `LtrText`, a Latin value inside Persian (an id, a username, an IP, an email, a link, a hash): an isolated
  left-to-right island with its digits as typed, `mono` for the monospace face and `truncate` to cut the
  middle and keep both ends; and its rule as the class `nasim-ltr`, for a cell or a field's value.
- `SideNav`: the navigation of `AppShell` as a part of its own, for a list of pages anywhere (a settings
  area, a second column, another product's frame). `SideNavItem`, `SideNavGroup` and `SideNavProps` are
  exported; `AppShellNavItem` and `AppShellNavGroup` are now those types under their old names.
- Navigation entries take `items`: pages under an entry, opened in place (one level), open by themselves
  on one of their pages. In `AppShell` and `SideNav`.
- The page on screen is found from the address when no entry carries `isCurrent`; an entry with pages
  also answers for a page under its own address that has no entry.
- `AppShell isCollapsible`: a button in the bar folds the sidebar into a 64px rail of icons (tooltips,
  menus for entries with pages, a dot for a count) and back; the choice is kept on the device.
  `brandMark` and `railFooter` are what the rail shows for `brand` and `sidebarFooter`.
- `AppShell isNavFilterable` and `SideNav isFilterable`: a box above the list that finds a page by its
  name, typed as a person means it (Arabic ي and ك, a space or none for the half-space), and stays in sight
  while the entries scroll.
- `Breadcrumbs` items take `textValue`, the words of a step whose `label` is a node, for the menu of folded
  steps.
- `PageHeader moreActions`: buttons where there is room, one «کارهای بیشتر» menu on a narrow header.
- `NavTabs` finds its current tab from the address, and the arrow keys walk the row. With an entry's
  `items` in the sidebar this is the third level of a navigation: the sidebar stops at two.
- `NasimApp locale`: the locale React Aria's parts read, `fa-IR` unless passed. A left-to-right page passes
  its own (`en-US`), and the arrow keys and the menus follow it. The date fields stay Jalali in any locale.
- `Button` draws a spinner while `isPending`, at full colour in every variant and size, and its name says
  it is loading.
- `ColumnChart`: `yTicks`, gridlines and their labels as `AreaChart`'s; `isLoading` on `ColumnChart` and
  `AreaChart`, a placeholder of the plot's height announced once.
- `BarTable`: `barHeader` names the bars' column on screen, so a bar is not read as the figure beside it.
- `StatCard`: `size="sm"`, a compact tile for a strip of figures above a list.
- `KeyValueList`: `total` on a row sets the sum apart and a size up.
- `StatusChip`'s page says which tone means what, with Persian examples.
- `HexColorPicker` has a box for the hex code in its popover (`hexLabel`).
- `FileField` shows an upload icon, and a file icon beside each file.
- `SidePanel` and `BottomSheet`: `title` accepts a node.
- Tokens: `--default-edge`, the rim of the secondary and tertiary button and the close disc;
  `--field-shadow-raised`; `--danger-fill` and `--danger-fill-foreground`, the danger button's own pair (a
  product's palette keeps its danger pair on the button).
- `data-digits="tabular"` on `<html>` turns tabular figures on.

### Changed

- **Breaking default.** Figures are proportional by default: `tabular-nums` draws tabular figures only under
  `data-digits="tabular"`. Vazirmatn's tabular Persian digits are spaced apart («۵ ۰ , ۰ ۰ ۰»).
  `data-digits="proportional"` still works and is now the default's own name.
- **Breaking default.** `SubmitButton` is medium, full width only below `sm` and its own width from `sm`
  up; `fullWidth` keeps it full everywhere, `fullWidth={false}` never, and `size` still wins.
- `DataTable`: when the last column is `isActions`, it stays in view at the table's end while the other
  columns scroll under it. The columns fade out on each side that still hides more. The header is 13px and
  semibold and stays in view against the page's own scroll; columns keep their width from page to page; a
  hovered row is opaque and a selected row has one tint, its actions cell included.
- `ScrollRegion` fades its content the same way on a side that hides more. It is now wrapped in a `div`
  (`data-slot="scroll-edges"`); `className` still lands on the scrolling `section`.
- `ListToolbar` folds by its own width (a container under 40rem), not the window's. Folded, it is the
  search, then the tabs, then one row with `Filters`, a compact `Sort` (its icon and the column's name) and
  the primary action at the row's end; a tab's name and count stay on one line while the row scrolls.
- `ListToolbar.Refresh`: the button and its interval menu are one joined control, the time the rows
  arrived is inside the button («به‌روزرسانی · ۲ دقیقه پیش») instead of loose text beside it, the menu
  always says the whole sentence, and a pressed refresh that brought rows shows a tick for a moment.
- `ListToolbar.Filters`: every option wears a box, a square for several and a circle for one, ticked when
  chosen; a list of bare words did not read as a choice. Every group has the same semibold heading.
- `RowActions` opens a bottom sheet on a phone.
- `MessageBar`: the Enter that confirms an input method's word no longer sends, and `closedNote` reads in its
  own direction.
- `Tabs` and `NavTabs` share one look: a framed track as wide as its tabs, a raised pill, 36px tabs.
- `Link` is underlined and wears the soft accent text colour; a pressed toggle `Button`
  (`aria-pressed`) and the current page of a numbered pager wear the soft accent pair.
- A `Link` to another site or a new tab says so, with an arrow and in words.
- `Popover.Content` and `Dropdown.Popover` open along the trigger's start edge (`"bottom start"`) and stay
  16px from the screen's edge.
- `BottomSheet` is a centred dialog from 640px up.
- Every dialog has its close button on the title row; on a phone the footer's buttons share the width, the
  main action last.
- Every field is 40px tall on a mouse; help and error text are 13px.
- `MultiSelect` opens on press, not on focus; its tags sit under the box.
- `CodeField` draws one 48px cell per digit at the start edge; it is still one input, so autofill and
  paste work.
- `TextAreaField` grows with its text up to twelve lines, starting at `rows` (where the browser supports
  `field-sizing`; elsewhere the box keeps its height).
- Read-only fields have a dashed border and no fill.
- Date fields clear with a cross icon; the calendar's heading reads month then year.
- In dark, cards, menus and fields step apart: every `Card` wears the `--border` hairline, `--border`,
  `--overlay` and `--field-background` are a step lighter, and cards, dialogs and fields carry a faint lit
  top line.
- In light, the warning tone is a clear orange and its soft text a deep orange (it read brown).
- `ColumnChart`'s plot is a small client part: a bar's figure shows on hover, a tap and the arrow keys,
  as `AreaChart`'s does, and every short label is written under its bar up to fourteen bars.
- `Stepper` draws numbered marks joined by a line, a tick on each step done and the step's name under it
  from `sm`; on a phone the sentence «مرحله ۲ از ۴» stays on screen.
- `Cover`'s placeholder draws its icon on a raised tile over a faint grid of dots; `Avatar`'s initial is
  semibold with a hairline edge; `BankCard`'s copy button is a pill that says «کپی».
- `StatCard`: a pressable tile shows a ring at the end of its label's line, ticked while its filter is on.
  Its page now says what a pressable tile is for: a figure on a dashboard that narrows what is under it.
  Above a list the status filter is `ListToolbar.Tabs` with counts.
- `OptionCards`: a logo `<img>` as an option's `icon` fills its box, kept whole, on no grey disc.
- `Kbd` puts a quiet «+» between keys.
- `CopyField` and `SortableList` are at most 36rem wide.
- `CopyText`, `KeyValueList` and `BankCard` draw their Latin values with `nasim-ltr`.

### Fixed

- Latin ids, usernames and links read left to right in table cells and cards.
- `DataTable` with no `isRowHeader` column: the first column names the row. React Aria refused such a table
  with an error the page recovered from, and its rows had no name.
- `ActionBar`: its buttons printed over each other at 390px; they keep their width and the pill scrolls.
- `ListToolbar.Filters`: Escape closes the panel and keeps what was chosen in it. Its lists had React
  Aria's default, which cleared a list's choice on Escape before the panel closed.
- `StaticTable`'s side inset is inside its scroller; the pagination range lines up with the page-size
  select on a phone; the pager's chevrons point the right way in a left-to-right frame on a right-to-left
  page; the chosen `FilterChips` chip has an edge in dark.
- `Notice`, `Alert` and `toast`: a tone is a soft tint and an edge in its hue, no longer the same white card.
- Toasts no longer sit under each other; three show at once.
- `MessageBar`: the placeholder's side, and the send button in dark.
- `AccountMenu`: the avatar's fill.
- `ConfirmDialog` says why a reason is refused.
- `LoadingState`: the spinner in dark.
- `EmptyState` and `ErrorState`: a toned disc behind the icon, a balanced title, room.
- `Tooltip` is a dark label; menu separators show in dark.
- `OfflineBanner` is an inset card.
- In dark the secondary button and the close button no longer disappear on a dialog, cards no longer run
  into the page, and the danger button is a deep red with white text, like the primary button.
- `CheckboxField`, `SwitchField`, `RadioGroupField`: the reason for a refusal is drawn in the error
  colour, not the help line's grey.
- `AmountField` accepted a value above its maximum without a word.
- `DateTimeField` showed minutes before hours in right-to-left.
- The `MultiSelect` arrow left its box on a phone.
- Single-choice `OptionCards` showed a square mark.
- The help text of disabled radios and checkboxes was unreadable.
- Calendar days that cannot be chosen were struck out; a date field's help line showed past its open
  calendar.
- A select's value sat at the top of its box on a desktop.
- `dir="ltr"` inputs used Persian digits, and start alignment was lost in a left-to-right page.
- The phone drawer's last group was hidden under the footer with no hint; the sidebar and the drawer now
  open at the current page.
- A long breadcrumb broke the top bar into two rows, or wrapped on a phone: the middle steps fold into a
  menu.
- Tab rows wrapped or were cut off: they scroll, with the current tab in view, and a tab's name stays on
  one line.
- `PageHeader`'s way back stood alone above a long title; a wide title wraps evenly.
- `ThemeToggle` caused a hydration mismatch on a device set to dark.
- Left to right, the drawer came from the right and the notch bar's bubble moved the wrong way.
- `Disclosure` and `DisclosureGroup` had no skin: a card of full-width rows with the chevron at the end
  and a line between them, air under an open row's question.
- An unlimited `UsageBar` looked used up; it stays full for the meter, drawn as soft stripes.
- `ColumnChart`: a zero is a stub on the baseline, never the blank of a missing day; a missing step is an
  even hatch that the stretched plot no longer skews, and `AreaChart` hatches a step with no reading the
  same way.
- `KeyValueList`: a left-to-right value in two columns sat at the far left of its column, 600px from its
  label; it now sits under it, `ltr` values align by the page's direction in a left-to-right page too, and
  break only where they must. A label longer than the row wraps instead of widening the page.
- `CopyText` says «کپی شد» beside the check while it shows, not only to a screen reader.
- `CopyField`'s button is named by its content again, «کپی …» and then the value, instead of an `aria-label`
  that left out the value it shows (axe `label-content-name-mismatch`, WCAG 2.5.3 Label in Name). The value
  is still read once: it is no longer also the button's description.

Followed: WCAG 2.2 2.4.11 (focus not obscured, the sticky bars) and 2.5.3; NN/g's and Primer's toggle-switch
guidelines (a switch takes effect at once) and Shopify's switch guidance (no instant switch inside a form
saved by a button), for `SettingsSection`.

### Upgrade notes

- Figures: a screen that relied on tabular figures for a column of numbers sets `data-digits="tabular"` on
  `<html>`. Nothing else changes.
- `SubmitButton`: before, large and as wide as its form everywhere; after, medium and its own width from
  `sm` up. A sign-in card that wants the old button passes `fullWidth size="lg"`; a screen that passed
  `size="md" fullWidth={false}` to get today's default can drop both.
- `Button isPending` draws its own spinner: a screen that put a `Spinner` in the button's children while
  pending removes it, or it shows two.
- `Link`: a screen that added its own `Link.Icon` to a link to another site or a new tab now shows two
  arrows: remove its own.
- `Tabs` and `NavTabs`: the track is as wide as its tabs, and a row too long for its place scrolls. A
  label always stays on one line, so `isSingleLine` changes nothing any more and a screen can drop it.
- `RowActions` on a phone is a bottom sheet, not a menu: a test that looked for `role="menu"` at a phone
  width finds a dialog with the same items.
- `Popover.Content` and `Dropdown.Popover` default to `placement="bottom start"`; pass `placement` to keep
  another side.
- `BottomSheet` from 640px up is a centred dialog: a screen that used it for a desktop sheet along the
  bottom edge has no such sheet any more.
- `ListToolbar` folds by its own width: in a narrow pane on a desktop it now takes the phone layout. On a
  phone the order is search, tabs, then the tools.
- `MultiSelect` opens on press, and its tags sit under the box: a form that reserved one row for it gives
  it room to grow.
- Fields are 40px tall on a mouse: a control of the screen's own that was sized to sit beside a field
  follows the new height (`h-10`).
- `ScrollRegion` has a wrapper: a parent that sized or placed it through a child selector now meets the
  `div` (`data-slot="scroll-edges"`) first.
- `StatCard` tiles used as a status filter: move the filter to `ListToolbar.Tabs` with counts (`ListPage`'s
  `tabs`), and keep a pressable tile for a dashboard figure that narrows what is drawn under it.
- A product with its own palette: `paletteCss` now also writes `--danger-fill`, so the danger button keeps
  the product's danger pair. A stylesheet that set `--danger` by hand for the button sets `--danger-fill`.
- A left-to-right product passes `locale` to `NasimApp` (`locale="en-US"`) beside `dir="ltr"` on `<html>`.
- A chat or an inbox on a phone: add `interactive-widget=resizes-content` to the page's viewport (in Next,
  `export const viewport = { interactiveWidget: 'resizes-content' }` in the root layout), so the keyboard
  shrinks `SplitView` instead of covering the composer.

## 0.14.0 - 2026-11-30

### Added

- `keepReactAriaServerStrings` (main entry and `@nyxon/nasim/palette`) leaves React Aria's server-side
  words as they are, for a server that also renders pages without Nasim.
- `AppShell tabsVariant="notch"`: the phone's tab bar as a floating bar of named icons with a bubble that
  slides along a notch (the NxPing panel's bar, from its app), and `navDensity="comfortable"`: a wider
  sidebar with taller entries and icon tiles.
- `NasimApp` and `NasimDocument` take `defaultScheme` and `storageKey` for the website's theme;
  `nasimThemeScriptFor` is the no-flash script for such a key.
- `ColumnChart`: a point's `value` may be `null`, a missing figure drawn hatched.
- `FileField` takes `showPreview`, `transformFile` and `onPreparingChange`; while a file is made ready the
  button shows it, a one-file field lets go of the file being replaced and a native form is held. The files of
  one pick are made ready one at a time, so a pick of many photos never holds them all decoded; a field that
  leaves the page mid-transform sends `onPreparingChange(false)`; `transformFile` must settle.
- `BankCard` takes `isCopyHidden`; `Tabs` takes `isFlush` and `isSingleLine`.
- `data-digits="proportional"` on `<html>` draws `tabular-nums` as proportional figures.

### Changed

- `ChartPoint.value` is `number | null`.
- `AmountField` empties its box and reports no value when it refuses a text.
- `ColumnChart`: a series of `null`s (or `null`s and zeros) has no value above zero and shows `empty`, like
  any series with nothing to show.
- `StatCard`'s footer sits at the card's foot, so side-by-side cards line their footers up.
- The README, the docs pages and the docs site's previews show `NasimApp` where they still showed the deprecated
  `NasimProvider`; the README's props table is `NasimApp`'s, and the older provider's four theme props moved to
  «The setup before `NasimApp`». No behaviour or API changed by that.

### Fixed

- `AmountField` read a pasted rial figure as toman (ten times the amount) and «200.000» as 200: the other
  unit is now refused and said, points between groups of three group the figure, and a grouped figure beside
  other digits is refused.
- In a right-to-left page a left-to-right box beside an addon (`AmountField`, `SecretField`) lost the padding
  on its far side, so the figure touched the frame.
- `NavTabs`' frame follows the field edge, so `data-contrast="more"` gives it 3:1 again.
- The no-flash script left the server's scheme on a page for a saved «system», so a site with its own default
  flashed it on every load: the device now decides from the first paint.
- `AmountField` read «۵۰۰ هزار تومان» or «۲ میلیون» as 500 or 2, a thousandth or a millionth of the amount: a
  figure with a scale word («هزار», «میلیون», «میلیارد») is refused, and the field says to write it whole.
- The focus ring was not drawn on `AppShell`'s sidebar links and tab bar, `NavTabs` and the `AreaChart` plot:
  Tailwind 4's `outline-none` sets the outline style the ring then reads to `none`. Each names its style now
  (WCAG 2.2 2.4.7).

Followed: WCAG 2.2 1.4.11 (the control edge), 2.4.7 (focus visible) and 2.5.3 (a name holds the words seen), React Aria's string
dictionaries for the server switch, and GOV.UK's guidance on not silently changing what a person typed.

### Upgrade notes

- Code that reads `ChartPoint.value` (a maximum, a sum) now handles a `null`. Before:
  `Math.max(...points.map((point) => point.value))`; after:
  `Math.max(...points.map((point) => point.value ?? 0))`.
- An `AmountField` that is pasted a figure it cannot take (the other unit, or a grouped figure beside other
  digits) now reports `undefined` and empties its box. Before, the figure was read as another amount, or the
  box kept what it held. A schema that requires the amount refuses the empty value as for any empty field; a
  screen that guarded such a paste itself can drop its guard.
- A `StatCard` stretched beside taller cards draws its footer at the bottom. Nothing to change; an `mt-auto`
  on the footer's own content has no effect and can go.
- With `data-contrast="more"` (or the device asking for more contrast) the `NavTabs` frame takes the field
  edge. A screen that set `border-field-border` on it can drop that.
- A product that patched around any of these (its own padding for the amount box, a hidden bank card button,
  a global that switched the server words off) removes the patch with this version.

## 0.13.0 - 2026-11-28

### Added

- Every field takes `isReadOnly`, `onBlur` and `ref` (to the element that takes focus), named or
  controlled; a named field also takes `errorMessage`, shown instead of the form's own. The groups take
  `isRequired`. A required `SelectField` says «الزامی» in its name. `CheckboxField` takes `label` and
  `description`. `DateTimeField`'s and `DateRangeField`'s `calendarLabel`, `timeLabel` and `clearLabel`
  default to «تقویم», «ساعت» and «پاک کردن».
- `FormRoot` takes `isPending`, `errors` (the server's messages by field name, shown until the field
  changes, the first one focused) and `formError` (one message for the whole form, an alert above it).
- One table-driven test (`fieldContract.test.tsx`) runs every field through the same promises.
- The gallery's forms page shows every field in each state: empty, filled, read-only, disabled, invalid
  after a failed submit (submit it empty), with the server's errors and a form-level error, a submit
  through a `mutate`-like request, and an `ActionForm` posting `FormData` to an action with
  `useActionState`.

- `ActionForm`: a form without a form library, for a product that posts `FormData` to a server action or
  handles a plain submit. Fields bind by `name` (with `defaultValue`) and post their values; the browser
  checks them, after a change is committed or on submit, and the message says the reason in Persian
  (required, too short or long, not an email or a link, out of range, a field's own check) instead of
  the browser's words in the device's language; the first invalid field takes the focus. `action` runs
  in a transition, a promise or `isPending` holds it, and `errors` and `formError` are what the action
  returned (`useActionState`), as for `FormRoot`. React Hook Form stays out of its page (a test follows
  the imports of `ActionForm` and of every field). Followed: React Aria's «Forms» guide on uncontrolled
  forms, `useActionState` and server errors; seamless-license's audit of messages that said «لازم
  است» for a length or a link.

Followed: React Aria's «Forms» guide (errors after a value is committed or on submit, server errors by
field name and cleared on change, `isRequired` on every field), WAI-ARIA's `aria-describedby` and
`aria-invalid` for errors, and the submit rules of the web interface guidelines (focus the first error;
no second submit while one runs).

- New fields, each named or controlled, on the same contract:
  - `AmountField`: money with its unit (`unit="toman" | "rial"`, required) shown after the figure and
    said with the label; digits grouped as typed with the caret kept; Persian, Arabic and Latin digits,
    separators and a pasted unit read; the value a whole number; `minValue` (1 by default) and
    `maxValue`; the numeric keyboard, or the full one when a negative is allowed. Followed: Shopify
    Polaris's money field (the currency beside the figure, not in the label alone), GOV.UK's guidance on
    asking for numbers (`inputmode="numeric"`, no `type="number"`, accept what people type).
  - `DateField`: one day in the Persian calendar, typed or picked, `minValue` and `maxValue`, the value an
    ISO `YYYY-MM-DD`; the calendar is one tab stop with each day named in Persian. Followed: the WAI-ARIA
    APG «Date Picker Dialog» (a grid, arrow keys, Page Up and Page Down).
  - `PhoneField`: an Iranian mobile number, left to right, `type="tel"`, `autocomplete="tel"`, normalised
    from +98, 0098, 98, a leading zero, Persian or Arabic digits and separators into the caller's `format`
    (`e164` or `local`).
  - `CodeField`: a one-time code of `length` digits in one box, `autocomplete="one-time-code"`, the
    numeric keyboard, a paste fills it, `onComplete` once per complete code. Followed: GOV.UK's
    «Ask users for a security code» (one box, not one per digit, so a paste and the phone's offer land
    whole), MDN on `autocomplete="one-time-code"`.
  - `FileField`: picked or dropped files; accepted types, a size and a count limit said in words; each file
    listed with its size and a remove button named after it; a refused file listed with its reason and
    announced; no upload logic. Followed: GOV.UK's file upload component, React Aria's `FileTrigger`.
- The digit and number helpers the fields use, exported and server-safe: `toLatinDigits`,
  `toPersianDigits`, `parseAmount`, `formatNumber`, `formatAmount`, `formatFileSize`.

- `FormDialog`: a `Modal` that holds a form. The submit is pending once and blocks a second press, the
  dialog is busy meanwhile, closes when `onSubmit` resolves and stays open when it returns `false`,
  throws or rejects (the promise-or-`false` contract of Seamless's fork). A close while the form is dirty
  (Escape, backdrop, Back, the close button, the cancel) asks «تغییرات ذخیره‌نشده دور ریخته شود؟» first.
  Fields bound by `name` (inside `FormFields`, with `form`: React Hook Form, validated before `onSubmit(values)`; the dialog itself never loads the library) or controlled
  (`isDirty`, `onSubmit()`). Followed: GOV.UK Design System's guidance on warning before losing
  entered data, Atlassian's modal dialog guidance (a form dialog is not closed by a click outside).

- One list state, new entry `@nyxon/nasim/list` (a page without a list never loads it). `useListState` keeps a
  list's search, filters, sort and page (or cursors) in React state, `useListUrlState` the same in the
  address: reload, Back, Forward and a shared link restore the list. One rule for both: a change of the
  search, a filter, the sort or the page size goes back to the first page. They return `params` for the data
  hook and props for the parts that exist (`searchProps`, `sortProps`, `filterProps(id)`, `choiceProps(id)`,
  `tableProps`, `paginationProps(meta)`), so a screen stops wiring a value and an onChange per control.
  Short param names (`q`, `sort=-amount`, `page`, `size`, `cursor`, a filter by its id), defaults left out,
  anything unknown or invalid ignored; typing replaces the history entry, a page or a filter pushes one;
  `prefix` keeps two lists apart; `initial` makes the first client render equal the server's; no router
  import (the History API, the Navigation API to hear a router's own writes, `navigate` for a router that must
  be told). Pure helpers for a Server Component: `parseListParams`, `listHref`, `listSearch`, `changeList`,
  `toggleSort`, `isListFiltered`. `useLocalList` and `localList` search, filter, sort and slice rows held in
  memory (problem 1). `isReady` is false only while a hydration without `initial` shows the defaults (a
  query's `enabled`), and a fresh client mount reads the address on its first render. Each change is
  applied to the params as they are by then, so two in one tick both land. The search waits for a pause
  (`searchDelay`, 300 ms; `0` off) before it changes `params.q` and the address, at once on Enter (new
  `onSubmit` on `SearchBox` and `ListToolbar.Search`) or when cleared.

- `DataTable`'s `pagination` takes a cursor (`{ page, hasNext, onNext, onPrevious }`, `hasPrevious`,
  `isFetching`), so a cursor API needs no pager of its own, and a growing list (`{ hasMore, onLoadMore,
isLoadingMore }`): a «نمایش بیشتر» button, not a scroll sentinel, pending and focused while it loads, the
  rows that came said once, and the focus handed to the first of them when nothing is left; on cards too.
- Links for a list rendered on the server: `pagination.pageHref`, `DataTable` `sortHref`, `Pager`
  `previousHref` and `nextHref`, and `StaticTable` columns `{ header, href, sort }` with `aria-sort` (type
  `StaticSortColumn`). They go through `NasimProvider`'s router bridge and work without JavaScript.

Followed: WAI-ARIA APG «Grid» (one tab stop, arrows between cells, a cell's widget keeps the keys it
needs), React Aria's Table (`keyboardNavigationBehavior`, `Table.LoadMore`, which is a sentinel and so was not
used as the only way to load), TanStack Query's `useInfiniteQuery` (pages kept as they arrive, `hasNextPage`),
and the Web Interface Guidelines' rule that the address reflects a list's state.

- The tenant accent and font can be on the server's first byte (B-THEME-1, B-THEME-2: the accent came after
  a chunk loaded, after the first paint, and the font after hydration, so the default ones flashed on every
  load). New and server-safe (no `'use client'`, no `window`): `nasimDocument({ theme, palette, accent, font })`
  returns the attributes for `<html>` (`data-font`, and the class and `data-theme` of a fixed theme), the
  stylesheet (the palette, then the accent fitted to it) and, for the site theme, the no-flash script;
  `NasimStyle` renders that stylesheet, keyed by its content, from a Server Component or a client tree. The
  accent's numbers come from the one function `applyAccent` uses too (`accentProperties`), and a test holds them
  equal. Both come from the main entry only; `@nyxon/nasim/palette`, which loads no component (for a
  `vite.config`), has `nasimThemeScript` below but neither of them.
- `nasimThemeScript`: the scheme applied to `<html>` while the page is parsed, for a page that does not read
  the theme cookie on the server (a static page, a Vite app) and for a Mini App. On the website it reads the one
  key `nasim-theme`. Where `<html>` carries `data-nasim-follow="telegram"` it reads Telegram instead, never the saved
  choice: the SDK's `Telegram.WebApp.colorScheme` when the SDK is already loaded, else the launch address's
  `tgWebAppThemeParams` background, judged dark or light as the SDK judges it (none of the products loads the
  SDK before the page: KasbBook and GymCore read the launch address, PAYNYX loads the SDK after hydration).
  Whatever it reads is only compared with `"light"` and `"dark"`, so nothing read becomes code; it writes only the
  class and `data-theme`, and with nothing to go on leaves the device's. In the Telegram theme the controller then
  keeps what the script painted until the app reports Telegram's scheme, instead of showing the device's in between.

- A smaller setup. `NasimApp` is the one provider, and its `theme` prop is the one decision that
  `defaultMode`, `persist`, `initialMode` and `initialScheme` spelled together: `"site"` (the default:
  the device until the person picks, and the pick is saved), `"light"` or `"dark"` (fixed, nothing saved),
  `"telegram"` with `telegramScheme` (the scheme the app reads from Telegram, controlled: no `setScheme`
  effect; nothing saved, so a choice made in the Mini App no longer becomes the website's). A
  `telegramScheme` outside the Telegram theme is a type error. It takes `palette`, `accent` and `font` and
  renders their stylesheet in its tree, so a client-only app (Vite) has them before its first paint.
- `@nyxon/nasim/next`, for the App Router: `NasimDocument`, a Server Component that renders `<html lang="fa"
dir="rtl">` with the theme and font attributes and a `<head>` with the palette and accent stylesheet and
  the no-flash script for a theme that is not fixed. A fixed `light` or `dark` is the class and `data-theme` in
  the server HTML. `nonce` goes on the script and the stylesheet (rendered in place in `<head>`, because React puts a
  nonce on a stylesheet it hoists only when the renderer has a style nonce, which Next does not pass). Every
  other attribute passes through, and a `data-theme` the layout read from the cookie is honoured, with its class,
  over the theme, and `NasimApp`, which
  navigates with `next/navigation` itself, so an app writes no client providers file and no `navigate`.
  `next` is an optional peer, and this entry is the only module that imports it (`nextEntry.test.tsx`
  walks the imports: neither the main entry nor `./palette` reaches it, and the Next provider does not
  load the accent maths).

- `AppShell tabs`: a tab bar along the bottom of a phone (below `lg`) for the three to five places people
  go most, each with an icon and a label always shown, as Material 3's navigation bar and Apple's tab bars
  ask; the drawer keeps the whole navigation. Each item is 56 px tall, the current one is `aria-current="page"`
  with a soft accent pill behind its icon, the bar clears the home indicator and the side insets, and it
  publishes its height as `--nasim-bottom-bar`, so the page's last row, the toasts and an open `ActionBar`
  stand above it. KasbBook, GymCore, DowntimeLess and Seamless License each drew this by hand on
  `useBottomBar`.

- The props types of the HeroUI primitives, so an app can name them without importing `@heroui/react`:
  `AlertProps`, `AvatarProps`, `BadgeProps`, `ButtonGroupProps`, `CardProps`, `ChipProps`,
  `DisclosureProps`, `DisclosureGroupProps`, `LinkProps`, `PopoverContentProps`, `SeparatorProps`,
  `SurfaceProps`, `TooltipProps`, `TooltipContentProps`, and `DropdownProps` and `PopoverProps` (the props
  of Nasim's layered wrappers, which are HeroUI's root props).
- `MessageBarComposingProps` and `MessageBarClosedProps` (the two shapes `MessageBar` takes),
  `ListToolbarSearchProps`, `ListToolbarTabsProps` and `ActionBarActionProps`, with a description on every
  prop.
- `AppShellNavItem`, `AppShellNavGroup` and `AppShellTabItem`, the items of `nav` and `tabs`.
- `AppShell`'s `tabsLabel`: the phone's tab bar is a navigation landmark of its own, and with `navLabel` on
  both, axe run without CSS reported two landmarks of one name (`landmark-unique`). It falls back to
  `navLabel`, so a shell that does not pass it is unchanged.
- `normalizeMobile(text, format)` from `@nyxon/nasim`, server-safe: the one reading of a mobile number that
  `PhoneField` uses, for a schema that must accept what the field shows (a default of
  `'+98 912 123 4567'` is shown as a number but stays that text in the form until it is edited).

- `@nyxon/nasim/list` has API pages: `useListUrlState`, `useListState`, `useLocalList` and `localList`,
  and `parseListParams` with `listHref`, `toggleSort`, `changeList`, `listSearch` and `isListFiltered`;
  `ListParams`, `ListChange` and `ListState` describe every member their tables print.

### Changed

- One layer core for every overlay (`providers/overlays.ts`: `closeRules`, `useLayer`). `Modal`,
  `BottomSheet` and `SidePanel` share one frame (`composites/Overlay.tsx`) and answer from one table
  what closes them: Escape, the host's Back, a press outside or a drag, the close button, given
  `isDismissable` and `isBusy`. A busy layer is closed by nothing, its close button included, until it has been
  busy for `BUSY_ESCAPE_MS` (10 seconds): then its close button (or cancel) and the host's Back work again, so a
  request that never settles does not trap the person (the request is not cancelled; the backdrop, a drag and
  Escape stay blocked while it is busy) (B-SHEET-1,
  B-SHEET-2: Telegram's Back and Escape closed a busy `BottomSheet` during a payment). A layer rendered
  inside another is registered one level deeper, so a parent and a child that open in one commit close child
  first (B-OVERLAY-1). `useRegisterOverlay` returns the layer's depth.
- `Modal` suits the screen: a centred dialog from 640 px up and a sheet along the bottom edge below it, by
  default, on HeroUI's own `placement="auto"` so one element serves both widths and turning a phone never
  remounts the form; the sheet guards its backdrop against a press just after the content changed height,
  as `BottomSheet` does. `presentation="dialog"` centres it on every screen. New `description` (wired to
  `aria-describedby`), `closeLabel`, `className`. Its height follows the visual viewport, so the
  on-screen keyboard does not cover the footer, and it clears the safe areas.
- `BottomSheet`: `description` describes the sheet (`aria-describedby`); the height is 85% of the visual
  viewport instead of `85dvh`, which ignored the on-screen keyboard; the handle is a 44 px grab area on a
  coarse pointer and is not drawn when a drag closes nothing. New `closeLabel`, `className`.
- `SidePanel`: `description` may be a node; new `closeLabel`, `className`.

Followed: WAI-ARIA APG «Dialog (Modal)» (focus in, Escape, the dialog named by its title and described by
its text), React Aria «Modal» and «Dialog» (`isDismissable`, `isKeyboardDismissDisabled`), the responsive
dialog of shadcn/ui (`Dialog` on a desktop, `Drawer` under a breakpoint) and Material 3's bottom sheets
(a sheet is closed by a scrim tap or a drag only when that loses nothing).

- `ConfirmDialog` carries a destructive action: `impact` (what will be lost, a warning in the dialog's
  text), `reason` (`"optional"` or `"required"`, with `reasonMinLength` and `reasonLabel`; `onConfirm`
  receives it trimmed), `confirmText` (a phrase to type, compared after folding the Arabic ي, ى and ك into
  ی and ک, Persian and Arabic digits, half-spaces, spaces and Latin case; `confirmTextLabel`). The fields
  live inside the dialog, so they are empty each time it opens (the stale-phrase bug of Seamless's fork).
  Written words are not lost to a press outside. A synchronous throw in `onConfirm` is caught like a
  rejection (B-CONFIRM-1). Focus starts in the first field, else on the cancel; never on the action. The dialog is described by its
  `description`, children and `impact` (`aria-describedby`). It is on the layer core. Followed: WAI-ARIA APG «Alert and Message Dialogs» (focus on the least destructive control),
  GitHub Primer's and GitLab Pajamas' confirmation with a typed name for what cannot be undone.

- Copying tells the truth. `CopyField` copies through the shared `writeClipboard` (B-COPY-1: it called
  `navigator.clipboard` alone, so in Telegram's web view it failed where `CopyButton` beside it worked),
  and says the result in place, in its own live region, instead of a toast: «کپی شد» only when it was,
  «کپی نشد» with the text selected otherwise, closing nothing. Its button is named «کپی …» and described by
  the value, which was read twice. `CopyButton`, `CopyField` and `CopyText` take `onCopy(isCopied)`;
  `writeClipboard` is public, resolves to `true` or `false`, never throws, sets the selection range iOS
  needs, and gives the focus back after the older copy path. `CopyButton` is 44 px tall on a coarse pointer.

- Menus, selects and popovers are layers. `Dropdown` and `Popover` (from `@nyxon/nasim`) and `Select`
  register while open, and so do the menus of `AccountMenu`, `RowActions`, the list toolbar, and the popovers
  of `DateTimeField`, `DateRangeField`, `HexColorPicker` and `MultiSelect`: Telegram's Back closes an open
  menu first instead of leaving the page under it. A select inside a dialog closes before the dialog.
- `ImageViewer` and `AppShell`'s phone drawer are on the layer core. The drawer clears the safe areas
  (B-SHELL-1), and the page's last row clears `--nasim-bottom-bar`.
- Live regions that are in the page before their words: `OfflineBanner` keeps an empty polite region while
  online (B-OFFLINE-1); `ImageViewer`'s «در حال بارگذاری» is a status that stays in the viewer, so a retry
  is heard again (B-VIEWER-1: the spinner was a status, but one created with its words and removed after).
- `ScrollRegion` measures a child that replaced the first one (B-SCROLL-1: a table that arrived after its
  skeleton was not keyboard-reachable).
- Toasts take the phone layout from `useIsNarrow('md')`, so 768 px is a desktop for them too (B-TOAST-1),
  and stand above an open `ActionBar` instead of covering it (`--nasim-action-bar-room`).

- `DataPagination`'s forms exclude each other's keys: a literal that mixes two (`total` beside `hasMore`)
  is a type error instead of one form silently ignored.

- Keyboard in a table (B11): `DataTable` takes React Aria's `keyboardNavigationBehavior`. The default stays
  `"tab"`, as before: every control in a cell is a tab stop (React Aria keeps the arrows and Escape inside a
  focused control in this mode; the README says so). `"arrow"` makes the table one tab stop with the arrows
  between cells and into their controls, for a long table with few controls per row. In both, Nasim's own
  cell guard keeps only the keys that would open or choose the row (Enter and Space from a button; a text
  field also its letters and caret keys; in `"tab"` also Tab, so it walks every row's controls) instead of
  every key; in `"arrow"` an arrow at the edge of a field's
  text moves to the next cell and the grid moves from the control's own row. A header sort link draws its
  own focus ring.

- The gallery's users list keeps its state in the address on `useListUrlState`, beside a cursor list, a
  growing list and a list paged and sorted by links.

- A new default theme, from NYXON's midnight and its star (`docs/DESIGN.md`), drawn the way HeroUI's own theme
  is. Neutrals lean slightly towards the star's hue (275) instead of a slate blue (255); dark is midnight, not
  black, and its text a barely warm cream. In dark a card reads by its fill (page 0.12, card 0.19: about HeroUI's step) and its edge (`--border`) is barely there (1.11:1); in light a card keeps a 1.27:1 hairline beside a
  soft two-layer shadow. Dialogs and menus lose HeroUI's 30% white inset line in dark: a barely-there ring and
  a deep drop instead.
- **Fields lose the frame at rest.** A text field, text area, select, number, date, search, combo or colour
  field is a filled shape with at most the card's hairline (`--field-border-rest`, new): white with HeroUI's
  soft field shadow in light, a fill step above its card, a raised layer or a dialog in dark (in Nasim's own theme; a palette without `fieldBackground` has none). Hovered, the hairline firms; focused, the 2px
  accent ring; invalid, a danger edge. It was a 3.8–4.6:1 grey line in dark, the "white border". Checkbox,
  radio and an off switch keep the 3:1 edge (`--field-border`) always. `SecretField` and `MessageBar` follow
  the fields (`MessageBar` on `--field-background`); `NavTabs` draws its decorative frame in `--border`, not in the control edge.
- **A field on a surface is filled** (new): on a card, a dialog, a drawer, a sheet or a popover a field takes
  `--field-background-raised` (new), HeroUI's filled `secondary` look without a prop: `--default` in light,
  1.19:1 on white, so a field on a white card reads at a glance; in dark the field fill as before; not under more contrast, where the 3:1 edge carries the shape and nothing changes. A palette's
  `fieldBackground` is also written as that token, so it stays the fill everywhere; `checkPalette` now holds
  `fieldBorder` (3:1) and `muted` (4.5:1) on the fill a field takes on a surface.
- **More contrast** (new): under `@media (prefers-contrast: more)`, or with `data-contrast="more"` on
  `<html>`, every field wears the 3:1 edge again. This is Nasim's way to WCAG 1.4.11 (README «More contrast,
  and WCAG 1.4.11»); forced colours are unchanged.
- The accent is NYXON's indigo, filled and saturated in both themes with white text: light
  `oklch(0.51 0.2 277)` (6.0:1), dark `oklch(0.525 0.18 277)` (5.5:1, 4.5:1 hovered; 3:1 on a track), instead of a stock sky
  blue that sat 10° from `info`. In dark the star is for text: the soft accent text and the focus ring. The
  statuses are four distinct hues: deep fills with white text in light (warning an amber with dark ink),
  saturated mid-tones with dark ink in dark (danger is also error text, so it cannot go deep there). Every
  fill holds 3:1 on the page, the card and the raised layer; its text 4.5:1, hovered too; its soft text 4.5:1
  on its tint and straight on every surface. Fields are rounded like HeroUI's (`--field-radius` 0.75rem, was
  0.875rem). Followed: HeroUI v3's default theme (borderless filled fields, surface levels, shadow in light
  and step in dark, its geometry), Radix Themes and Geist (tinted neutrals, edges well under the text
  contrast), the better-ui skill's shadow recipe, WCAG 2.2 1.4.11 through the contrast mode.
- The gallery (`NasimDemo`) switches between Nasim's own theme and the host product's palette, and between
  normal and more contrast, and opens with a section that lays the theme out: neutrals and accent with their
  values, the surface levels, shadows, edges, radii, the focus ring on every surface and the statuses as
  fills, tints and text.

- `AppShell`'s phone drawer closes when the page changes, from anywhere, with nothing wired by the app: a
  Nasim link outside its list (the person's menu in the footer), Back or Forward, and in Next any change
  of the pathname (an app's own redirect too). The provider counts the moves it makes and the browser's
  `popstate`; `@nyxon/nasim/next` hands it the pathname. It used to close only for its own links, so
  GymCore sent it a synthetic Escape on every route change.

- `MessageBar`: Enter sends on a device whose primary pointer is fine (a desktop); on a phone (coarse
  pointer) Enter is a new line and the send button sends, so a phone user can write two lines.

### Fixed

- One press is one submission, whatever `onSubmit` returns (B-FORM-1). `FormRoot`'s guard lasted only as
  long as the promise `onSubmit` returned, so with `mutate` (the call the README recommended) it ended at
  once and a second Enter or a double tap submitted again while the request ran. `FormRoot` takes
  `isPending` (the mutation's): the form holds from the press until that pending state has come and gone,
  across the task on which TanStack Query reports it. A promise still holds it until it settles.
  `SubmitButton` spins meanwhile and gives the focus back to itself when it is enabled again (a disabled
  button drops the focus to the page).
- The flaky «runs once for two quick Enter presses» test: 24 runs under eight parallel copies of the suite
  passed; it waits on React's re-render after the promise settles with the default one-second `waitFor`,
  which a machine starved of CPU can exceed. Its timing, not a race in the guard; the race was the one above.
- `SwitchField` shows its error (it dropped `errorMessage` and the schema's message) (B-FIELD-1).
- `CheckboxField`'s error and `SecretField`'s error in the stored state were loose paragraphs with
  `role="alert"`; they are tied to the control by `aria-describedby` (B-FIELD-2, B-FIELD-3).
- After a failed submit the first invalid field takes the focus whatever its kind: radio and checkbox groups,
  checkboxes, switches, date fields and a stored `SecretField` had no element for the form to focus, so the
  focus went to the next text field (B-FIELD-4).
- The time box inside `DateTimeField` is named by its own label; the label sat outside it, tied to nothing,
  with an `aria-label` repeating it (B-FIELD-5).
- `className` is merged through `tv()` on every field: the groups and date fields joined strings, so a
  caller's `gap-4` sat beside the field's own `gap-2` and the stylesheet's order decided (B-FIELD-6).
- `SecretField`'s «انصراف» ignored `isDisabled`.
- 44px targets on a coarse pointer for every control of a field (B-FIELD-7): a text field's box measured
  43px and was 44 only by its line height; selects, input groups, combo boxes and a date's segments are 44px
  tall by rule; a checkbox's or a radio's row with its label, the calendar's days and month arrows, a date's
  calendar and clear buttons, a combo box's arrow, the small text buttons of `SecretField` and
  `MultiSelect` now reach 44px too. WCAG 2.5.8, README «Touch targets».
- `DateField`'s and `DateTimeField`'s calendar: HeroUI's `Calendar` passes its own 1900–2099 bounds as props,
  which override the picker's `minValue` and `maxValue`, so a day outside a field's range could be picked
  from the calendar; the bounds are passed to it again.

- `AmountField` and `PhoneField` crashed ("Too many re-renders") on a value they would not write themselves:
  `null`, a money string, a fraction or more than fifteen digits; a local number under `format="e164"`, a spaced
  one, Persian digits or spaces. They followed their owner by a round trip through their own text; they now
  follow it only when its value differs from the last one they received or wrote, show what they are
  given and write nothing until the person edits (showing a saved value leaves a form clean).

- A read-only `SelectField` still chose with the arrow keys and by typing on its closed trigger; a file picked
  into a read-only `FileField` through its input was added. Both change nothing now, and a test presses
  the keys a person would try (arrows, Space, Enter, typing, Backspace, paste, steppers, segments, every
  button, a file chosen) on every field.

- Server errors were keyed on the identity of the `errors` object, which the README's own example builds anew
  on every render: a re-render (a refetch on focus) brought back an error the person had cleared and pulled
  the focus out of the field they were typing in. They are keyed on what they say, and the same answer
  again after a submit counts as new.

- `DateField` in `FormRoot` or controlled said nothing about a day typed outside `minValue`/`maxValue` (a
  `false` from the form overrode React Aria's range check); it says «کمتر از … پذیرفته نیست.» now.
- `FileField` with `maxFiles={1}`: three files dropped at once kept the last without a word; it takes the
  first and lists the others with their reason. Removing a file (or a refused one) moved the focus to the
  page; it goes to the next remove button, or to the pick button when the list is empty.

- An empty `RadioGroupField` could not be reached with Tab: it passed `''` as its value, a value no radio has,
  so React Aria left every radio out of the tab order (found by a Tab pass through the gallery). It passes
  `null`; the contract test now Tabs into every empty field.

- Focus that loses its control (B13, problem 5): a control of a list that goes away under the focus (the retry
  of a failed refresh, the last row) hands it back to the list; previous pressed onto the first page, or next
  onto the last, hands it to the current page (or to the other `Pager` button); a page emptied under the list
  asks for the last page that exists. `Pager` says a new page once in a live region of its own; a refetch is
  no longer announced with it.

- No dark flash without a palette (B-THEME-3): `tokens.css` gives a dark device the dark theme from the
  first byte when `<html>` has no explicit theme, as a palette's stylesheet already did. An explicit light
  (`class="light"` or `data-theme="light"`) still wins on a dark device, an explicit dark on a light one; more
  contrast and the filled field on a surface hold there too (`noFlash.test.ts`).

- The theme controller leaves `<html>` alone while the page hydrates (`document.test.tsx`): it wrote the
  server's guess first (no saved choice, a light device), so a dark device or a saved dark choice painted one
  light frame before the real values arrived; it now writes once they have.

- `NavTabs` links and the `MessageBar` field are 44 px on a coarse pointer (they were 36 and 40 px).

- `AmountField`'s `value` is typed as what the field reads: a number, a money string (`'1250000'`) or
  `null`. A screen that keeps rial as text no longer casts; `onChange` still hands a whole number or
  `undefined`.
- JSDoc on the props the tables print: `FieldProps` (`label`, `description`, `isRequired`, `isDisabled`),
  `options` of `SelectField` and `MultiSelect`, `form` and `children` of `FormRoot` and `FormFields`;
  `readableAccents` says it also returns `null` when no lightness of the hue fits a scheme.
- README: `Kbd` is a client component (it was listed as server-renderable); `Dropdown` and `Popover` are
  wrapped, not straight re-exports; `NasimApp` from `@nyxon/nasim/next` takes only `theme`,
  `telegramScheme` and `nativeBack`; `FormDialog` holds its pending state only through the promise
  `onSubmit` returns (it takes no `isPending`, so a `mutate` closes it at once); `DataTable`'s first-load
  skeleton is 5 rows without `pagination` and at most 10 on a phone, and «انتخاب همهٔ … مورد» is not offered
  above `maxSelected`.

### Known limits

- Not done, as asked: no segmented control, combo box, slider, tag field, colour field redesign
  (`HexColorPicker` is unchanged and still takes no `ref` or `errorMessage`), wizard or forms entry point.
  A calendar day's name follows ICU's order for a Persian date with its weekday («۱۴۰۵ مهر ۱۸, جمعه»).

### Deprecated

- `NasimProvider` keeps every prop and behaviour; it is deprecated in favour of `NasimApp`, and both render
  the same tree (`NasimCore`). `nasimApp.test.tsx` holds the old and the new setup to the same attributes on
  `<html>` for the website, a fixed theme, the Mini App and a tenant font.
- `ListToolbar.AutoRefresh` is still here. 0.12.0 said it would go in this version; 0.12.0 was a day old
  when this one was cut, which is no time to move a screen, so it goes in a later minor version instead.

### Upgrade notes

- `FormRoot` no longer passes HeroUI's whole `Form` props through. Before: any `<form>` prop reached the
  element (`validationBehavior`, `validationErrors`, `action`, `onReset`…). After: `form`, `onSubmit`,
  `isPending`, `errors`, `formError`, `children`, `className`, `id`, `aria-label`, `data-testid`. Server
  errors go in `errors`; a native post is `ActionForm`.
- `FormRoot` with `mutate`: before, `onSubmit={(values) => mutate(values)}` alone; after, add
  `isPending={mutation.isPending}`, or the second press during the request is a second submission.
- `CheckboxField`: before `<CheckboxField name="agree">{t.terms.agree}</CheckboxField>`; after
  `<CheckboxField name="agree" label={t.terms.agree} />`. Children still work, deprecated.
- KasbBook's patch to its vendored `TextField` (`grouped`, on by default for every `inputMode="decimal"`
  box, a Latin comma, `forms/grouping.ts`): drop the patch and `grouping.ts` when you take this version,
  and turn each of the 41 money boxes into `AmountField`. Before:
  `<TextField name="amount" label={t.amount} inputMode="decimal" />` with a string value parsed by the
  screen. After: `<AmountField name="amount" label={t.amount} unit={book.unit === 'IRR' ? 'rial' : 'toman'} />`
  with a whole number as the value (a schema `z.number().int()`); balances that may be zero or negative
  take `minValue={0}` or a negative `minValue`. The separator in the box is now «٬», the one the pages
  show. Foreign currencies with decimals stay a `NumberField` until a money field takes fractions.
- `DateTimeField` and `DateRangeField` labels are optional; nothing to change, the app's own words still
  win when passed.

- `DataTable` keyboard: no change by default; `keyboardNavigationBehavior="arrow"` is new and opt-in. In the
  default mode a table without selection or `onRowAction` now also keeps Tab with a cell's control, so Tab
  reaches the controls of every row (before, React Aria's grid sent it past the last row and skipped the
  rows between), as a selectable or opening table already did.
- `Pager`: the visible «صفحه ۲ از ۵» is no longer the live region; an sr-only region next to it says a new page
  once. A test that read the `aria-live` element's text reads the visible words or the new region.
- `DataPagination` is a union of four forms whose keys exclude each other: narrow by value
  (`pagination.total !== undefined`, `pagination.hasNext !== undefined`, `pagination.hasMore !== undefined`);
  `'total' in pagination` no longer narrows, since every form declares the key (as `never` in the others). `onPageChange` is optional when
  `pageHref` is given, `Pager`'s `onPrevious` and `onNext` when the hrefs are.
- PAYNYX's `CursorPager` and `useCursorPaging` can go: `useListState({ paging: 'cursor' })` and
  `pagination={list.paginationProps({ next: data?.nextCursor })}` do both (a later change migrates the
  screens).

- `BottomSheet isDismissable={false}`: before, Escape closed it; after, Escape does nothing, as for `Modal`
  and `SidePanel`. The host's Back and the close button still close it. A sheet that relied on Escape to
  cancel now needs its close button (it always has one) or a footer button.
- `BottomSheet isBusy` and `Modal`/`SidePanel isBusy`: before, the host's Back (sheet) and Escape (sheet)
  and the corner close button (all three) still closed the layer while its request ran; after, nothing closes
  it until `isBusy` is false or it has been busy for `BUSY_ESCAPE_MS` (10 seconds), after which the corner button
  and Back close it (Escape and the backdrop never do while it is busy). The corner button is drawn disabled
  for those 10 seconds; after them a `FormDialog` or `ConfirmDialog` cancel reads «بستن». A run abandoned by that
  close acts on nothing when it settles (a dialog reopened meanwhile starts fresh and is not closed by it); Nasim does
  not report its outcome, so report it from your own promise handlers (a toast).
- `Modal` on a phone: before, a card at the bottom of the screen with a 16 px margin all round (no `placement`
  was passed, and HeroUI's default `auto` puts it there); after, a sheet from edge to edge, up to 85% of the
  visible height, clear of the safe areas. Nothing to change at the call site. `presentation="dialog"` is new: a
  card centred on every screen, not the old look, which neither value brings back.
- The internal `bottomSheet` styles and `SheetBody` are gone; `SETTLE_MS` still comes from
  `composites/BottomSheet`.

- `CopyField`: before, a copy raised a toast («کپی شد» or «کپی نشد»); after, the field says it in place
  and no toast appears. A screen that also toasted after a copy can drop its own; a test that looked for
  the toast looks for the field's `role="status"` instead. Its button's name is now only «کپی …» (the
  value is its description): a test that matched the value inside the name matches the description.

- `OfflineBanner`: before, nothing was rendered while online; after, an empty `aria-live="polite"` element
  is (it takes `role="status"` once offline). A layout that styled the banner's parent as `:empty` checks
  the element instead.

For a product that keeps a copy (`VENDORING.md`), or that styles anything with Nasim's tokens:

- **What looks different**: indigo instead of blue for buttons, links, focus and the selected tab; fields
  without a visible frame at rest; dark cards separated by their fill with almost no edge; dialogs without the
  white inset line; amber, not yellow, for warning in light; deep green, red and blue fills with white text in
  light (light success and warning used to carry dark text).
- **A product that must meet WCAG 1.4.11 by default** sets `data-contrast="more"` on `<html>` in its root
  layout; the device setting turns it on anyway.
- **Tokens that changed value** (both themes): `--background`, `--foreground`, `--surface`,
  `--surface-secondary`, `--surface-tertiary`, `--overlay`, `--muted`, `--default`, `--default-foreground`,
  `--border`, `--separator`, `--accent` and `--accent-foreground` (their fallbacks; a tenant accent still
  wins), `--success`, `--success-foreground`, `--warning`, `--warning-foreground`, `--danger`,
  `--danger-foreground`, `--info`, `--info-foreground`, every `--*-soft-foreground`, `--field-background`,
  `--field-border`, `--field-border-hover`, `--field-radius`, `--nasim-scrollbar-thumb` and its hover.
  `SCHEMES` in `providers/accent.ts` follows the new surfaces, so a tenant accent is fitted against them.
- **Tokens added**: `--field-border-rest`, `--field-border-rest-hover`, `--field-background-raised`. **Tokens Nasim now sets itself**
  (HeroUI's before): `--surface-shadow`, `--overlay-shadow`, `--field-shadow`, `--backdrop`, `--segment`,
  `--segment-foreground`, and `--success-soft`, `--warning-soft`, `--danger-soft` (15% light, 12% dark;
  HeroUI's dark danger tint was 15%). No token was renamed or removed.
- **With a palette**: every value the palette sets is unchanged, but its fields change unless the product opts
  in. At rest a field wears the palette's `border` (`--field-border-rest` follows `--border`), and without
  `fieldBackground` its fill is `var(--surface)` (`palette.ts`), so in dark it has no fill step: it is the
  card with a hairline. PAYNYX's palette, for example, goes from a 3:1 `#6a7e8e` edge to `#d7e3dd` at
  1.32:1 on a white field with the soft field shadow on the page in light, and on its cards and dialogs a field
  filled with its `surfaceTertiary` `#e1ece6` (1.21:1 on white); in dark it now sets `fieldBackground: '#25394f'`,
  so a field is a fill step (1.40:1 on its card, 1.20:1 on a raised layer or a dialog) with a 1.11:1 `#2c4053`
  edge. A product that wants its old edges sets `data-contrast="more"` on `<html>`: its `fieldBorder` is then the edge of every field again, as it always is of checkbox, radio and
  switch. What a palette leaves out comes from the new theme: `--field-shadow`, the radii it does not set,
  the scrollbar, and `--overlay-shadow`, `--surface-shadow` and `--backdrop` when it gives no
  `overlayShadow`, `shadow` or `backdrop`. `checkPalette` keeps its rules, including 3:1 for `fieldBorder`
  on every surface.
- `BarTable` draws its bars' track in `--default`, as `UsageBar` does: the indigo is 2.8:1 on dark
  `--surface-tertiary` and 3:1 on `--default`.

- A page with Nasim's own theme on a dark device and no saved choice: before, its first frame was light
  until the theme controller ran; after, it is dark from the first byte. Nothing to change.
- **A light theme that is not on `<html>` before the first paint, on a dark device: before, the first frame was
  light; after, it is dark until the theme controller runs, then light.** `tokens.css` now follows the device
  wherever `<html>` says nothing, as a palette's stylesheet already did. This is new for:
  - a fixed light theme the server does not render: `NasimProvider defaultMode="light"` (with or without
    `persist={false}`), `NasimApp theme="light"` in a Vite app whose `index.html` is a bare `<html>`;
  - a saved `light` choice with `NasimProvider` (`persist`, the default) that the layout neither reads from the
    cookie into `data-theme` nor applies with the script;
  - a Mini App on `NasimProvider defaultMode="telegram"` whose Telegram is light on a dark device, until the
    app's `setScheme` effect runs;
  - a page that loads `tokens.css` and renders no Nasim provider at all (an error page outside it, a static
    page, an embed): it was always light, and now follows the device.
    The fix is one attribute or the script: `class="light" data-theme="light"` on `<html>` for a fixed light
    theme (`NasimDocument theme="light"` writes it), the cookie's choice as `data-theme` or `nasimThemeScript` for a
    saved one, and `data-nasim-follow="telegram"` with the script for a Mini App (`NasimDocument theme="telegram"`
    writes both). A product with a palette is unchanged: its stylesheet already followed a dark device.
- Hydration: before, the theme controller wrote the server's guess to `<html>` while the page hydrated and
  corrected it a moment later; after, it leaves `<html>` as the server, the script or the media rule left it
  until the real values are known. A test that renders on the server and hydrates and then reads
  `data-theme` at once reads it after the hydration has settled.
- `NasimProvider` is deprecated, not changed: move to `NasimApp` when convenient. `defaultMode="system"`
  (with `persist`) is `theme="site"`; `defaultMode="dark" persist={false}` is `theme="dark"`;
  `defaultMode="telegram" persist={false}` plus a `setScheme` effect is `theme="telegram"
telegramScheme={scheme}`. `initialMode` from the cookie becomes `data-theme` on `NasimDocument` (the parsed
  choice, light or dark), or nothing at all, since the no-flash script reads the same choice. A theme with a saved default other than
  the device (`defaultMode="dark"` with `persist`) has no `theme` yet; it stays on `NasimProvider`.
- `MessageBar` on a phone: before, Enter sent the message and the keyboard's key read «send»; after, Enter
  is a new line, the key is the plain return key, and only the send button sends. Desktops are unchanged
  (Enter sends, Shift+Enter is a new line).
- `AppShell`'s drawer under a provider: before, it stayed open across a page change it did not start; after,
  it closes. An app that closed it by hand (an Escape sent on route change) can drop that code.

## 0.12.0 - 2026-11-27

### Changed

- `ListToolbar.Refresh` is the one refresh control of a list and owns its timer (B1–B7). A press refreshes now;
  `interval` adds automatic refresh with a menu of off, 15, 30 and 60 seconds and «توقف موقت» / «ادامه» (WCAG
  2.2.2). The next refresh is a deadline counted from when data arrives (`updatedAt`, or the end of a request),
  not from when a request started; it never fires over a request in flight (`isRefreshing`, or the promise
  `onRefresh` returns), waits while the tab is hidden, the toolbar is disabled, a Nasim overlay or any React
  Aria menu or popover is open, and refreshes once when it may again if the deadline passed. It says when the
  data was last updated («آخرین به‌روزرسانی ۲ دقیقه پیش»), follows a press in one polite status («در حال به‌روزرسانی», then «به‌روز شد» or «به‌روزرسانی انجام نشد», decided by whether `updatedAt` moved),
  keeps its name and width in every state, is an even pair of 44px targets on a coarse pointer, and its ring
  is hidden under reduced motion. New props `updatedAt`, `label`; type `RefreshProps`. Followed: TanStack
  Query's background refetch on return to a visible tab (guides «Important Defaults», «Window Focus
  Refetching»), WCAG 2.2 «Understanding 2.2.2 Pause, Stop, Hide» (a control for the frequency of updates).

- `DataTable` tells a list's six states apart (B10). Rows on screen stay while the list refreshes
  (`isRefreshing`, new, or `status="loading"` with rows: the frame is `aria-busy` and a thin line pulses on its
  top edge) and after a refresh fails (`status="error"` with rows: a notice with «تلاش دوباره» above them). It
  keeps the last rows it drew while the next ones load, so the pager and its focus stay. A first load draws as
  many skeleton rows as a page holds with the table's column count, and card skeletons under `cards` on a
  phone. `onClearFilters` (new) turns an empty list into «موردی پیدا نشد» with «پاک کردن فیلترها»; `noResults`
  replaces that view. `empty` now draws a node, not only a string (B9). `TableSkeleton` takes `columns`.
  Followed: React Aria's Table (`renderEmptyState` for "no results" in a searched table), GitLab Pajamas and
  Carbon empty-state patterns (a first-use state with a next step is not a "no results for the search or
  filters" state, which suggests changing them), TanStack Query (old data stays visible while it refetches).

- `ListToolbar.Filters` takes `onClearAll`, one write for «پاک کردن همه» (B12), and a group can be
  `isExternal`: a filter that lives outside the panel (status cards) is counted on the button, shown as a chip
  and cleared with the rest. Removing a chip moves focus to the next chip or the filters button, «پاک کردن
  همه» and a `Facet`'s clear button return it to their button (B13). Crossing the breakpoint no longer
  reopens the phone sheet by itself (B14).

- `DataTable` selection is across pages: select all and clearing it change only the page's rows, on the table
  and on cards (B8). `onSelectAllMatching` (new) offers «انتخاب همهٔ ۳۲۰ مورد» once the page is chosen, and
  `selectedKeys` takes `"all"` (type `RowSelection`) for that selection; `maxSelected` (new) caps it, locks the
  other rows and says so. Followed: Gmail's and TanStack Table's "select all matching" pattern.

- `DataColumn` takes `isRowMenu`: a row menu wrapped in the screen's own component still rides in a card's
  header (B21). A card without a row header takes its title from the first column it shows, never the actions
  or a hidden one (B22).
- `StatCard` with `onPress` is a card with a button over it, named by its label and value: `as` makes the label
  a heading again and `footer` may hold paragraphs (B19).

### Fixed

- `RowActions`, a card's expander and `Pager`'s buttons are 44px under a coarse pointer; a phone row's kebab and
  chevron no longer share one overlapping hit area (B18).
- `ActionBar`'s clear button is 44px wide under a coarse pointer, as its actions are.
- `DataTable` says a failed refresh through one polite live region that is always there (on cards too); the
  visible notice has no role, since a status mounted together with its words is skipped by many screen readers.
- `AreaChart` no longer throws when its ticks shrink while a step is chosen (B15).
- `BarTable` draws no bar for a zero (B16).
- `ErrorState` counts down a `retryIn` that arrives after it is drawn (B17).
- Skeleton shimmer and pulse stop under reduced motion (B20).
- `SearchBox` is 44px tall under a coarse pointer and its clear button is a 44px target (its 12px icon is
  unchanged); while the box is empty the button is still out of the tab order and ignores the pointer.

### Known limits

- `ListToolbar.Tabs` (and `Tabs`) are 32px tall on a coarse pointer, under the 44px rule. They belong to the
  navigation family and are fixed in a later version.
- Under an Android user agent React Aria leaves `aria-sort` off sortable column headers (`useTableColumnHeader`
  checks `isAndroid()`, as TalkBack does not support it). The server cannot know the agent, so a server-rendered
  sortable `DataTable` logs a hydration mismatch on Android in development. It is upstream behaviour, harmless in
  production, and not worked around.

### Deprecated

- `ListToolbar.AutoRefresh` is `ListToolbar.Refresh` with `interval={every}` (so it now has the menu, the pause
  and off); it goes in the next minor version.

### Upgrade notes

- **Delete your own refresh timer.** Before: the screen ran `setInterval(refetch, seconds * 1000)` next to
  `<ListToolbar.Refresh interval={seconds} onIntervalChange={setSeconds} />`. After: the part runs the timer;
  keep `interval` and `onIntervalChange`, delete the `setInterval`, and pass `isRefreshing={query.isFetching}`
  and `updatedAt={query.dataUpdatedAt}`. Keeping both refreshes twice.
- **`ListToolbar.AutoRefresh` becomes `ListToolbar.Refresh`.** Before: `<ListToolbar.AutoRefresh every={15}
onRefresh={refetch} isRefreshing={isFetching} />`. After: `<ListToolbar.Refresh interval={15}
onRefresh={refetch} isRefreshing={isFetching} updatedAt={dataUpdatedAt} />`; add `onIntervalChange` to
  remember the person's choice. The ring is now around the refresh button's icon, the button is named
  «به‌روزرسانی» (not «به‌روزرسانی خودکار؛ … ثانیه دیگر») and the menu button beside it is named «به‌روزرسانی
  خودکار: هر ۱۵ ثانیه»; a test that found the ring by its old name looks for those.
- **The refresh button's name no longer changes.** Before: its words and accessible name became «در حال
  به‌روزرسانی» while `isRefreshing`, and React Aria announced the start a second time. After: the words and name
  stay «به‌روزرسانی», the icon turns into a spinner, the button is `aria-disabled` and carries `data-refreshing`,
  and only after a press does its status say «در حال به‌روزرسانی» and then the outcome; `isRefreshing` alone (an
  automatic or outside refresh) is silent. A test that looked for the button by the name «در حال به‌روزرسانی»
  looks for «به‌روزرسانی» with `aria-disabled="true"`.
- **`DataTable` keeps rows on a failed refresh.** Before: `status="error"` always replaced the table with the
  error state. After: when the screen passes `rows` (TanStack Query keeps `data` after a failed refetch) they stay
  under a notice «به‌روزرسانی انجام نشد» with «تلاش دوباره», and a live region says it. With `rows={undefined}`
  the full error state is drawn as before, never the rows the table showed earlier: a query for new filters that
  fails shows an error, not the old filter's rows. A screen that drew its own banner over stale rows deletes it.
- **`DataTable` keeps rows while loading.** Before: `status="loading"` always drew a skeleton. After: with rows
  given, or (with `rows={undefined}`) the rows it drew before, it keeps them, busy, so a page change keeps the
  pager and its focus. A screen that drew `SkeletonRows` itself around the table
  for the first load can leave that to the table.

### Packaging

- The first version on npm, `@nyxon/nasim`, MIT. `bunx nx dist @nyxon/nasim` writes `libs/nasim/dist`: ES
  modules compiled file by file with declarations and their `'use client'` directives, the CSS, and a
  `package.json` for publishing (`tools/dist.ts`). React Aria's set, `@heroui/styles`, `@internationalized/*`,
  `react-hook-form` and `zod` are peers there, so an app holds one copy of each. `@nyxon/nasim/styles.css` is
  the one line an app's stylesheet adds: HeroUI's styles, the tokens, the fonts rules and an `@source` for
  Nasim's files. README «Install» is the setup outside this workspace; `tools/smoke.mjs` proves it in a Vite app
  and a Next app (Turbopack, with PostCSS and with the `@tailwindcss/turbopack` loader) before a release. A
  release is published by hand from `libs/nasim/dist` (`RELEASING.md`). The workspace still imports the source.
- `THIRD-PARTY-NOTICES.md`, shipped in the package: the Solar icons (480 Design, CC BY 4.0), the icons that
  follow Lucide and Feather (ISC, MIT, their texts included) and the OKLab conversion constants (Björn
  Ottosson).
- The package does not ship `@nyxon/nasim/demo`: the gallery stays in this workspace. The vendoring notes for a
  repository that keeps a copy moved to `VENDORING.md`, which is not shipped. The shipped CHANGELOG starts at
  this version.

<!-- Releases below this line were not published on npm. -->

## 0.11.1 - 2026-11-27

### Changed

- HeroUI 3.2.8 (`@heroui/react` and `@heroui/styles` together). It asks for the same React Aria set, so the root
  `overrides` stay. Its notes touch parts Nasim wraps (a sheet stacks above a modal, Menu and ListBox items, the
  Table column resizer, Checkbox's indeterminate state, ProgressBar and Skeleton following the reading direction).
- `tailwind-variants` 4.0.2, the version HeroUI 3.2.8 pins, so the tree holds one copy. Version 4 compiles its own
  merge tables, and with Nasim on 3.3.1 a page loaded two merge engines (PAYNYX's `/pay` went from 246 to 262 KB
  gzip); on one copy it is 250 (its budget is now 255, the reason in `docs/paynyx/testing/ui-qa-report.md`).
  `tailwind-merge` is no longer a dependency: it was
  version 3's peer and nothing in Nasim imports it. The recipes and their calls are unchanged; every variant
  combination of all 37 recipes gives the same classes on both versions. A slot with no classes for a combination
  now returns `""` instead of `undefined` (version 4's rule), so at most an empty `class` attribute appears.
- Nasim depends on `@internationalized/string` 3.2.10, the copy React Aria's set brings. A Vite app that vendors
  Nasim (Seamless) installs it with the rest; in a browser nothing changes. The workspace pins it in the root
  `overrides` beside the other three React Aria packages, which ask for `^3.2.10`, so it stays one copy.

### Fixed

- `TextField` no longer brings HeroUI's combo box to the page. HeroUI's `Input` imports its `ComboBox` (with its
  popover, list box, menu and overlay code) only to read a variant from its context, so every page with a text
  field shipped it. PAYNYX's `/l` measured 307 KB gzip on `main` and 310 here, over its 258 budget (245 when the
  budget was set in October). The field now draws its input with `FieldInput`, the same React Aria `Input`, classes and `data-slot`
  as HeroUI's for a text field, without that import: `/l` is 257 and `/login` 285 (was 322). `bundle.test.tsx`
  fails if `TextField` imports HeroUI's `Input` again or its input's classes drift from HeroUI's.

- The labels React Aria words itself are Persian in the server HTML too: the breadcrumb list («مسیر صفحه»), a
  colour swatch («نمونهٔ رنگ») and its colour's name, a sortable row's drag handle («کشیدن …»). React Aria reads
  Nasim's dictionary from `window` and its own has no `fa-IR`, so the server wrote English, the browser wrote
  Persian, hydration failed and the English attributes stayed. On the server Nasim now answers
  `LocalizedStringDictionary.getGlobalDictionaryForPackage` with the same dictionary. One copy of each React Aria
  package was installed and bundled; a second copy was not the cause. `serverStrings.test.tsx` renders the three
  on a server.

## 0.11.0 - 2026-11-21

### Added

- `ListToolbar.Filters`: one button (a funnel, «فیلترها» and a count of the chosen values) for every filter of a
  list. On a desktop it opens the groups side by side in a popover, each a labelled multi-select list (or single,
  per group; flat or in sections), with «پاک کردن همه»; on a phone the same lists in a `BottomSheet`. A choice
  applies at once. The chosen values sit under the toolbar's row as removable chips in one line that scrolls
  sideways. Types `FilterGroup`, `FilterOption`, `FiltersProps`.
- `ListToolbar.AutoRefresh`: a ring that counts down `every` seconds (15 by default), refreshes at zero and on a
  press, and pauses while the page is hidden or a refresh runs. It owns its timer. Type `AutoRefreshProps`.
- `StatCard` takes `onPress` and `isSelected`: the card becomes a toggle button (`aria-pressed`) that filters the
  list under it, tinted while it is on.
- `DataColumn` takes `cardSummary`: on a phone the cell sits beside the row's title without its label.

- `DataTable` takes `isRowSelectable(row)`: a row it refuses has its checkbox drawn disabled, select-all (on the
  table and on cards) passes over it, and it still opens with `onRowAction`.
- `ConfirmDialog` takes `isConfirmDisabled`: the confirm button is drawn disabled while the action is not allowed.
- `OptionCards` can live in a `FormRoot`: give it a `name` and it reads and writes the form's value and shows its
  message under the cards; `value` and `onChange` still work.
- `NumberField` takes `reportWhileTyping`, which reports the number on every keystroke instead of when the box is
  left.

### Changed

- `DataTable`'s phone layout (`cards`) is one bordered list with a rule between rows instead of separate cards.
  A row shows its title, its `cardSummary` cells, its kebab and an expander; the other fields (with labels) and
  the footer buttons unfold under it. Without `cardSummary`, a row of three fields or fewer shows them all and
  has no expander; a longer one shows the first two. Values sit at the start of their line, left-to-right ones too.
- `ListToolbar` on a phone: the search shares the first row with the buttons and the tabs take a row of their own
  that scrolls sideways. `ListToolbar.Sort` and `ListToolbar.Columns` keep only their icon under 640px.
- `Modal`'s corner button is named «بستن پنجره» (`t.common.closeDialog`), so a «بستن» in its footer is not a second
  button of the same name.

### Fixed

- A button or a link inside a cell of a selectable `DataTable` keeps the keyboard focus it takes; React Aria's grid
  handed it to a row, so a copy button revealed on focus could never be reached.
- `DataTable` redraws its rows when its columns change (`Table.Body` `dependencies`): React Aria keeps a row it
  drew for the same item.

## 0.10.0 - 2026-10-30

### Added

- `AppShell` takes `nav` as a list of groups, `{ id, label, items }`, as well as the flat list (which draws as it
  did). Each group is a `group` named by its label, a small muted line above its items; a group with no items is
  left out, label and all. HeroUI Pro's Sidebar (group labels, quiet rows, a count chip at the end of a row) was
  the layout; no Pro code.
- A nav item may carry `badge`, the number of things waiting there: a pill at the item's end (`۹۹+` above 99,
  nothing for zero or none). The pill is hidden from a screen reader and the link keeps its plain name (a name
  that differs from the visible text fails axe's `label-content-name-mismatch`); `badgeLabel(count)` (a new prop,
  the count in Persian digits), by default «۳ مورد در انتظار» (`t.shell.badge`), is its description.
- `AppShell` takes `header`, the start of its sticky bar for a breadcrumb trail or a title (it replaces the brand
  in the phone's bar and shrinks before it pushes `topbar`, the bar's end), and publishes the bar's height as
  `--nasim-header-height` on `<html>`; `tokens.css` turns it into `scroll-padding-top`, so a focused element
  scrolls clear of the bar (WCAG 2.2, Focus Not Obscured). The bar pads by the side safe areas as well as the
  top one. HeroUI Pro's Navbar with breadcrumbs was the layout.
- `AppShell` takes `contentWidth`, `"contained"` (default, `max-w-7xl`) or `"full"`: the page takes the whole
  width beside the sidebar.
- `AccountMenu`: the signed-in person as one button (a photo or the first letter of the name, the name, a line
  under it) that opens a menu of `items` `{ id, label, href?, icon?, tone? }`: an item with `href` is a link
  through `NasimProvider`'s router, one without it calls `onAction(id)`, a `"danger"` item goes last behind a
  separator. For `AppShell`'s `sidebarFooter`, which the phone's drawer shows too. PAYNYX's account menu stays
  its own: it is an icon button in a bar and signs out through its own environment.

- The demo gets an `AccountMenu` sample and a «نمایش قاب برنامه» button that shows `AppShell` whole: groups, a
  badge, the trail in the bar, the person's menu in the sidebar's foot, a full-width page.

### Changed

- The sidebar is 240px wide (was 256px) with a calmer current item (a tint and a small bar at its start, not a
  bar at its end), its footer pads 12px, and its links are 36px tall on a fine pointer and 44px on a coarse one, so eleven doors in four groups fit an
  800px window.
- A long item name takes two lines before it is cut (`line-clamp-2`), so «درخواست‌های نیازمند بررسی» is readable
  beside its badge.
- The phone's drawer pins its footer (the person's menu) under the scrolling list instead of after the last item, so a
  short screen never hides it.
- `Breadcrumbs`: the current step, which is no link, no longer gets the 44px target a coarse pointer gives a
  link, so a wrapped trail in a phone's bar is one row shorter.
- `RowActions` and `AccountMenu` share one internal `MenuItems` (the dangerous items last behind a separator); a
  `RowActions` menu looks and works as before.

## 0.9.0 - 2026-10-30

### Fixed

- `DataTable` cards were too tall: every value sat under its label and a lone kebab took a footer row. A field is
  now one line, the label at the start and the value at the end, wrapping under the label only when the value is
  long, and a `RowActions` kebab sits in the card's header beside the title and the checkbox. Real buttons keep
  the footer under a rule. The five-card list of the demo is a little more than half as tall at 390px.
- The previous and next chevrons of the numbered pagination carry `rtl:rotate-180` themselves, so previous points
  to the start (right) and next to the end (left) in a right-to-left page without depending on HeroUI's
  stylesheet; a test reads the class, the chevron's geometry and the order of the two buttons. `Pager` has
  words only and no chevron.
- The previous and next month buttons of the calendar pointed the wrong way in a right-to-left page: HeroUI sets
  `rotate: 0deg` on a calendar's chevrons inside a picker's popover, so «قبلی» at the start (right) pointed left.
  `DateTimeField` draws its own chevrons now (`ForwardIcon` beside `BackIcon`, internal), each turned by
  `rtl:rotate-180`; a test reads the geometry, the class and the order of the buttons.

### Added

- `TrendChip`: the change against the previous period. `change` (a fraction), `isInverse` (down is good), `suffix`
  and `size`. An arrow, a sign and the percent, never colour alone, and a sentence for a screen reader; flat at
  zero or when nothing can be compared. Layout from HeroUI Pro's TrendChip (direction, percent, a contextual
  suffix); the tints are `StatusChip`'s; no Pro code is used. `t.trend` and `formatChange` (internal) are its words.
- `Sparkline`: a tiny SVG line or area of a series. `data` with `null` for a gap, `summary` for a screen reader,
  `tone`, `variant` and `className`; no axes, the latest value dotted, time from the left as in `ColumnChart`. The
  KPI chart of HeroUI Pro (an edge-to-edge sparkline, `null` as a break, not a zero) was the model.
- `StatCard` grows `trend` (a `TrendChip`, at the end of the figure's line) and `sparkline` (under the hint),
  beside its `icon` and `hint`; a card without them is unchanged. HeroUI Pro's KPI (title and icon, the value
  with a trend chip, a chart at the bottom) was the layout.
- `ArrowUpIcon`, `ArrowDownIcon` and `FlatIcon` (internal) for the trend.
- `AreaChart`: a one- or two-series time series in SVG, no chart library. `ticks` (`label` for the axis, `title`
  in full), `series` of `{ value, text }` points (`null` is a gap), `yTicks` for the gridlines and their labels,
  `summary`, `empty`, `note`, `size` and a required `table` that holds every figure as text. The latest point of
  each series is dotted; hover, touch and the arrow keys, Home and End choose a step and show a tooltip and a
  cursor line, and a keyboard move is announced politely. The second series is dashed and neutral and a legend
  names both, so colour is never the only difference. Time runs from the left, as in `ColumnChart`. HeroUI Pro's
  Area Chart (gridlines, muted axis, a dashed hover cursor, a legend) was the layout; no Pro code, no Recharts.
- `SeriesTone` (internal): `"neutral"` joins `"accent"`, `"success"` and `"info"` for `Sparkline` and `AreaChart`.
- `DateRangeField`: a range of days in the Persian calendar on HeroUI's `DateRangePicker` and `RangeCalendar`,
  wrapped like `DateTimeField` (Persian digits, the app's `calendarLabel` and `clearLabel`, the year button named
  from Nasim's strings, month buttons with Nasim's own turned chevrons). The value is `DateRangeValue`, `{ start, end }`
  as Gregorian `YYYY-MM-DD` (`''` for none); in a form by `name` or controlled. `presets` (`DateRangePreset`
  `{ id, label, start, end }`, passed by the app) and `presetsLabel` draw a segmented group (HeroUI's
  `ToggleButtonGroup`) under the field; the one whose days are the value is chosen. HeroUI Pro's Segment, the time
  range control of its analytics page, was the model; no Pro code.
- `toJalaliDate` and `fromJalaliDate` (internal): a Gregorian day and the Persian-calendar day the picker shows.
- `Breadcrumbs`: the trail to the current page on HeroUI's `Breadcrumbs`. `items` (`BreadcrumbItem` `{ id, label,
href? }`), `label` and `className`. A navigation landmark named «مسیر صفحه», links that navigate through
  `NasimProvider`, the last step marked as the current page, a chevron between steps turned for a right-to-left
  page and hidden from a screen reader, a trail that wraps, 44px targets on a coarse pointer.
- `Kbd`: a shortcut in HeroUI's key caps. `keys` (`KbdKey` names are drawn as their Latin key caps, «Ctrl», «Esc»,
  with their Persian name on hover and as hidden text; any other string as it is), `variant`, `className`; left to right. `t.breadcrumbs` and `t.kbd`
  hold the words.
- `MultiSelect`: several of a list's options, for facet-like choices such as panels. HeroUI's `ComboBox` with
  `selectionMode="multiple"` (search as you type, a list that marks what is chosen, an empty-list line) and the
  chosen values below as a `TagGroup` with a remove button each, named «حذف» and then the tag (HeroUI's own says
  «Remove tag»), Delete and Backspace on a focused tag, and one «پاک کردن همه». `options`, `placeholder` and
  the common field props; in a form by `name` (an array) or controlled. `t.multiSelect` holds the words. This closes the
  gap the README listed for `Tag`. Under a coarse pointer a tag's remove button keeps its look and gets a 44px hit
  area (`tokens.css`, beside the close and icon buttons).
- The demo page has «آمار و نمودار» (a date range with presets, four key figures with a trend and a sparkline,
  every trend chip and two area charts on sample data), and the breadcrumbs, the shortcuts, `DateRangeField` and
  `MultiSelect` in the composites and the form.
- `t.areaChart`: the chart's words.
- The table disclosure of `ColumnChart` moved to a module both charts share; its markup is unchanged but for
  tabular figures in the cells.

## 0.8.0 - 2026-10-30

The parts of a list a person works on, for the admin panels (Seamless's first, PAYNYX's next): a table that
chooses, orders and opens rows, the toolbar above it and the bar that appears under it. The layout and
interaction were learned from HeroUI Pro's DataGrid, ActionBar and CRM template (checkboxes with an
indeterminate select-all, a tinted chosen row, filter buttons that show their value, the kebab with a
separator before the danger item, labels that collapse to icons on a phone) and are built here on the free
HeroUI Table, Pagination, Dropdown and Toolbar; no Pro code is used.

The parts of a detail-and-edit screen in an admin panel: a row opens a side panel, every id has a copy button,
a saved key is never shown again, a card-to-card method shows its card as a card, an account shows its usage
as a bar and a receipt photo can be zoomed. The layout of the panel follows HeroUI Pro's CRM template (a
dimmed backdrop, about 440 px from the end edge, the title and the close button at the top end, small muted
section labels, a grid of bordered figures, a sticky footer with the cancel and one main action), built from
free HeroUI parts only.

### Added

- `DataTable` selection: `selectedKeys` (a set of row ids) and `onSelectionChange`. A checkbox in every row and a
  select-all in the header (`Checkbox slot="selection"`), indeterminate while part of the page is chosen; Space
  chooses the focused row. The set holds ids, never `"all"`. On cards every card has a checkbox named after it and
  a select-all stands above the list. A chosen row is tinted with `accent-soft` (tokens.css).
- `DataTable` ordering: `allowsSorting` on `DataColumn`, `sortDescriptor` and `onSortChange` with the new type
  `SortDescriptor` (`{ column, direction }`). HeroUI's sortable header, `aria-sort` and React Aria's Persian
  announcement of the change; a sortable column's header is a string.
- `DataTable` `onRowAction(id)`: a press or Enter on a row (on a card, a press on its title button) opens it. A
  plain link or button inside a cell keeps its own press, as React Aria's own buttons do.
- `DataTable` `maxHeight`: the rows scroll in a region that tall under a sticky header (HeroUI's recipe: the
  scroll container and a sticky `Table.Header`). Cards ignore it.
- `DataTable` pagination grows: `pagination` with `total` and `pageSize` draws a summary in words («۱ تا ۲۰ از ۳۲۰»),
  numbered pages with ellipses (HeroUI `Pagination`, named in Persian, a constant count of buttons, fewer on a
  phone) and, with `pageSizes` and `onPageSizeChange`, a select labelled «تعداد در صفحه». Without `total` it
  stays the previous and next `Pager`. The type `DataPagination`.
- `RowActions`: the kebab of a row. A `Dropdown` named by `label`, items `{ id, label, icon?, tone? }`,
  `onAction(id)`; a danger item is tinted and goes last after a separator.
- `ListToolbar`, a compound part: the frame (a named group that wraps on a phone, `isDisabled` for every part
  through context) and `ListToolbar.Search`, `.Tabs` (items with counts), `.Facet` (one or several values, a
  button that wears its chosen value, «همه» first, a clear button), `.Sort` (columns and direction, a
  `SortDescriptor`), `.Columns` (column visibility), `.Refresh` (says it is refreshing, an auto-refresh interval
  menu of off, 15, 30 and 60 seconds; the screen owns the timer) and `.Actions` (the end slot). Facets,
  sort and columns are HeroUI `Dropdown` menus with section-level selection; Pro's toolbar order and its filter
  buttons that take the chosen value as their label were the model.
- `ActionBar`: the floating pill for a bulk selection, with `ActionBar.Action`. `count` shows it, `label` is the
  count in words, `onClear`; the actions are children and the danger one is tinted and last. A HeroUI `Toolbar`
  (arrow keys), named in Persian, above the safe area and a host bar, only opacity and translate move and not
  under reduced motion, a polite status for the count, and a layer (`useRegisterOverlay`) so Telegram's Back
  clears the selection. Pro's ActionBar (count, actions, danger last, close; labels that collapse to icons
  under 640px) was the model.
- `SearchBox` `isDisabled`.
- The demo page has a users list that puts the parts together on sample rows: the toolbar, the table with
  selection, ordering, opening, a height and pages, the row kebab and the bulk bar, in light and dark and as
  cards on a phone.
- `t.table`, `t.toolbar`, `t.actionBar`, `t.rowActions`: Nasim's own words for these parts.
- `SidePanel`: the detail or the edit form of a row. A drawer from the inline-end edge on a desktop (the edge
  comes from the document direction: left in a right-to-left page), the bottom sheet on a phone. `title`,
  `description`, a scrolling body, a footer that stays in view (cancel first, main action last), `size`
  (`"sm"` 420, `"md"` 480, `"lg"` 560 px), controlled by `isOpen` and `onOpenChange`. `isDismissable={false}` and
  `isBusy` behave like `Modal` (the backdrop, a drag and Escape close nothing; Back is ignored while busy),
  and it registers as an overlay layer, so Telegram's Back closes it. `overscroll-behavior: contain` on the
  panel and its body; motion is a slide and a fade only, and a fade alone under reduced motion. Layout after
  HeroUI Pro's detail sheet: the title and the close button at the top end, the footer under the body with the
  cancel and the main action sharing the width on a phone. It stays on `Drawer`, as `BottomSheet` is, so both
  bottom sheets drag alike. HeroUI 3.2.7's `Sheet` (swipe by native scroll snapping) was tried and left: its
  open and exit lifecycle runs on `IntersectionObserver` and scroll events jsdom lacks, so a closed sheet never
  leaves a test DOM; `BottomSheet` and `SidePanel` should move to it together, with browser tests.
- `CopyText`: a value with a small copy button beside it, in place of a separate «کپی آیدی» button. `value`,
  `label` (names the button, «کپی شناسه سرویس»), `children` (what is shown when it is not the value), `isLtr`
  (`dir="ltr"`, monospace, `translate="no"`) and `doneLabel`. Feedback in place: the icon becomes a check and a
  polite live region says «کپی شد»; a refused clipboard API falls back to the older copy command and then to a
  danger icon and a line of words, as `CopyButton` does. A press on it does not reach a row that opens on a press.
- `SecretField`: a write-only form field for a key, a token or a password the server keeps. It is given `isSet`
  and a `maskedHint` (`••••1234`) and never the secret. Not set: an input with an eye toggle. Set: a «ثبت شده»
  chip, the hint, «جایگزینی» and «پاک کردن». Replacing: an empty input with the eye and «انصراف», which returns to
  the set state; a clear shows «پس از ذخیره پاک می‌شود» with «بازگرداندن». It binds by `name` in `FormRoot` or is
  controlled, and its value is `undefined` (unchanged), the new text, or `''` (clear). `InputGroup` is the
  eye's frame (HeroUI's password toggle example); `t.secret` holds its words.
- `EyeIcon` and `EyeOffIcon` (internal) for the eye.
- `BankCard`: a card number drawn as a bank card for a card-to-card payment method. `number` (any digit script;
  it validates nothing), `holder`, `bank` (the app's own name), `isMasked` (only the last four digits reach
  the page), `size` (`"regular"`, or `"compact"` for a table cell). Sixteen digits in four left-to-right groups, the
  bank by the first six digits from a table of Iranian BINs (names in `t.bank`) and a tone to match, and a button that
  copies the digits without separators (still the whole number when masked).
- Card tokens in `tokens.css`: `--card-<tone>-from` and `-to` for eight tones, in light and dark, with
  `--card-foreground` and `--card-foreground-muted`. `bankCard.test.tsx` measures 4.5:1 for both texts across
  every face in both themes.
- `persianDigits` (internal, in `strings`): a string of digits as Persian digits, with no grouping.
- `UsageBar`: used of total for data or anything metered, on HeroUI's `Meter` (a `meter` role with
  `aria-valuetext`). `label`, `used`, `total` (`null` is unlimited: a full neutral bar and `∞`), `valueText` (the app
  formats the figures), `warningAt` (default 80) and `dangerAt` (default 100) as percents, `size` (`"regular"`,
  `"compact"` for a table cell). A warning and a danger add an icon and words for a screen reader, so the status is
  never colour alone; every fill colour is a token held at 3:1 on the track and the surfaces in both themes.
  The quota row of HeroUI Pro's detail sheet (a label and the figure on one line over a thin track) is the model.
- `ImageViewer`: a receipt photo or a PDF full screen in a `Modal` (`size="full"`). `src`, `title` (the dialog's
  name), `alt`, `type` (`"image"` or `"pdf"`), `downloadHref` with `downloadName`, or `onDownload`, and `isOpen` with
  `onOpenChange`. A toolbar of zoom in, zoom out (with the level), rotate, reset and download, all named in Persian;
  `+`, `-`, `0`, `R` and Escape by key or key code, arrow keys to pan, the wheel and a trackpad pinch towards the
  pointer, a drag to pan inside the picture's overflow, two fingers to pinch, a double click to zoom. A picture on
  its side is fitted to the stage; only `transform` moves, none under reduced motion. A loading and an error state
  (the download still works in it); a PDF is an `<object>` with a fallback that says so and links the file.
- Viewer tokens in `tokens.css`: `--viewer-background`, `--viewer-foreground` and `--viewer-muted`, dark in both
  themes, held at 4.5:1 (`imageViewer.test.tsx`).
- `formatPercent` (internal, in `strings`): a fraction as a percent in Persian digits.

### Changed

- HeroUI 3.2.7 (`@heroui/react`, `@heroui/styles`) and React Aria Components 1.22.1, with the workspace's
  `overrides` moved to `react-aria` 3.53.1 and `react-stately` 3.51.0, the set 3.2.7 asks for. 3.2.7 brings
  `Sheet` and RTL fixes to `Slider` and `Switch`. The same React Aria set was refused with 3.2.6 (a modal closed
  by a finished request stayed on screen); with 3.2.7 the PAYNYX web e2e suite passes (760), except
  `qa-bundle.spec.ts`'s first-load budget for `/pay/inv_TEST01` (247 KB gzip), which `main` already fails at
  281 KB and this move takes to 285 KB. A form test now waits for
  the submit button and its spinner together, as 3.2.7 drops the spinner one render after the button is enabled.
- `CopyButton`'s clipboard code (the API, the older command, the done and failed states) moved to a module
  `CopyText` shares; nothing changes for a screen.
- `BottomSheet`'s body names `overscroll-contain` itself instead of relying on HeroUI's stylesheet.

### Fixed

- `Tabs` without `content` (tabs that only select what the page shows) pointed `aria-controls` at a panel that
  did not exist, which axe reports as an invalid attribute value. Each such tab now has an empty hidden panel.

## 0.7.2 - 2026-10-28

### Fixed

- A menu (dropdowns, the account menu) has 0.5rem padding instead of 0.25rem, so the focus ring of its first
  and last item is no longer cut off at the popover's edge.

## 0.7.1 - 2026-10-28

### Fixed

- A checkbox's control has a 0.2rem corner instead of HeroUI's 0.375rem: on a 1rem box the old corner
  looked like a radio button, and a multi-choice list (the cards a phone serves) read as single choice.

## 0.7.0 - 2026-10-27

A new part: a list ordered by dragging, for the admin screens that order a few things (payment gateways,
start-menu buttons).

### Added

- `SortableList`: `items` (`{ id, label, description? }`), `onReorder(ids)`, `label` and `isDisabled`. It is
  controlled and keeps no order. A mouse or touch drags a row; the keyboard and screen readers use the drag
  handle React Aria gives a `GridList` row. Every row also has «بردن به بالا» and «بردن به پایین» buttons, the
  single-pointer alternative to dragging (WCAG 2.2, 2.5.7), with the first row's up and the last row's down
  disabled; focus follows the pressed button and a polite line says where the row went. Followed in React
  Aria Components 1.21.1: `GridList` + `useDragAndDrop` (`getItems`, `acceptedDragTypes`, `onReorder`,
  `renderDropIndicator`, `isDisabled`) and `<Button slot="drag">`, as the skill's dnd guide and
  `GridList.mjs` describe them. The README's `SortableList` section has the details.
- `t.reactAria['@react-aria/dnd']`: React Aria's drag-and-drop words in Persian (the handle's name, the
  instructions, the announcements). Before this, any drag in a Nasim part was announced in English.
  `reactAriaStrings.test.tsx` now lets the key names `Escape` and `Tab` stand in Persian text, as it
  already did `Enter`, `Alt` and `Delete`.

## 0.6.1 - 2026-10-27

Seamless moves onto `@nyxon/nasim`; its checkout needed one part Nasim lacked.

### Added

- `FormFields`: the fields of a form whose submit lives outside it (Telegram's MainButton, a sheet's
  footer). They bind by `name` as in `FormRoot`, with no `<form>` drawn, so Enter submits nothing and a
  small form of its own may sit inside. Since 0.6.0 a named field needs a form around it, and React Hook
  Form's own `FormProvider` no longer counts as one.

## 0.6.0 - 2026-10-23

What two reviews of the move onto Nasim found.

### Changed

- Choosing the `defaultMode` again (a person who flips the theme twice and lands on «follow my device») forgets
  the saved choice: the storage entry is removed and the cookie expires, instead of saving «system» for a
  year. Where the default is not `"system"` (Telegram), «system» is still a choice and is saved.
  `themeCookie.test.tsx` pins the cookie: `Path=/`, `SameSite=Lax`, one year, `Secure` on https, removal.
- Less on every page. React Hook Form is imported by `FormRoot` and its `boundField.tsx` only: a field given
  a `name` reaches the form through a context `FormRoot` provides, so a page whose fields are all controlled no
  longer ships it. A field with a `name` and no `FormRoot` throws a clear error (it used to fail inside React
  Hook Form). The tenant accent maths (`applyAccent`) is loaded with a dynamic import when `accent` is passed
  instead of with the theme provider. `bundle.test.tsx` guards both.

### Fixed

- A `DataTable` card whose `isActions` cells all render nothing (a revoked key has nothing to do) had an empty
  footer: a rule and a gap with no button. It has no footer now.
- `CopyButton` showed nothing when copying failed, and its screen-reader text said «متن انتخاب شد» though it
  selects nothing. A failed copy now puts a danger icon on the button and a line of words under it,
  «کپی نشد؛ مقدار را دستی انتخاب و کپی کنید.», which is also the live region; it stays until the next
  press. `CopyField`, which does select the text, keeps its own hint.
- A field's `description` that appeared after the field did was not tied to its control: React Aria links a
  control to its description when the field mounts, and again only when told that a description exists, so
  the hint of the option just chosen described nothing for a screen reader. `TextField`, `TextAreaField`,
  `NumberField`, `SelectField`, `RadioGroupField`, `CheckboxGroupField` and `DateTimeField` now tell it
  (`lateDescription.test.tsx` covers every field, mounted with the hint and given it later). The README says
  that help for a field is its `description`.
- `DateTimeField`'s year button was named by HeroUI in English («Mehr 1405 AP, year selector»). It now takes its
  name from its visible month and year plus “انتخاب سال” (`t.calendar.selectYear`), so the label is Persian and
  contains the text it shows. The README's «Not exported yet» list is corrected: it called the year picker
  impossible to override and still listed `Tabs`, which Nasim has had for a while.
- One copy of React Aria. `@heroui/react` reads its hooks from `react-aria` and Nasim's `I18nProvider` comes
  from `react-aria-components`; the workspace resolved two copies of `react-aria` (3.53.1 and 3.52.1) and of
  `react-stately`, each with its own locale context, so the date picker's month and year button and its year
  list ignored the provider and drew Latin digits, English months and an «AP» era on an English browser. The
  root `overrides` now pin `react-aria` 3.52.1, `react-stately` 3.50.0 and `react-aria-components` 1.21.1
  (Nasim's own pin), the same way `lucide-react` is pinned; the newest set (3.53.1, 3.51.0, 1.22.1) leaves a
  modal that a finished request closed on screen in the e2e suite. `calendarLocale.test.tsx` opens the
  calendar under `en-US` and fails when the copies drift apart.
- Two README claims that were false are corrected. Composites and form fields were «under about 80 lines» and
  several are not; the rule is one idea per file. «A dark device with the `system` mode paints the first
  frame light» was true of `tokens.css` alone and not of a product that hands over a `palette`, whose
  stylesheet carries a `prefers-color-scheme: dark` rule.

## 0.5.0 - 2026-10-23

PAYNYX's web app moves onto Nasim; what its screens needed and Nasim lacked is generic and lands here.

### Added

- `palette` on `NasimProvider`: a product supplies its whole palette (surfaces, text, the accent and
  four statuses, light and dark, `#rrggbb`) and Nasim renders it as a stylesheet, on the server too, with
  a `prefers-color-scheme: dark` rule so a dark device paints dark from the first byte. `checkPalette`
  measures the same contrast rules as `tokens.css` (text 4.5:1, controls 3:1, the soft pairs, hover shades)
  and names every pair that fails; `paletteCss` and `paletteSchemes` expose the stylesheet and the
  surfaces a tenant `accent` is fitted against (`readableAccents` and `applyAccent` take them).
- The `info` status: `--info`, `--info-foreground`, `--info-soft`, `--info-soft-foreground` and the
  Tailwind colours `bg-info`, `bg-info-soft`, `text-info-soft-foreground`, held to the same contrast rules.
- The theme choice is also saved in the cookie `THEME_COOKIE` (`nasim-theme`). A server layout reads it
  with `parseThemeMode` and passes `initialMode` to `NasimProvider`, so there is no flash on a
  non-default theme. `persist={false}` writes neither.
- `contrastRatio` is exported with the other colour helpers.
- Display parts a dashboard repeats on every screen: `StatusChip` (icon and words on a soft tint, five
  tones), `Notice` (an inline message with a tone, a title and a role), `StatCard`, `SectionCard` (a card
  named by its own heading), the skeletons `SkeletonRows`, `TableSkeleton` and `PageSkeleton`,
  `OfflineBanner` with `useOnline`, `CopyButton` (with the older copy command as a fallback for a WebView)
  and `Collapsible` (a native disclosure). The presentational ones render on the server.
- Every form field also works controlled, with `value`, `onChange` and `errorMessage` instead of `name`
  (a filter bar, a dialog, a flow that keeps its own state), and takes `className` and `data-testid`.
  `TextField` gains `minLength` and `spellCheck`, and its label may be a node.
- `RadioGroupField`, `CheckboxGroupField` and `CheckboxField`; `DateTimeField` (a date and time in the Persian
  calendar, value kept as the Gregorian local string); `HexColorPicker`.
- Structure for a dashboard: `AppShell` (sidebar, phone bar and drawer, `<main>`, safe areas), `DataTable`
  with `Pager` (loading, error, empty and paged states on React Aria's grid), `Modal` (a centred dialog that
  registers as a layer) and `Tabs` (HeroUI's English scroll-button names are set in Persian).
- `PageHeader` takes a node for its description, a `meta` line and `className`, and its actions wrap under the
  title on a narrow screen. `EmptyState` takes a node for its description and an element for its action.
- `ConfirmDialog` takes `isPending` when its caller owns the running action (a mutation), and a node or children
  as its body. `ErrorState` takes children as detail under the message. `LinkButton` adds
  `rel="noopener noreferrer"` to `target="_blank"`. `tokens.css` carries HeroUI's RTL fix for a drawer's
  placement.
- `ThemeToggle`, a round icon button that flips light and dark and hands the choice back to the host
  (`useTheme` gains `automatic` and `automaticScheme` for it).
- `DataTable` takes `cards="sm" | "md"`: below that breakpoint every row is a card (title, labelled values,
  footer actions), driven by the new column fields `isActions` and `hideOnCard`; `useIsNarrow` is the same
  media query as a hook.
- `ColumnChart` and `BarTable`: accessible charts in plain SVG and HTML (no chart library) where every
  exact value is text: a tooltip on each bar, a summary for the picture, a data table behind a disclosure
  (`ColumnChart`), and a table whose rows carry a bar (`BarTable`). Server-renderable.
- `NavTabs`: sibling pages under one menu entry as a tab-looking bar of links (`aria-current` on the page on
  screen), for what `Tabs` is not: a page of its own behind each tab.
- `KeyValueList` takes a node for a label, skips `false`, `null` and `undefined` entries, takes `className`,
  wraps a long value under its label in the `split` layout, and has a `grid` layout (two columns, label above
  value) for the details of one record.
- `StaticTable`, read-only rows in HeroUI's table skin that a Server Component renders (a comparison, a
  list of banks); the scroll region is named and takes focus.
- A controlled field's `errorMessage` may be `null` as well as `undefined`: a lookup that finds no error
  passes straight through.
- `AppShell`'s menu button and the drawer's close button show their name in a tooltip, as the other
  icon-only buttons of a dashboard do.

### Changed

- `SubmitButton` is disabled while it runs, with a decorative spinner, instead of React
  Aria's `isPending`: that announces the button by its own id, and a form that closes or is replaced on
  success left the announcement pointing at a removed element (axe `role-img-alt`).
- Zod's Persian fallback locale is set when `FormRoot` loads, from `zod/v4/locales/fa.js`, instead of in
  `NasimProvider` from the whole `z.locales` namespace: a page without a form no longer ships Zod (about
  15 KB gzip).
- `PageHeader`'s actions may shrink and wrap on a phone, and a `.card` never grows past its column, so a
  long row of buttons or a wide chart no longer widens the page.

## 0.4.0 - 2026-10-23

Nasim leaves the Seamless web app and becomes `@nyxon/nasim`, a workspace package of the NYXON
monorepo (`libs/nasim`) that any dashboard can use. Its first consumer is `apps/paynyx/web`.

### Changed

- The sources moved under `src/`; the package exports `.` (the components), `./tokens.css`, `./fonts.css`
  and `./demo` (`NasimDemo`) as TypeScript and CSS source. An app compiles it with
  `transpilePackages: ['@nyxon/nasim']` and tells Tailwind where to look with `@source`.
- `NasimProvider` no longer takes a TanStack `router`. It takes `navigate(href, options?)` and an optional
  `useHref`, handed to React Aria's `RouterProvider`; `routerOptions` on a `Link` carries
  `{ replace?, scroll? }` (`NasimNavigate`, `NasimNavigateOptions`). An address with a scheme or a
  `//host` still never reaches the router.
- Nasim's own words are in `src/strings/` (`common`, `state`, `stepper`, `toast`, `reactAria`) instead of
  the Seamless app's string tree. The Seamless-only keys (`theme`, `toman`) stay with the app; the demo
  carries its own copy.
- The six icons are inline SVG (Solar, linear set, CC BY 4.0) instead of `~icons/solar/*`, so no bundler
  plugin is needed.
- `fonts.css` only chooses the font: the `@font-face` rules are gone and the app loads the files. Each
  `[data-font]` rule reads `--font-<id>` (what `next/font` exposes) and falls back to the family name.
- React Aria's message functions in `t.reactAria` are typed per message instead of `any`.

### Added

- `'use client'` on every module that holds state, effects, context or an event handler. `KeyValueList`,
  `Stepper`, `Cover`, `LoadingState`, `EmptyState` and the colour helpers can be imported from a Server
  Component. Nothing reads `window`, `document` or `localStorage` during render: the React Aria
  dictionary is installed in the browser only, and the saved theme choice is read after hydration.
- `NumberField` names its steppers and its role from the Persian strings, so a server-rendered page does
  not say «Increase» and «Decrease» in English.

### Fixed

- `Select` and `SelectField` fall back to the Persian placeholder when `placeholder` is passed as
  `undefined` (it used to reach React Aria's English «Select an item» in a server render).

### Removed

- The Seamless build tooling: oxlint, the strings and comments checks, Biome and the React Compiler in the
  tests (a test that only asserted the compiler's output went with it). `bunx nx run-many -t typecheck test
-p @nyxon/nasim` and Prettier replace them.

## 0.3.9 - 2026-10-12

### Added

- `NasimProvider` takes `font`, the reseller's font: `data-font` on `<html>`, with `fonts.css` holding the
  faces of Vazirmatn (the default), Estedad, Mikhak, Sahel, Shabnam, Noto Sans Arabic FD and Parastoo and
  one `[data-font]` rule per font (family and digit feature). `data-font` with `font-sans` on any element
  previews a font.
- `OptionCards` takes `className` (a grid of cards) and a node as a card's `description`.

### Changed

- The Farsi-digits feature is no longer fixed to `ss01` on `html`: it follows the font (`--nasim-font-features`).

## 0.3.8 - 2026-10-12

### Added

- `ColorPicker`, `ColorArea`, `ColorSlider` and `ColorSwatch`, exported from HeroUI for a colour chosen
  by eye (a swatch that opens a popover with a saturation and brightness area and a hue slider), shown in
  the `/__nasim` demo. React Aria's colour labels and colour names are translated in `t.reactAria`.

## 0.3.7 - 2026-10-09

### Changed

- `CopyField` is one pressable field: the label above, the value left to right (cut in the middle with
  an ellipsis, its last characters kept) and a «کپی» mark that turns into «کپی شد». It takes children,
  shown under the field (a QR button, a pager). The value is no longer an input.

## 0.3.6 - 2026-10-08

### Added

- `MessageBar`, a chat's compact composer (attach, a text box that grows to five lines, send; Enter
  sends) that can show a note instead once the conversation is closed.
- `Cover`: a 16:9 picture box whose placeholder (accent-tinted gradient and the kind's icon) stands in
  for a missing or loading picture, so cards with and without a picture have the same shape.

## 0.3.5 - 2026-10-07

### Added

- `BottomSheet` takes `isDismissable` (`false` for a flow that moves money: the backdrop and a drag
  down close nothing; Escape, the close button and the host's Back still do) and `isBusy` (a request is
  running: the same presses are ignored until it ends).

### Fixed

- A quick second tap on a wizard's Continue could land on the backdrop and close the sheet: the next
  step is shorter, so the button had moved. A press on the backdrop is now ignored for half a second
  after the content changes height, and while the sheet opens.

## 0.3.4 - 2026-10-07

### Fixed

- The text of a soft success or warning chip read 4.3:1 on the tint a hovered list row gives it (a
  service's «active» on its card under a pointer) and on the tertiary surface, under the 4.5:1 text
  needs. Both soft texts now mix half and half with the page text in the light theme, and
  `tokens.test.ts` holds every soft text at 4.5:1 on every surface, `--default` and the overlay included.

## 0.3.3 - 2026-10-07

### Fixed

- A placeholder in a search, number or other field Tailwind's preflight styles was half the text
  colour (3.4:1 on white, under the 4.5:1 text needs). Every `input` and `textarea` placeholder now
  takes `--field-placeholder`, which `tokens.test.ts` holds at 4.5:1 on each surface in both themes.

## 0.3.2 - 2026-10-07

### Fixed

- An off `Switch`'s track was HeroUI's pale fill, 1.19:1 on a white surface, so the state could not be
  seen (WCAG 1.4.11). The track is now the field border (3:1 or more on every surface, in both themes),
  and a hovered track mixes towards the text instead of towards transparent, so it never gets paler.

## 0.3.1 - 2026-10-07

### Added

- `ScrollRegion`: content wider than the screen (a price table) scrolls sideways, and only then is it
  a named focus stop a keyboard can scroll.
- The accent maths is public: `readableAccents`, `accentRatios`, `SCHEMES`, `MIN_UI`, `MIN_TEXT`,
  `parseHex`, `toHex` and `oklchToRgb`, so a screen that lets an admin pick the brand colour can show
  what the shop will really use in each theme and how readable it is.

## 0.3.0 - 2026-10-07

### Added

- `SearchBox`, `FilterChips` and `OptionCards`: a list's search field, a one-of-few filter drawn as chips
  and a one-of-few choice drawn as cards (a package with its price, a payment method with its fee).
  The services, transactions, tickets, wallet and renewal screens need all three.
- `Stepper`: the position in a flow of a few steps, as a bar and as words. The renewal and transfer
  sheets use it.
- `TextAreaField`: the multi-line field for notes and messages, with the same RHF + Zod behaviour as
  `TextField`.
- `Switch` is exported for a setting that acts at once. A form still uses `SwitchField`.

### Changed

- `CopyField` takes `multiline` for a value of several lines, such as a WireGuard profile.
- `NumberField` takes `hideSteppers` for an identifier (a Telegram id), where − and + mean nothing.
- `BottomSheet`'s footer takes no room while it has nothing in it: a sheet whose action is Telegram's
  MainButton passes a footer that renders nothing, and used to keep an empty strip at the bottom.

### Fixed

- HeroUI labels the search field's clear button "Close"; `SearchBox` labels it in Persian.

## 0.2.4 - 2026-10-06

### Added

- `EmptyState` and `ErrorState` take `titleRef`: the title becomes focusable and a screen that swaps a
  state in can move focus to it, so a keyboard user is where the news is and a screen reader hears it.
- `ErrorState` takes `retryIn` (seconds): the retry button counts them down before it works, for a
  429's `Retry-After`.

## 0.2.3 - 2026-10-06

### Added

- `usePageHeading`: `PageHeader`'s h1 announces its title while it is on screen, so the host's top
  bar can leave out a name the page already shows.

## 0.2.2 - 2026-10-06

### Added

- `useBottomBar`: a host's bottom bar publishes its height as `--nasim-bottom-bar`, and toasts sit
  above it instead of over it.
- `px-safe`, `px-page` and `p-page` utilities for the safe-area insets. The left and right insets
  are physical; padding them with `ps-*`/`pe-*` put a notch's room on the wrong side of a
  right-to-left page. README rule 4 says so.

### Changed

- `BottomSheet`'s body is a named, focusable section only when its content scrolls. A short sheet
  no longer adds a stop to the keyboard path.

### Fixed

- `PageHeader` draws its back arrow 44px tall on every screen size and centres the title on it: the
  title sat 5px above the arrow's centre.
- The tenant accent is written as an `oklch()` inside sRGB. It used to keep the brand's chroma
  although the colour had been fitted after reducing it, so a browser clipped it and the contrast
  that was measured was not the one shown (text on a pure blue accent in the dark scheme was 4.16:1).
  A browser-level test now measures the painted colours of the edge cases.

## 0.2.1 - 2026-10-06

### Fixed

- A link with a scheme (`https://t.me/...`, `tel:`, `mailto:`) or a protocol-relative address lost
  its address when `NasimProvider` had a router: the bridge turned it into a path of the app
  (`/login/https:/t.me/...`). External addresses now reach the `href` untouched.

## 0.2.0 - 2026-10-06

### Added

- `useOverlayStack` and `useRegisterOverlay`: open dialogs and sheets form a stack that a host can
  close from outside (Telegram's BackButton). `BottomSheet` and `ConfirmDialog` register themselves.
- `NasimProvider nativeBack` and `useNativeBack`: `PageHeader` omits its back arrow when the host
  has a back button.
- `persist` on `NasimProvider`/`ThemeProvider`: `false` neither reads nor writes the saved theme, so
  Telegram's scheme is never overridden by the website's saved choice on the same origin.
- `--nasim-chrome-top` and `--nasim-chrome-bottom`: the colours a host app paints around the page.
- `readableAccents`, `--nasim-accent-light/-dark` and their `-foreground` partners.
- `EmptyState` and `ErrorState` take `as="h1"` for when they are the whole page.
- `initialScheme` on `NasimProvider`/`ThemeProvider`: the external scheme known at the first render,
  so a host that reads Telegram's launch theme synchronously never renders in the device's scheme.

### Changed

- The tenant accent is fitted to each colour scheme separately (accent 3:1 against the page and
  surfaces, text on it 4.5:1, soft text 4.5:1 on the soft tint and the secondary button fill); the
  default accent has its own dark value. The README separates text tokens from fills.
- `SubmitButton` reads the submitting state from a context that `FormRoot` publishes through
  `useFormState`, so it works when the React Compiler memoises the form element.
- Left-to-right values align the same way everywhere: start edge in fields and stacked
  `KeyValueList` rows, end edge in two-column rows.
- `BottomSheet`'s scrolling body is a named section that takes focus; toasts keep clear of the safe
  areas; `ErrorState` announces only its title and message; `KeyValueList` rows take an optional `id`.

- `applyAccent`'s undo puts back the colours that were there before instead of removing them.
- The `/__nasim` gallery runs under the app's own provider, so there is one theme controller and one
  toast region; its colour buttons only preview other brand colours on top.

### Fixed

- `LoadingState` kept a `<p>` inside `<output>`; `KeyValueList` collided on repeated labels.

### Removed

- `--nasim-duration-fast` and `--nasim-duration-base` (nothing used them).

## 0.1.0 - 2026-10-06

First release of «نسیم», built on HeroUI 3.2.6.

### Added

- `NasimProvider`: Persian locale and React Aria strings, in-app link navigation through the
  TanStack router, the theme controller, the tenant accent and the toast region.
- Theme controller with modes `system`, `light`, `dark` and `telegram`. `setScheme` lets the Mini App
  shell feed Telegram's colour scheme without this folder importing Telegram. The choice is
  remembered in `localStorage` and applied as `class` and `data-theme` on `<html>`.
- Tenant accent: a brand colour is nudged until text on it (and on its hover shade) passes WCAG AA.
- Tokens: light and dark palettes, bordered fields in both themes, invalid-field borders,
  Persian line heights, `--nasim-safe-*` safe-area tokens that combine the device insets with
  Telegram's, and a 44px touch target token.
- Composites: `PageHeader`, `SubmitButton`, `LoadingState`, `EmptyState`, `ErrorState`,
  `ConfirmDialog`, `KeyValueList`, `CopyField`, `BottomSheet`.
- Forms for React Hook Form and Zod: `FormRoot`, `TextField`, `NumberField`, `SelectField`,
  `SwitchField`.
- Primitives: Persian-labelled `Spinner`, `CloseButton` and `Select`, the router-aware
  `LinkButton`, and re-exports of the HeroUI components the app needs.
- Persian strings in `src/strings/fa.ts` and `bun run check:strings` (Latin JSX text, literal
  accessibility attributes and unused keys; existing screens are listed in a baseline that may
  only shrink).
- Tests: every composite in light and dark with axe, keyboard use of `ConfirmDialog` and
  `BottomSheet`, double-submit protection, Persian labels, token contrast and accent contrast.
- Demo route `/__nasim` (development only).

### Known gaps

- `Tabs`, the calendar year picker, `Pagination`, `Autocomplete` and `Tag` are not exported: they
  contain English labels that cannot be overridden from outside.
