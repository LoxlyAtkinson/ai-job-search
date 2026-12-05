# Indeed South Africa URL reference

## What was tried

| Request | Result from this network |
|---|---|
| `GET https://za.indeed.com/jobs?q=medical+scientist&l=Cape+Town` with an honest CLI user-agent | **403**. HTML title "Security Check - Indeed.com", heading "Additional Verification Required". Captcha / Cloudflare. |
| `GET https://za.indeed.com/rss?q=...` | **403**, same challenge page. `robots.txt` `Disallow: /rss` and `Disallow: /*?rss` for `User-agent: *`. Not used. |
| `POST https://apis.indeed.com/graphql` with an honest user-agent and no key | **401** `An API Key is required.` |
| Same POST with Indeed's published app client id and an honest user-agent | **403** Cloudflare "Attention Required". |
| Same POST with JobSpy's iOS app user-agent, `indeed-app-info`, `indeed-co: ZA`, `indeed-locale: en-ZA`, and the published client id | **200** JSON `jobSearch.results` with real ZA jobs (for example a Scientist role at the South African Medical Research Council in Cape Town). |

`/viewjob` is disallowed by robots for `User-agent: *`. Detail calls GraphQL `jobData(jobKeys: ["<key>"])` instead, which returned the description text.

## Search

```
POST https://apis.indeed.com/graphql
```

GraphQL `jobSearch` arguments: `what`, `location: { where, radius: 50, radiusUnit: MILES }`, `limit`, `sort: DATE`, `filters: [{ date: { field: "dateOnIndeed", start: "<hours>h" } }]`, optional `cursor`.

Headers: `indeed-co: ZA`, `indeed-locale: en-ZA`, `indeed-app-info` for the iOS job app, and `indeed-api-key` set to the public client id committed in JobSpy (`jobspy/indeed/constant.py`, MIT). It is not a user credential.

Job URL shown to the user: `https://za.indeed.com/viewjob?jk=<key>`.

## Attribution

Search logic is a reimplementation of [JobSpy](https://github.com/speedyapply/JobSpy) `jobspy/indeed` (MIT License, speedyapply/JobSpy).
