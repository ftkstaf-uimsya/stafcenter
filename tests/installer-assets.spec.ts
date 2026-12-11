import { test, expect } from "@playwright/test";

// Aset ini dibaca pembungkus Android (TWA) dan desktop (Tauri) tanpa login; jangan sampai tertahan guard sesi.
test.describe("Aset Installer Aplikasi (Manifest & Ikon)", () => {
  test("Web App Manifest tersedia publik dengan identitas FTK UIMSYA", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);

    const manifest = (await response.json()) as {
      name?: string;
      start_url?: string;
      display?: string;
      theme_color?: string;
      icons?: { src: string; sizes: string; purpose?: string }[];
    };
    expect(manifest.name).toBe("FTK UIMSYA");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#1E3A5F");

    const icons = manifest.icons ?? [];
    expect(icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    expect(icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any")).toBe(true);

    for (const icon of icons) {
      const iconResponse = await request.get(icon.src);
      expect(iconResponse.status(), icon.src).toBe(200);
      expect(iconResponse.headers()["content-type"], icon.src).toContain("image/png");
    }
  });

  test("Halaman login memuat ikon aplikasi dan warna tema", async ({ page }) => {
    await page.goto("/login");

    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /\/manifest\.webmanifest/
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#1E3A5F"
    );
  });
});
