import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const sample = (name: string) => fileURLToPath(new URL(`../public/samples/${name}`, import.meta.url));

test("upload a Passport and render its timeline", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(sample("passing.sentinel"));
  // No pin entered: the signature checks out but the signer is not yet trusted.
  await expect(page.getByTestId("verdict")).toContainText("INDETERMINATE");
  await expect(page.getByTestId("timeline-step")).toHaveCount(7);
  await expect(page.getByText("Journal: 12 hash-chained events")).toBeVisible();
});

test("a tampered upload is INVALID and renders no timeline", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(sample("tampered.sentinel"));
  await expect(page.getByTestId("verdict")).toContainText("INVALID");
  await expect(page.getByTestId("verdict")).toContainText("payload digest mismatch");
  await expect(page.getByTestId("timeline-step")).toHaveCount(0);
});

test("try a sample, then open its shareable link", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Signed, but policy denied" }).click();
  await expect(page.getByTestId("verdict")).toContainText("VALID");
  await expect(page.getByText("Checks did not pass.")).toBeVisible();
  await page.getByRole("button", { name: "Create shareable link" }).click();
  const link = page.getByTestId("share-link");
  await expect(link).toHaveText(/\/v\/[0-9a-f]{64}$/);
  await link.click();
  await expect(page.getByRole("heading", { name: "Shared Passport result" })).toBeVisible();
  await expect(page.getByTestId("verdict")).toContainText("VALID");
  await expect(page.getByText("DENY")).toBeVisible();
});
