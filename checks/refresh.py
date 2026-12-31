"""External browser check. No test package is shipped in the client."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as automation:
    browser = automation.chromium.launch(executable_path=sys.argv[2])
    page = browser.new_page()
    page.goto(sys.argv[1])
    page.get_by_role("heading", name="Web Programming", exact=True).wait_for()
    page.get_by_text("Check deep links", exact=True).wait_for()
    response = page.reload()
    page.get_by_text("Check deep links", exact=True).wait_for()
    assert response.status == 200 and page.url == sys.argv[1]
    print(f"Reloaded {page.url} in Chromium. HTTP {response.status}. "
          f"Heading: {page.locator('h1').inner_text()}. "
          f"Visible tasks: {page.locator('article').count()}. "
          "The task 'Check deep links' remained visible.")
    browser.close()
