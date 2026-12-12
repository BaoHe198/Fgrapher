import type { Locator } from "@playwright/test";
import { expect } from "@playwright/test";

/**
 * Picks a choice in a NativeSelect (components/ui/native-select.tsx). Since
 * 07/12/2026 its label points at a button that opens a floating list, not at
 * a <select>, so `selectOption` no longer applies: open the list and click
 * the option, as a visitor with a mouse does. `option` is the visible label,
 * or a position in the list (0 is the "nothing chosen" row).
 */
export async function chooseOption(field: Locator, option: string | number) {
  await field.click();
  const page = field.page();
  const choice =
    typeof option === "number"
      ? page.getByRole("option").nth(option)
      : page.getByRole("option", { name: option, exact: true });
  const label = (await choice.textContent())?.trim() ?? "";
  await choice.click();
  await expect(field).toContainText(label);
}
