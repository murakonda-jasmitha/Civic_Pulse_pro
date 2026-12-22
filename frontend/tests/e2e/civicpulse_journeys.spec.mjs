import { expect, test } from "@playwright/test";

test.describe.serial("CivicPulse 2.0 FinTech & Worker Portal E2E Journeys", () => {
  let createdWorkerCode = "";
  const workerPass = "WorkerPass@2026";
  const workerEmail = `asha.waste.${Date.now()}@civicpulse.in`;
  const workerMobile = `98${String(Date.now()).slice(-8)}`;

  test("Journey 1: Admin Worker Registration, Auto Wallet & Separate Worker Portal Login + RBAC", async ({
    page,
  }) => {
    // 1. Admin logs in via dedicated /admin/login portal
    await page.goto("/admin/login");
    await page.getByPlaceholder("admin_civic").fill("admin_civic");
    await page.locator('input[type="password"]').fill("CivicAdmin@2026");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/admin/dashboard");
    await expect(page.getByText("City Super Administrator Dashboard")).toBeVisible();

    // 2. Navigate to Department-Wise Worker Management and select WASTE
    await page.goto("/admin/workers");
    await page.getByRole("button", { name: /Solid Waste Management/i }).click();
    await expect(page.getByText(/Solid Waste Management \(WASTE\) — Worker Roster/i)).toBeVisible();

    // 3. Open Add Worker form under WASTE and fill manual registration fields
    await page.getByRole("button", { name: /Add Worker to WASTE/i }).click();
    const modalForm = page.locator("form").filter({ hasText: "Save Worker" });
    await modalForm.locator('input[type="text"]').nth(1).fill("Asha WasteLead");
    await modalForm.locator('input[type="email"]').fill(workerEmail);
    await modalForm.locator('input[type="text"]').nth(2).fill(workerMobile);
    await modalForm.locator('input[type="text"]').nth(3).fill("Sanitation Supervisor");
    await modalForm.getByPlaceholder("name@bank").fill("asha.waste@okaxis");
    await modalForm.getByPlaceholder("As per bank passbook").fill("Asha WasteLead");
    await modalForm.getByPlaceholder("9-18 digits").fill("912345678901");
    await modalForm.getByPlaceholder("SBIN0001234").fill("SBIN0004321");
    await modalForm.locator('input[type="password"]').fill(workerPass);

    await modalForm.getByRole("button", { name: "Save Worker" }).click();

    // 4. Verify Worker appears in WASTE roster and capture generated WRK-WASTE-... ID
    await expect(page.getByText(/Asha WasteLead/i).first()).toBeVisible();
    const codeText = await page
      .locator("table tbody tr")
      .filter({ hasText: workerEmail })
      .locator("td")
      .first()
      .innerText();
    createdWorkerCode = codeText.trim();
    expect(createdWorkerCode).toMatch(/^WRK-WASTE-/);

    // 5. Clear session and verify Separate Worker Portal Login & RBAC isolation
    await page.evaluate(() => localStorage.clear());
    await page.goto("/worker/login");

    // Admin credentials must be rejected by Worker Portal
    await page.getByPlaceholder(/WRK-ROADS-0001/i).fill("admin_civic");
    await page.locator('input[type="password"]').fill("CivicAdmin@2026");
    await page.getByRole("button", { name: /Login to Worker Portal/i }).click();
    await expect(page.getByText(/restricted to WORKER accounts/i)).toBeVisible();

    // Newly registered Worker signs in with generated Worker ID
    await page.getByPlaceholder(/WRK-ROADS-0001/i).fill(createdWorkerCode);
    await page.locator('input[type="password"]').fill(workerPass);
    await page.getByRole("button", { name: /Login to Worker Portal/i }).click();
    await page.waitForURL("**/worker/dashboard");
    await expect(page.getByText(createdWorkerCode, { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Available Wallet Balance")).toBeVisible();

    // Check Worker Profile & Department pages
    await page.goto("/worker/profile");
    await expect(page.getByText(workerEmail)).toBeVisible();
    await page.goto("/worker/department");
    await expect(page.getByRole("heading", { name: "Solid Waste Management" })).toBeVisible();

    // Worker attempting to visit Admin route is redirected back to /worker/dashboard
    await page.goto("/admin/workers");
    await page.waitForURL("**/worker/dashboard");
  });

  test("Journey 2: Donation Failure Guard, Verified ₹1,00,000 Credit, Threshold Distribute Funds & Wallet Credit", async ({
    page,
  }) => {
    // 1. Donor / Citizen logs in and visits /donate
    await page.goto("/login");
    await page.locator('input[type="text"]').fill("citizen_demo");
    await page.locator('input[type="password"]').fill("Citizen@2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/citizen/dashboard");

    await page.goto("/donate");
    await page.getByRole("button", { name: /Solid Waste Management/i }).click();

    // 2. Test Failed / Cancelled checkout keeps department balance untouched
    await page.locator('input[type="number"]').fill("1000");
    await page.getByRole("button", { name: /Proceed to Pay/i }).click();
    await page.getByRole("button", { name: /Cancel \/ Simulate Failed Payment/i }).click();
    await expect(page.getByText(/Department balance was not credited/i)).toBeVisible();

    // 3. Complete verified ₹1,00,000 donation to WASTE
    await page.getByRole("button", { name: "₹1,00,000", exact: true }).click();
    await page.getByRole("button", { name: /Proceed to Pay/i }).click();
    await page.getByRole("button", { name: /Complete Verified Sandbox Payment/i }).click();
    await expect(page.getByText("Payment Verified & Credited")).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();

    // 4. Admin opens Dashboard -> sees Ready for Distribution & Distribute Funds button -> Confirms!
    await page.evaluate(() => localStorage.clear());
    await page.goto("/admin/login");
    await page.getByPlaceholder("admin_civic").fill("admin_civic");
    await page.locator('input[type="password"]').fill("CivicAdmin@2026");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/admin/dashboard");

    await expect(page.getByText(/Departments Ready for Fund Distribution/i)).toBeVisible();
    const wasteCard = page
      .locator("div.rounded-xl")
      .filter({ hasText: "Solid Waste Management (WASTE)" })
      .filter({ hasText: "Distribute Funds" })
      .last();
    await wasteCard.getByRole("button", { name: "Distribute Funds" }).click();

    await expect(page.getByText(/Confirm Fund Distribution — Solid Waste Management/i)).toBeVisible();
    await page.getByRole("button", { name: /Confirm & Credit Wallets/i }).click();
    await expect(page.getByText("Distribution Batch Completed")).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();

    // 5. Worker verifies credited ₹1,00,000 balance in Wallet & Transactions
    await page.evaluate(() => localStorage.clear());
    await page.goto("/worker/login");
    await page.getByPlaceholder(/WRK-ROADS-0001/i).fill(createdWorkerCode);
    await page.locator('input[type="password"]').fill(workerPass);
    await page.getByRole("button", { name: /Login to Worker Portal/i }).click();
    await page.waitForURL("**/worker/dashboard");
    await expect(page.getByText("₹1,00,000.00").first()).toBeVisible();

    await page.goto("/worker/transactions");
    await expect(page.getByText("DISTRIBUTION_CREDIT").first()).toBeVisible();
  });

  test("Journey 3: Worker UPI Withdrawal, Admin Payout Settlement & Failed Payout Refund", async ({
    page,
  }) => {
    // 1. Worker logs in and submits two UPI withdrawal requests (₹500 and ₹200)
    await page.goto("/worker/login");
    await page.getByPlaceholder(/WRK-ROADS-0001/i).fill(createdWorkerCode);
    await page.locator('input[type="password"]').fill(workerPass);
    await page.getByRole("button", { name: /Login to Worker Portal/i }).click();
    await page.waitForURL("**/worker/dashboard");

    await page.goto("/worker/withdraw");
    await page.locator('input[placeholder="Enter amount"]').fill("500");
    await page.getByRole("button", { name: "Submit Withdrawal Request" }).click();
    await expect(page.getByText(/submitted and reserved/i)).toBeVisible();

    await page.locator('input[placeholder="Enter amount"]').fill("200");
    await page.getByRole("button", { name: "Submit Withdrawal Request" }).click();
    await expect(page.getByText("₹99,300.00").first()).toBeVisible();

    // 2. Admin approves & settles ₹500 as SUCCESSFUL and ₹200 as FAILED (refund)
    await page.evaluate(() => localStorage.clear());
    await page.goto("/admin/login");
    await page.getByPlaceholder("admin_civic").fill("admin_civic");
    await page.locator('input[type="password"]').fill("CivicAdmin@2026");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await page.waitForURL("**/admin/dashboard");

    await page.goto("/admin/withdrawals");

    const row500 = page
      .locator("table tbody tr")
      .filter({ hasText: createdWorkerCode })
      .filter({ hasText: "₹500.00" })
      .first();
    await row500.getByRole("button", { name: "Dispatch Payout" }).click();
    await expect(row500.getByText("PROCESSING")).toBeVisible();
    await row500.getByRole("button", { name: "Settle Success" }).click();
    await expect(row500.getByText("SUCCESSFUL")).toBeVisible();

    const row200 = page
      .locator("table tbody tr")
      .filter({ hasText: createdWorkerCode })
      .filter({ hasText: "₹200.00" })
      .first();
    await row200.getByRole("button", { name: "Dispatch Payout" }).click();
    await expect(row200.getByText("PROCESSING")).toBeVisible();
    await row200.getByRole("button", { name: /Simulate Fail & Refund/i }).click();
    await expect(row200.getByText("FAILED")).toBeVisible();

    // 3. Worker checks Wallet & Withdrawal History: ₹99,500 available & ₹500 total withdrawn
    await page.evaluate(() => localStorage.clear());
    await page.goto("/worker/login");
    await page.getByPlaceholder(/WRK-ROADS-0001/i).fill(createdWorkerCode);
    await page.locator('input[type="password"]').fill(workerPass);
    await page.getByRole("button", { name: /Login to Worker Portal/i }).click();
    await page.waitForURL("**/worker/dashboard");

    await page.goto("/worker/wallet");
    await expect(page.getByText("₹99,500.00").first()).toBeVisible();
    await expect(page.getByText("₹500.00").first()).toBeVisible();

    await page.goto("/worker/withdrawal-history");
    await expect(page.locator("table").getByText("SUCCESSFUL").first()).toBeVisible();
    await expect(page.locator("table").getByText("FAILED").first()).toBeVisible();
  });
});
