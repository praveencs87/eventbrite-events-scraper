# Eventbrite Events Scraper

Extract upcoming events, dates, organizers, and locations from Eventbrite. Playwright crawler with proxy rotation.

An intelligent, Apify-ready Actor that seamlessly extracts data. Built with advanced tools and robust configurations to bypass modern protections and deliver structured data at scale.

## Features
- **Scalable Data Extraction**: Efficiently crawls and extracts targeted information from the source website.
- **Automated Anti-Bot Evasion**: Configured out of the box to bypass basic bot protections. (Note: For aggressive protections, Apify Residential proxies may be required).
- **Auto-Abort Margin Protection**: Features a built-in 270s kill switch to ensure your scraper gracefully exits and pushes its dataset before encountering a hard timeout from Apify.

## Input Configuration
This actor expects a JSON input configuration. Please refer to the Apify Console or the local `input_schema.json` for the full list of supported parameters, which typically include search terms, URLs, limits, and proxy settings.

## Output Structure
The scraper pushes the extracted data to the Apify default dataset. 

## How It Works
The Actor utilizes modern Node.js scraping libraries (like `PlaywrightCrawler` or `CheerioCrawler`) to emulate real user interaction or perform fast HTTP requests, extracting structured data and pushing it directly to your dataset.
