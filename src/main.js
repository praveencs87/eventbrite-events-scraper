import { armKillSwitch, disarmKillSwitch, shouldStop } from './utils/timeoutManager.js';
import { Actor, log } from 'apify';
import { PlaywrightCrawler } from 'crawlee';

await Actor.init();

try {
    const input = await Actor.getInput();
    const { 
        startUrls = [],
        maxItems = 100,
        proxyConfiguration 
    } = input || {};

    const proxyConfig = proxyConfiguration
        ? await Actor.createProxyConfiguration(proxyConfiguration)
        : await Actor.createProxyConfiguration({ useApifyProxy: true });

    log.info(`Scraping Eventbrite events...`);
    await Actor.charge({ eventName: 'apify-actor-start', count: 1 });

    let extractedCount = 0;

    const crawler = new PlaywrightCrawler({
        proxyConfiguration: proxyConfig,
        maxConcurrency: 2,
        maxRequestRetries: 3,
        navigationTimeoutSecs: 60,
        headless: true,

        async requestHandler({ page, request, log, enqueueLinks }) {
            if (shouldStop() || extractedCount >= maxItems) return;

            if (request.label === 'EVENT') {
                log.info(`Parsing Event page: ${request.url}`);
                await page.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
                
                const eventData = await page.evaluate(() => {
                    // Try to grab JSON-LD if available
                    const script = document.querySelector('script[type="application/ld+json"]');
                    if (script) {
                        try {
                            const data = JSON.parse(script.textContent);
                            return {
                                title: data.name,
                                description: data.description,
                                startDate: data.startDate,
                                endDate: data.endDate,
                                organizer: data.organizer?.name,
                                location: data.location?.name || data.location?.address?.addressLocality
                            };
                        } catch (e) {}
                    }
                    
                    // Fallback to DOM
                    return {
                        title: document.querySelector('h1')?.textContent?.trim() || '',
                        organizer: document.querySelector('.descriptive-organizer-info__name-link')?.textContent?.trim() || '',
                        date: document.querySelector('.date-info__full-datetime')?.textContent?.trim() || ''
                    };
                });

                if (eventData.title) {
                    const record = {
                        ...eventData,
                        eventUrl: request.url,
                        scrapedAt: new Date().toISOString()
                    };

                    await Actor.pushData(record);
                    await Actor.charge({ eventName: 'item-extracted', count: 1 });
                    extractedCount++;
                    log.info(`✅ Extracted: ${eventData.title} (${extractedCount}/${maxItems})`);
                }
            } else {
                log.info(`Parsing Eventbrite Search page: ${request.url}`);
                await page.waitForSelector('main', { timeout: 15000 }).catch(() => {});
                await page.waitForTimeout(3000); // Wait for React to render

                // Scroll to load all events
                for (let i = 0; i < 3; i++) {
                    await page.evaluate(() => window.scrollBy(0, 1500));
                    await page.waitForTimeout(2000);
                }

                const eventLinks = await page.evaluate(() => {
                    const links = Array.from(document.querySelectorAll('a[href*="/e/"]'));
                    return [...new Set(links.map(a => a.href.split('?')[0]))]; // deduplicate and remove query tracking
                });

                if (eventLinks.length > 0) {
                    log.info(`Enqueuing ${eventLinks.length} event pages...`);
                    const requests = eventLinks.map(url => ({ url, label: 'EVENT' }));
                    await crawler.addRequests(requests);
                }

                // Try to find next page if needed
                if (!shouldStop() && extractedCount < maxItems && eventLinks.length > 10) {
                    const nextLink = await page.evaluate(() => {
                        const btn = document.querySelector('button[aria-label="Next Page"]');
                        if (btn && !btn.disabled) {
                            // If it's a button, it's SPA, we might need to click it. 
                            // But Eventbrite also has standard URLs like `?page=2`
                            return window.location.href; // We will handle pagination by extracting all in one scroll, or relying on maxItems
                        }
                        return null;
                    });
                }
            }
        },
        async failedRequestHandler({ request, log }) {
            log.error(`Failed request: ${request.url}`);
        }
    });

    if (startUrls && startUrls.length > 0) {
        for (const req of startUrls) {
            await crawler.addRequests([{ url: typeof req === 'string' ? req : req.url, label: 'SEARCH' }]);
        }
    } else {
        log.warning('No startUrls provided. Using default.');
        await crawler.addRequests([{ url: 'https://www.eventbrite.com/d/ca--san-francisco/tech/', label: 'SEARCH' }]);
    }

    armKillSwitch(crawler);
    await crawler.run();
    disarmKillSwitch();

    log.info(`🎉 Done! Extracted ${extractedCount} events from Eventbrite.`);

} catch (error) {
    console.error('CRASH:', error);
    throw error;
} finally {
    await Actor.exit();
}
