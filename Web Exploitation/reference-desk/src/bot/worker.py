import base64
import os
import time
from pathlib import Path
from urllib.parse import urlsplit

import requests
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.remote_connection import FirefoxRemoteConnection


APP_URL = os.environ.get("APP_URL", "http://web:3000")
SELENIUM_URL = os.environ.get("SELENIUM_URL", "http://browser:4444")
BOT_SECRET = os.environ["BOT_SECRET"]
EXTENSION_PATH = "/app/reference-desk.xpi"
POLL_SECONDS = 1
REVIEW_SECONDS = 10
BROWSER_HTTP_PROXY = os.environ.get("BROWSER_HTTP_PROXY", "").strip()
BROWSER_NO_PROXY = os.environ.get("BROWSER_NO_PROXY", "web,localhost,127.0.0.1")


def configure_browser_proxy(options):
    if not BROWSER_HTTP_PROXY:
        return
    proxy = urlsplit(BROWSER_HTTP_PROXY)
    if proxy.scheme != "http" or not proxy.hostname or not proxy.port:
        raise ValueError("BROWSER_HTTP_PROXY must be an http URL with a port")
    options.set_preference("network.proxy.type", 1)
    options.set_preference("network.proxy.http", proxy.hostname)
    options.set_preference("network.proxy.http_port", proxy.port)
    options.set_preference("network.proxy.ssl", proxy.hostname)
    options.set_preference("network.proxy.ssl_port", proxy.port)
    options.set_preference("network.proxy.no_proxies_on", BROWSER_NO_PROXY)
    options.set_preference("network.proxy.failover_direct", False)


def claim_report(session):
    response = session.post(
        f"{APP_URL}/api/bot/next",
        headers={"X-Bot-Secret": BOT_SECRET},
        timeout=5,
    )
    response.raise_for_status()
    return (response.json().get("report") or {}).get("id")


def review(report_id):
    options = Options()
    options.add_argument("-headless")
    configure_browser_proxy(options)
    executor = FirefoxRemoteConnection(remote_server_addr=SELENIUM_URL)
    driver = webdriver.Remote(
        command_executor=executor,
        options=options,
    )
    try:
        addon = base64.b64encode(Path(EXTENSION_PATH).read_bytes()).decode("ascii")
        driver.execute(
            "INSTALL_ADDON",
            {"addon": addon, "temporary": True},
        )
        driver.set_page_load_timeout(20)
        driver.get(f"{APP_URL}/review/{report_id}")
        time.sleep(REVIEW_SECONDS)
    finally:
        driver.quit()


def requeue(session, report_id):
    response = session.post(
        f"{APP_URL}/api/bot/requeue/{report_id}",
        headers={"X-Bot-Secret": BOT_SECRET},
        timeout=5,
    )
    response.raise_for_status()


def complete(session, report_id):
    response = session.post(
        f"{APP_URL}/api/bot/complete/{report_id}",
        headers={"X-Bot-Secret": BOT_SECRET},
        timeout=5,
    )
    response.raise_for_status()


def main():
    session = requests.Session()
    while True:
        try:
            report_id = claim_report(session)
            if not report_id:
                time.sleep(POLL_SECONDS)
                continue
            try:
                review(report_id)
            except Exception as error:
                print(f"review failed for {report_id}: {error}", flush=True)
                requeue(session, report_id)
                continue
            complete(session, report_id)
        except Exception as error:
            print(f"review worker error: {error}", flush=True)
            time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
