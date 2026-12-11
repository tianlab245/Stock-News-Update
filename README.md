# Stock news desk

A free, public web page where anyone can type in the stocks they follow and get, in one place:

- **Watchlist**: price, day change, where the price sits in its 52-week range, market cap, and a globe that pins where each company is based
- **Today**: the major index funds and general market news
- **Coming up**: earnings dates, and the next dividend estimated from each stock's own payment history
- **News**: the last week of headlines for each company
- **Analysts**: how many analysts rate each stock a buy, hold or sell, and how that changed
- **Ratios**: common finance ratios, each with a one-line explanation
- **Value**: three textbook valuation models (discounted cash flow, dividend discount, comparables) with assumptions you can change

There are no accounts. Your list of tickers is saved in your own browser, and the Share button makes a link that opens the same list on another device.

## How it works

```
browser (index.html)  ->  /api/finnhub   ->  Finnhub free API   (quotes, news, ratings, ratios, earnings)
                      ->  /api/history   ->  Yahoo Finance chart data, Stooq as a backup   (one year of prices and dividends)
```

- The page is one static HTML file with plain JavaScript. All the math (valuation models, dividend estimates, consensus scores) runs in the browser.
- Two small Vercel serverless functions sit between the page and the data sources. They keep the API key off the page, allow only a fixed list of requests, and cache every answer at Vercel's edge (60 seconds for prices, up to a day for company profiles), so many visitors share one upstream call and the free tier's 60 calls a minute goes a long way.
- No AI or language model is called at runtime, so running the site costs nothing beyond the free tiers.

## Run your own copy

1. Get a free API key at [finnhub.io](https://finnhub.io/register).
2. Import this repository into [Vercel](https://vercel.com/new). No build settings are needed.
3. In the Vercel project, open **Settings > Environment Variables**, add `FINNHUB_KEY` with your key, and redeploy.

To run it on your own computer, install the Vercel CLI, copy `.env.example` to `.env` with your key, and run `vercel dev`. Opening `index.html` directly will not work, because the page needs the two functions.

## Files

```
index.html         the whole page: markup, styles and script
api/finnhub.js     proxy for Finnhub, with an allow-list and caching
api/history.js     one year of daily prices and dividends
vercel.json        function settings
```

## Notes

Data comes from Finnhub, Yahoo Finance and Stooq and can be delayed or missing, especially for funds. The valuation models are simple teaching versions and are not investment advice.
